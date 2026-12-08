import type { SessionMemory, SessionMemoryItem } from '../../ports/session-memory.ts';

type ClaudeMemOptions = {
  url: string;
  token?: string;
  projects: string[];
  timeoutMs?: number;
  maxItems?: number;
  maxChars?: number;
};

type Row = Record<string, unknown>;

const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
const buckets = [
  ['observations', 'observation'],
  ['sessions', 'session'],
  ['prompts', 'prompt'],
] as const;

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function baseUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('claude-mem url must be a loopback http URL');
  }
  if (
    url.protocol !== 'http:' ||
    !loopbackHosts.has(url.hostname) ||
    url.username !== '' ||
    url.password !== ''
  )
    throw new Error('claude-mem url must be a loopback http URL');
  return url;
}

function positiveInteger(value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.trunc(value));
}

function boundedLimit(value: number | undefined, fallback: number, maximum: number) {
  const limit = positiveInteger(value, fallback);
  return Math.max(1, Math.min(limit, maximum));
}

function firstText(row: Row, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}

function timestamp(row: Row) {
  const created = row.created_at;
  if (typeof created === 'string') {
    const time = Date.parse(created);
    if (!Number.isNaN(time)) return new Date(time).toISOString();
  }
  const epoch = row.created_at_epoch;
  if (typeof epoch === 'number' && Number.isFinite(epoch)) {
    const milliseconds = epoch > 1e12 ? epoch : epoch * 1000;
    const date = new Date(milliseconds);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return undefined;
}

function memoryItem(
  value: unknown,
  kind: SessionMemoryItem['kind'],
  maxChars: number,
): SessionMemoryItem | undefined {
  if (!isRow(value) || value.id === undefined || value.id === null) return undefined;
  const id = String(value.id);
  if (id.length === 0) return undefined;
  const item: SessionMemoryItem = {
    id,
    kind,
    title: firstText(value, [
      'title',
      'subtitle',
      'request',
      'prompt_text',
      'text',
      'narrative',
    ]).slice(0, 120),
    text: firstText(value, [
      'narrative',
      'text',
      'summary',
      'learned',
      'completed',
      'prompt_text',
      'request',
    ]).slice(0, maxChars),
  };
  if (typeof value.project === 'string' && value.project.length > 0) item.project = value.project;
  const at = timestamp(value);
  if (at) item.at = at;
  return item;
}

function bucketRows(body: Row, key: string) {
  const nested = isRow(body.results) ? body.results : undefined;
  const value = Object.hasOwn(body, key) ? body[key] : nested?.[key];
  return Array.isArray(value) ? value : [];
}

function hasBucket(body: Row) {
  const nested = isRow(body.results) ? body.results : undefined;
  return buckets.some(
    ([key]) => Object.hasOwn(body, key) || (nested && Object.hasOwn(nested, key)),
  );
}

export function createClaudeMem(options: ClaudeMemOptions): SessionMemory {
  const base = baseUrl(options.url);
  const timeoutMs = positiveInteger(options.timeoutMs, 5000);
  const maxItems = positiveInteger(options.maxItems, 20);
  const maxChars = positiveInteger(options.maxChars, 600);
  const projects = new Set(options.projects);

  function allowed(row: unknown) {
    return isRow(row) && typeof row.project === 'string' && projects.has(row.project);
  }

  async function fetchJson(
    path: string,
    parameters: [string, string][],
    signal?: AbortSignal,
    expectedStatus?: number,
  ) {
    const url = new URL(path, base);
    for (const [key, value] of parameters) url.searchParams.append(key, value);
    const operation = AbortSignal.any([
      AbortSignal.timeout(timeoutMs),
      ...(signal ? [signal] : []),
    ]);
    const headers: Record<string, string> = {};
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    const response = await fetch(url, { redirect: 'error', headers, signal: operation });
    const ok = expectedStatus === undefined ? response.ok : response.status === expectedStatus;
    if (!ok) throw new Error(`claude-mem ${path} failed: HTTP ${response.status}`);
    try {
      return (await response.json()) as unknown;
    } catch {
      throw new Error(`claude-mem ${path} returned invalid JSON`);
    }
  }

  return {
    async ready(signal?: AbortSignal) {
      try {
        await fetchJson('/api/readiness', [], signal, 200);
        return true;
      } catch {
        return false;
      }
    },

    async search(query: string, limit = 10, signal?: AbortSignal) {
      const text = query.trim().slice(0, 300);
      if (text.length === 0) return [];
      const body = await fetchJson(
        '/api/search',
        [
          ['query', text],
          ['limit', String(maxItems)],
          ['format', 'json'],
        ],
        signal,
      );
      if (!isRow(body)) throw new Error('claude-mem /api/search returned an unsupported shape');
      if (!hasBucket(body) && Object.hasOwn(body, 'content'))
        throw new Error('claude-mem /api/search returned an unsupported shape');
      const items: SessionMemoryItem[] = [];
      for (const [key, kind] of buckets) {
        for (const row of bucketRows(body, key)) {
          if (!allowed(row)) continue;
          const item = memoryItem(row, kind, maxChars);
          if (item) items.push(item);
        }
      }
      return items.slice(0, boundedLimit(limit, 10, maxItems));
    },

    async recent(limit = 10, signal?: AbortSignal) {
      const body = await fetchJson(
        '/api/observations',
        [
          ['limit', String(maxItems)],
          ['offset', '0'],
        ],
        signal,
      );
      const rows = Array.isArray(body)
        ? body
        : isRow(body) && Array.isArray(body.items)
          ? body.items
          : isRow(body) && Array.isArray(body.observations)
            ? body.observations
            : [];
      const items: SessionMemoryItem[] = [];
      for (const row of rows) {
        if (!allowed(row)) continue;
        const item = memoryItem(row, 'observation', maxChars);
        if (item) items.push(item);
      }
      return items.slice(0, boundedLimit(limit, 10, maxItems));
    },
  };
}
