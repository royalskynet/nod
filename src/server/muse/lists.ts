import { lstat, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

export type MuseListItem = {
  id: string;
  title: string;
  detail: string;
  createdAt: string;
  updatedAt: string;
};
export type MuseGoal = MuseListItem & { done: boolean };
export type MuseIdea = MuseListItem & { group: string };
export type MuseListKind = 'goals' | 'ideas';
export type NormalizeListItem<T extends MuseListItem> = (
  value: unknown,
  fallbackTime: string,
) => T | undefined;

const maxBytes = 256 * 1024;
const maxItems = 200;
const queues = new Map<string, Promise<void>>();

function fileName(kind: MuseListKind) {
  return `${kind}.json`;
}

function iso(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback;
  const time = Date.parse(value);
  return Number.isNaN(time) ? fallback : new Date(time).toISOString();
}

function baseItem(value: unknown, fallbackTime: string) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || row.id.length < 1 || row.id.length > 64) return undefined;
  if (typeof row.title !== 'string') return undefined;
  const title = row.title.trim();
  if (title.length < 1 || title.length > 200) return undefined;
  const detail = typeof row.detail === 'string' ? row.detail.slice(0, 2000) : '';
  return {
    id: row.id,
    title,
    detail,
    createdAt: iso(row.createdAt, fallbackTime),
    updatedAt: iso(row.updatedAt, fallbackTime),
  };
}

export function normalizeGoal(value: unknown, fallbackTime: string): MuseGoal | undefined {
  const item = baseItem(value, fallbackTime);
  if (!item) return undefined;
  const row = value as Record<string, unknown>;
  return { ...item, done: typeof row.done === 'boolean' ? row.done : false };
}

export function normalizeIdea(value: unknown, fallbackTime: string): MuseIdea | undefined {
  const item = baseItem(value, fallbackTime);
  if (!item) return undefined;
  const row = value as Record<string, unknown>;
  return {
    ...item,
    group: typeof row.group === 'string' ? row.group.trim().slice(0, 60) : '',
  };
}

async function symlinked(path: string) {
  const info = await lstat(path).catch(() => undefined);
  return info?.isSymbolicLink() === true;
}

export async function readMuseList<T extends MuseListItem>(
  root: string,
  kind: MuseListKind,
  normalize: NormalizeListItem<T>,
): Promise<{ items: T[]; invalid: boolean }> {
  const directory = join(root, 'muse');
  const path = join(directory, fileName(kind));
  if ((await symlinked(directory)) || (await symlinked(path))) return { items: [], invalid: true };
  const info = await stat(path).catch(() => undefined);
  if (!info) return { items: [], invalid: false };
  if (!info.isFile() || info.size > maxBytes) return { items: [], invalid: true };
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return { items: [], invalid: true };
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray((parsed as { items?: unknown }).items)
  )
    return { items: [], invalid: true };
  const fallbackTime = info.mtime.toISOString();
  const seen = new Set<string>();
  const items: T[] = [];
  for (const row of (parsed as { items: unknown[] }).items) {
    if (items.length >= maxItems) break;
    const item = normalize(row, fallbackTime);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  return { items, invalid: false };
}

function invalidError(kind: MuseListKind) {
  return Object.assign(new Error(`muse/${fileName(kind)} is not valid. Fix or remove it first.`), {
    statusCode: 409,
  });
}

async function writeMuseList(root: string, kind: MuseListKind, items: MuseListItem[]) {
  const directory = join(root, 'muse');
  await mkdir(directory, { recursive: true });
  const path = join(directory, fileName(kind));
  const draft = join(directory, `.${fileName(kind)}.${randomUUID()}`);
  await writeFile(draft, `${JSON.stringify({ version: 1, items }, null, 2)}\n`, 'utf8');
  await rename(draft, path);
}

export async function mutateMuseList<T extends MuseListItem, R>(
  root: string,
  kind: MuseListKind,
  normalize: NormalizeListItem<T>,
  mutation: (items: T[]) => { items: T[]; result: R } | { error: Error },
): Promise<R> {
  const key = join(root, 'muse', fileName(kind));
  const previous = queues.get(key) ?? Promise.resolve();
  const run = previous
    .catch(() => undefined)
    .then(async () => {
      const current = await readMuseList(root, kind, normalize);
      if (current.invalid) throw invalidError(kind);
      const next = mutation(current.items);
      if ('error' in next) throw next.error;
      await writeMuseList(root, kind, next.items);
      return next.result;
    });
  queues.set(
    key,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

export function listErrorStatus(error: unknown) {
  return (error as { statusCode?: unknown }).statusCode;
}
