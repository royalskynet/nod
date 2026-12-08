import { z } from 'zod';
import type { Pool, PoolClient } from 'pg';
import { isSpeechVoiceId } from '../shared/speech.ts';
import { snapshotAnalytics, type CaptureAnalytics } from './analytics.ts';
import { captureSettingChanges, type SettingActor } from './analytics-settings.ts';
import { afterCommit, transaction } from './transaction.ts';

const hourCycles = ['auto', 'h12', 'h23'] as const;
const museKindsSchema = z
  .object({
    followup: z.boolean(),
    goal: z.boolean(),
    idea: z.boolean(),
    schedule: z.boolean(),
  })
  .strict();
export const musePreferencesSchema = z
  .object({
    enabled: z.boolean(),
    dailyCap: z.union([z.literal(3), z.literal(5), z.literal(10)]),
    hour: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    kinds: museKindsSchema,
    web: z.boolean(),
    topics: z
      .record(z.string().trim().min(1).max(60), z.number().min(-5).max(5))
      .refine((value) => Object.keys(value).length <= 50, 'At most 50 topics are allowed.'),
  })
  .strict();
export const defaultMusePreferences: z.infer<typeof musePreferencesSchema> = {
  enabled: true,
  dailyCap: 5,
  hour: '07:00',
  kinds: { followup: true, goal: true, idea: true, schedule: true },
  web: false,
  topics: {},
};
const preferencesSchema = z
  .object({
    speechVoice: z.string().max(128).refine(isSpeechVoiceId).nullable(),
    speechReply: z.enum(['auto', 'voice', 'always', 'never']),
    notificationRule: z.string().max(4000),
    rules: z.string().max(4000),
    timeZone: z.string().nullable(),
    locale: z.string().trim().min(2).nullable(),
    hourCycle: z.enum(hourCycles),
    quietHoursEnabled: z.boolean(),
    quietStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    quietEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    proactivePaused: z.boolean(),
    localFilesEnabled: z.boolean(),
    muse: musePreferencesSchema,
  })
  .strict();
type Preferences = z.infer<typeof preferencesSchema>;
export const defaultPreferences: Preferences = {
  speechVoice: null,
  speechReply: 'auto',
  notificationRule: '',
  rules: '',
  timeZone: null,
  locale: null,
  hourCycle: 'auto',
  quietHoursEnabled: true,
  quietStart: '22:00',
  quietEnd: '08:00',
  proactivePaused: true,
  localFilesEnabled: false,
  muse: defaultMusePreferences,
};
type QuietHours = Pick<Preferences, 'quietHoursEnabled' | 'quietStart' | 'quietEnd' | 'timeZone'>;
let lastClock: { timeZone: string; format: Intl.DateTimeFormat } | undefined;
function clock(timeZone: string) {
  if (lastClock?.timeZone !== timeZone)
    lastClock = {
      timeZone,
      format: new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    };
  return lastClock.format;
}
export function isQuietTime(preferences: QuietHours, now = new Date()) {
  if (!preferences.quietHoursEnabled) return false;
  const current = clock(preferences.timeZone ?? 'UTC').format(now);
  const { quietStart, quietEnd } = preferences;
  return (
    quietStart !== quietEnd &&
    (quietStart < quietEnd
      ? current >= quietStart && current < quietEnd
      : current >= quietStart || current < quietEnd)
  );
}
export function deliveryTime(preferences: QuietHours, now: number) {
  const minute = 60000;
  for (let time = now - (now % minute); time < now + 2880 * minute; time += minute)
    if (!isQuietTime(preferences, new Date(time))) return new Date(Math.max(time, now));
  return null;
}
function canonicalLocale(value: string) {
  try {
    const [locale] = Intl.getCanonicalLocales(value);
    if (locale && Intl.DateTimeFormat.supportedLocalesOf(locale).length) return locale;
  } catch {}
  return null;
}
const columns =
  'speech_voice AS "speechVoice",speech_reply AS "speechReply",notification_rule AS "notificationRule",rules,time_zone AS "timeZone",locale,hour_cycle AS "hourCycle",quiet_hours_enabled AS "quietHoursEnabled",quiet_start AS "quietStart",quiet_end AS "quietEnd",proactive_paused AS "proactivePaused",local_files_enabled AS "localFilesEnabled",muse';
