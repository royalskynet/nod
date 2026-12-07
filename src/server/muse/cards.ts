import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { transaction } from '../transaction.ts';
import { withTurnLock } from '../thread.ts';

export const museCardKinds = ['followup', 'goal', 'idea', 'schedule'] as const;
export type MuseCardKind = (typeof museCardKinds)[number];
export type MuseCardState = 'open' | 'saved' | 'dismissed' | 'expired';

export type MuseCard = {
  id: string;
  ownerId: string;
  kind: MuseCardKind;
  title: string;
  summary: string;
  sources: Array<{ label: string; url?: string }>;
  provenance: Record<string, unknown>;
  state: MuseCardState;
  feedback: 'up' | 'down' | null;
  feedbackReason: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};

export const museCardInput = z
  .object({
    kind: z.enum(museCardKinds),
    title: z.string().trim().min(1).max(120),
    summary: z.string().trim().min(1).max(2000),
    sources: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(200),
            url: z.url({ protocol: /^https?$/ }).optional(),
          })
          .strict(),
      )
      .max(8)
      .default([]),
    provenance: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export const museCardPatch = z
  .object({
    state: z.enum(['open', 'saved', 'dismissed']).optional(),
    feedback: z.enum(['up', 'down']).nullable().optional(),
    feedbackReason: z
      .enum(['not_useful', 'more_like_this', 'less_like_this', 'wrong', 'stale'])
      .nullable()
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required.');

type Query = Pick<PoolClient, 'query'>;

type Row = {
  id: string;
  owner_id: string;
  kind: MuseCardKind;
  title: string;
  summary: string;
  sources: unknown;
  provenance: unknown;
  state: MuseCardState;
  feedback: 'up' | 'down' | null;
  feedback_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  expires_at: Date | string;
};

function iso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function boundedJson(value: unknown, fallback: unknown) {
  try {
    const text = JSON.stringify(value ?? fallback);
    return text.length <= 20_000 ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

function card(row: Row): MuseCard {
  return {
    id: row.id,
    ownerId: row.owner_id,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    sources: Array.isArray(row.sources) ? (row.sources as MuseCard['sources']) : [],
    provenance:
      row.provenance && typeof row.provenance === 'object' && !Array.isArray(row.provenance)
        ? (row.provenance as Record<string, unknown>)
        : {},
    state: row.state,
    feedback: row.feedback,
    feedbackReason: row.feedback_reason,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    expiresAt: iso(row.expires_at),
  };
}

export interface MuseCardStore {
  list(ownerId: string, kind?: MuseCardKind): Promise<MuseCard[]>;
  get(ownerId: string, id: string): Promise<MuseCard | null>;
  patch(
    ownerId: string,
    id: string,
    input: z.output<typeof museCardPatch>,
  ): Promise<MuseCard | null>;
  deleteFeedback(ownerId: string): Promise<number>;
  insert(ownerId: string, input: z.output<typeof museCardInput>, client?: Query): Promise<MuseCard>;
  countToday(ownerId: string, client?: Query): Promise<number>;
}

export const museCardTables = `
CREATE TABLE IF NOT EXISTS muse_cards (
  id uuid PRIMARY KEY,
  owner_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('followup','goal','idea','schedule')),
  title text NOT NULL CHECK (char_length(title)<=120),
  summary text NOT NULL CHECK (char_length(summary)<=2000),
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','saved','dismissed','expired')),
  feedback text CHECK (feedback IN ('up','down')),
  feedback_reason text CHECK (feedback_reason IS NULL OR char_length(feedback_reason)<=500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE INDEX IF NOT EXISTS muse_cards_owner_feed ON muse_cards(owner_id,state,kind,created_at DESC);
CREATE TABLE IF NOT EXISTS muse_candidates (
  id uuid PRIMARY KEY,
  owner_id text NOT NULL,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS muse_candidates_owner_unused ON muse_candidates(owner_id,created_at DESC) WHERE used_at IS NULL;
CREATE TABLE IF NOT EXISTS muse_briefs (
  id uuid PRIMARY KEY,
  owner_id text NOT NULL,
  turn_id uuid,
  kind text NOT NULL CHECK (kind IN ('scheduled','manual')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','skipped')),
  reason text,
  candidate_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS muse_briefs_owner_created ON muse_briefs(owner_id,created_at DESC);
`;

export async function initializeMuseCards(pool: Pool) {
  await pool.query(museCardTables);
}

const columns = `id,owner_id,kind,title,summary,sources,provenance,state,feedback,feedback_reason,created_at,updated_at,expires_at`;

export function postgresMuseCards(pool: Pool): MuseCardStore {
  const query = (client?: Query) => client ?? pool;
  return {
    async list(ownerId, kind) {
      const result = await pool.query<Row>(
        `SELECT ${columns} FROM muse_cards
         WHERE owner_id=$1 AND state<>'dismissed' AND expires_at>now()
           AND ($2::text IS NULL OR kind=$2)
         ORDER BY created_at DESC LIMIT 50`,
        [ownerId, kind ?? null],
      );
      return result.rows.map(card);
    },
    async get(ownerId, id) {
      const result = await pool.query<Row>(
        `SELECT ${columns} FROM muse_cards WHERE owner_id=$1 AND id=$2`,
        [ownerId, id],
      );
      return result.rows[0] ? card(result.rows[0]) : null;
    },
    async patch(ownerId, id, input) {
      const sets: string[] = ['updated_at=now()'];
      const values: unknown[] = [ownerId, id];
      if (input.state !== undefined) {
        values.push(input.state);
        sets.push(`state=$${values.length}`);
      }
      if (input.feedback !== undefined) {
        values.push(input.feedback);
        sets.push(`feedback=$${values.length}`);
      }
      if (input.feedbackReason !== undefined) {
        values.push(input.feedbackReason);
        sets.push(`feedback_reason=$${values.length}`);
      }
      const result = await pool.query<Row>(
        `UPDATE muse_cards SET ${sets.join(',')}
         WHERE owner_id=$1 AND id=$2 RETURNING ${columns}`,
        values,
      );
      return result.rows[0] ? card(result.rows[0]) : null;
    },
    async deleteFeedback(ownerId) {
      const result = await pool.query(
        `UPDATE muse_cards SET feedback=NULL,feedback_reason=NULL,updated_at=now()
         WHERE owner_id=$1 AND feedback IS NOT NULL`,
        [ownerId],
      );
      return result.rowCount ?? 0;
    },
    async insert(ownerId, input, client) {
      const result = await query(client).query<Row>(
        `INSERT INTO muse_cards(id,owner_id,kind,title,summary,sources,provenance)
         VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb) RETURNING ${columns}`,
        [
          randomUUID(),
          ownerId,
          input.kind,
          input.title,
          input.summary,
          JSON.stringify(input.sources),
          JSON.stringify(boundedJson(input.provenance, {})),
        ],
      );
      return card(result.rows[0]);
    },
    async countToday(ownerId, client) {
      const result = await query(client).query<{ count: string }>(
        `SELECT count(*)::text AS count FROM muse_cards
         WHERE owner_id=$1 AND created_at>=date_trunc('day',now())`,
        [ownerId],
      );
      return Number(result.rows[0]?.count ?? 0);
    },
  };
}

export function memoryMuseCards(): MuseCardStore & { rows: MuseCard[] } {
  const rows: MuseCard[] = [];
  return {
    rows,
    async list(ownerId, kind) {
      const now = new Date().toISOString();
      return rows
        .filter(
          (row) =>
            row.ownerId === ownerId &&
            row.state !== 'dismissed' &&
            row.expiresAt > now &&
            (!kind || row.kind === kind),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 50);
    },
    async get(ownerId, id) {
      const row = rows.find((item) => item.ownerId === ownerId && item.id === id);
      return row ? { ...row } : null;
    },
    async patch(ownerId, id, input) {
      const row = rows.find((item) => item.ownerId === ownerId && item.id === id);
      if (!row) return null;
      if (input.state !== undefined) row.state = input.state;
      if (input.feedback !== undefined) row.feedback = input.feedback;
      if (input.feedbackReason !== undefined) row.feedbackReason = input.feedbackReason;
      row.updatedAt = new Date().toISOString();
      return { ...row };
    },
    async deleteFeedback(ownerId) {
      let count = 0;
      for (const row of rows)
        if (row.ownerId === ownerId && row.feedback) {
          row.feedback = null;
          row.feedbackReason = null;
          count++;
        }
      return count;
    },
    async insert(ownerId, input) {
      const now = new Date();
      const row: MuseCard = {
        id: randomUUID(),
        ownerId,
        kind: input.kind,
        title: input.title,
        summary: input.summary,
        sources: input.sources,
        provenance: input.provenance,
        state: 'open',
        feedback: null,
        feedbackReason: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
      rows.push(row);
      return { ...row };
    },
    async countToday(ownerId) {
      const day = new Date().toISOString().slice(0, 10);
      return rows.filter((row) => row.ownerId === ownerId && row.createdAt.startsWith(day)).length;
    },
  };
}

export async function writeMuseCard(input: {
  pool: Pool;
  cards: MuseCardStore;
  ownerId: string;
  turn: { turnId: string; signal: AbortSignal; fenceToken?: number };
  card: unknown;
  dailyCap: number;
  lockWrite?: <T>(operation: (client: PoolClient) => Promise<T>) => Promise<T>;
}) {
  const parsed = museCardInput.parse(input.card);
  const writeLocked =
    input.lockWrite ??
    (<T>(operation: (client: PoolClient) => Promise<T>) => withTurnLock(input.turn, operation));
  return writeLocked(async (client) => {
    if ((await input.cards.countToday(input.ownerId, client)) >= input.dailyCap)
      throw Object.assign(new Error('今天的動態卡片已達上限。'), { statusCode: 429 });
    return input.cards.insert(input.ownerId, parsed, client);
  });
}

export async function createMuseCardOutsideTurn(input: {
  pool: Pool;
  cards: MuseCardStore;
  ownerId: string;
  card: unknown;
}) {
  const parsed = museCardInput.parse(input.card);
  return transaction((client) => input.cards.insert(input.ownerId, parsed, client), input.pool);
}
