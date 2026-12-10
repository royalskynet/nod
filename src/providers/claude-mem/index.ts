import type { SessionMemory, SessionMemoryItem } from '../../ports/session-memory.ts';

type ClaudeMemOptions = { url: string; token?: string; projects: string[] };
type Row = Record<string, unknown>;

const timeoutMs = 2000;
const maxItems = 20;
const maxChars = 600;
const invalidUrl = 'claude-mem url must be a loopback http URL';
const titleKeys = ['title', 'subtitle', 'request', 'prompt_text', 'text', 'narrative'];
const textKeys = ['narrative', 'text', 'summary', 'learned', 'completed', 'prompt_text', 'request'];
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
    throw new Error(invalidUrl);
  }
  const valid =
    url.protocol === 'http:' &&
    loopbackHosts.has(url.hostname) &&
    url.username === '' &&
    url.password === '';
  if (!valid) throw new Error(invalidUrl);
  return url;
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
    const date = new Date(epoch > 1e12 ? epoch : epoch * 1000);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return undefined;
}

function memoryItem(
  value: unknown,
  kind: SessionMemoryItem['kind'],
): SessionMemoryItem | undefined {
  if (!isRow(value) || value.id === undefined || value.id === null) return undefined;
  const id = String(value.id);
  if (id.length === 0) return undefined;
  const item: SessionMemoryItem = {
    id,
    kind,
    title: firstText(value, titleKeys).slice(0, 120),
    text: firstText(value, textKeys).slice(0, maxChars),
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
  return buckets.some(([key]) => Object.hasOwn(body, key) || Object.hasOwn(nested ?? {}, key));
}

export function createClaudeMem(options: ClaudeMemOptions): SessionMemory {
  const base = baseUrl(options.url);
  const projects = new Set(options.projects);

  async function fetchJson(path: string, parameters: [string, string][], signal?: AbortSignal) {
    const url = new URL(path, base);
    for (const [key, value] of parameters) url.searchParams.append(key, value);
    const headers: Record<string, string> = {};
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    const response = await fetch(url, {
      redirect: 'error',
      headers,
      signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]),
    });
    if (!response.ok) throw new Error(`claude-mem ${path} failed: HTTP ${response.status}`);
    try {
      return (await response.json()) as unknown;
    } catch {
      throw new Error(`claude-mem ${path} returned invalid JSON`);
    }
  }

  return {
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
      for (const [key, kind] of buckets)
        for (const row of bucketRows(body, key)) {
          if (!isRow(row) || typeof row.project !== 'string' || !projects.has(row.project))
            continue;
          const item = memoryItem(row, kind);
          if (item) items.push(item);
        }
      const count = Math.max(1, Math.min(Math.trunc(limit) || 1, maxItems));
      return items.slice(0, count);
    },
  };
}