export function ianaTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return !/^[+-]/.test(value);
  } catch {
    return false;
  }
}
export function validatePreferences(raw: unknown) {
  const patch = preferencesSchema.partial().parse(raw);
  if (typeof patch.timeZone === 'string' && !ianaTimeZone(patch.timeZone))
    throw Object.assign(new Error('Choose a valid time zone.'), { statusCode: 400 });
  if (patch.locale !== undefined && patch.locale !== null) {
    const locale = canonicalLocale(patch.locale);
    if (!locale) throw Object.assign(new Error('Choose a valid region.'), { statusCode: 400 });
    patch.locale = locale;
  }
  return patch;
}
export function createPreferencesStore(pool: Pool, ownerId: string, analytics?: CaptureAnalytics) {
  const validate = validatePreferences;
  return {
    validate,
    async get(connection: Pick<Pool, 'query'> = pool): Promise<Preferences> {
      const result = await connection.query(
        `SELECT ${columns} FROM preferences WHERE owner_id=$1`,
        [ownerId],
      );
      return result.rows[0] ?? { ...defaultPreferences };
    },
    async update(
      raw: unknown,
      actor: SettingActor = 'owner',
      options: {
        expectedRules?: string;
        expectedNotificationRule?: string;
        client?: PoolClient;
      } = {},
    ): Promise<Preferences> {
      const { expectedRules, expectedNotificationRule, client: shared } = options;
      const patch = validate(raw);
      const capture = snapshotAnalytics(analytics);
      const save = async (connection: Pick<Pool, 'query'>) => {
        const fields = [
          { key: 'notificationRule', column: 'notification_rule' },
          { key: 'timeZone', column: 'time_zone' },
          { key: 'quietStart', column: 'quiet_start' },
          { key: 'quietEnd', column: 'quiet_end' },
          { key: 'quietHoursEnabled', column: 'quiet_hours_enabled' },
          { key: 'locale', column: 'locale' },
          { key: 'hourCycle', column: 'hour_cycle' },
          { key: 'rules', column: 'rules' },
          { key: 'speechVoice', column: 'speech_voice' },
          { key: 'speechReply', column: 'speech_reply' },
          { key: 'proactivePaused', column: 'proactive_paused' },
          { key: 'localFilesEnabled', column: 'local_files_enabled' },
          { key: 'muse', column: 'muse' },
        ] as const;
        const valuesOf = (key: (typeof fields)[number]['key']) =>
          key === 'muse'
            ? JSON.stringify(patch.muse ?? defaultPreferences.muse)
            : (patch[key] ?? defaultPreferences[key]);
        const direct = fields.map(({ key }) => valuesOf(key));
        const changing = fields.map(({ key }) => patch[key] !== undefined);
        const valueRef = (index: number) =>
          `$${index + 2}${fields[index].column === 'muse' ? '::jsonb' : ''}`;
        const changingRef = (index: number) => `$${index + 2 + fields.length}`;
        const sql = `INSERT INTO preferences(owner_id,${fields.map(({ column }) => column).join(',')})
          VALUES($1,${fields.map((_, index) => valueRef(index)).join(',')})
          ON CONFLICT(owner_id) DO UPDATE SET ${fields
            .map(
              ({ column }, index) =>
                `${column}=CASE WHEN ${changingRef(index)} THEN ${valueRef(index)} ELSE preferences.${column} END`,
            )
            .join(',')}
          WHERE ($${fields.length * 2 + 2}::text IS NULL OR preferences.rules=$${fields.length * 2 + 2})
            AND ($${fields.length * 2 + 3}::text IS NULL OR preferences.notification_rule=$${fields.length * 2 + 3})
          RETURNING ${columns}`;
        const result = await connection.query(sql, [
          ownerId,
          ...direct,
          ...changing,
          expectedRules ?? null,
          expectedNotificationRule ?? null,
        ]);
        if (!result.rows[0])
          throw Object.assign(
            new Error('The saved owner instructions changed. Review them before asking again.'),
            {
              statusCode: 409,
              notRun: true,
            },
          );
        return result.rows[0] as Preferences;
      };
      if (!analytics) return save(shared ?? pool);
      const run = async (client: PoolClient) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
          `preferences:${ownerId}`,
        ]);
        const previous = await client.query(
          `SELECT ${columns} FROM preferences WHERE owner_id=$1`,
          [ownerId],
        );
        const before: Preferences = previous.rows[0] ?? { ...defaultPreferences };
        const after = await save(client);
        afterCommit(client, () =>
          captureSettingChanges(capture, actor, before, after, {
            speechVoice: 'speech_voice',
            speechReply: 'speech_reply',
            notificationRule: 'notification_rule',
            rules: 'rules',
            timeZone: 'time_zone',
            locale: 'locale',
            hourCycle: 'hour_cycle',
            quietHoursEnabled: 'quiet_hours',
            quietStart: 'quiet_start',
            quietEnd: 'quiet_end',
            proactivePaused: 'proactivity_paused',
            localFilesEnabled: 'local_files_access',
            muse: 'muse',
          }),
        );
        return after;
      };
      return shared ? run(shared) : transaction(run, pool);
    },
  };
}
