import { spawn } from 'node:child_process';
import type { WebHit, WebPage, WebResearch } from '../../ports/web-research.ts';
import { publicUrl } from '../agent-browser/network.ts';

export class LadderUnavailable extends Error {}

type LadderResult = {
  code: number;
  stdout: string;
  stderr: string;
};

type LadderOptions = {
  command: string;
  args?: string[];
  timeoutMs?: number;
  maxChars?: number;
  maxUrls?: number;
  localBrowser?: boolean;
  resolve?: (url: string) => Promise<unknown>;
};

const environmentNames = [
  'PATH',
  'HOME',
  'LANG',
  'LC_ALL',
  'TMPDIR',
  'SSL_CERT_FILE',
  'REQUESTS_CA_BUNDLE',
  'JINA_API_KEY',
  'TINYFISH_API_KEY',
];

const stdoutLimit = 2 * 1024 * 1024;
const stderrCaptureLimit = 64 * 1024;

function childEnvironment(localBrowser: boolean) {
  const environment: Record<string, string> = {};
  for (const name of environmentNames) {
    const value = process.env[name];
    if (value !== undefined) environment[name] = value;
  }
  environment.LADDER_NO_CDP = '1';
  if (!localBrowser) environment.CAMOFOX_URL = 'http://127.0.0.1:9';
  return environment;
}

function redactionTerms(environment: Record<string, string>) {
  const terms = new Set<string>();
  const add = (value: string | undefined, minimumLength = 4) => {
    if (!value) return;
    for (const term of [value, encodeURIComponent(value), encodeURI(value)]) {
      if (term.length >= minimumLength) terms.add(term);
    }
  };
  for (const value of Object.values(environment)) add(value);
  add(environment.HOME, 1);
  add(environment.TMPDIR, 1);
  add(process.cwd(), 1);
  return [...terms].sort((left, right) => right.length - left.length);
}

function firstSensitiveIndex(text: string, terms: string[]) {
  let first = -1;
  const consider = (index: number) => {
    if (index >= 0 && (first < 0 || index < first)) first = index;
  };
  for (const term of terms) consider(text.indexOf(term));
  consider(text.indexOf('/'));
  return first;
}

function cleanDetail(output: string) {
  return output
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

function redactOutput(text: string, terms: string[]) {
  const first = firstSensitiveIndex(text, terms);
  return cleanDetail(first >= 0 ? `${text.slice(0, first)}[redacted]` : text);
}

function redactStartupOutput(text: string, command: string, terms: string[]) {
  let output = text;
  const commandTerms = [command, encodeURIComponent(command), encodeURI(command)].filter(
    (term) => term.length > 0,
  );
  for (const term of [...commandTerms, ...terms]) output = output.replaceAll(term, '[redacted]');
  return cleanDetail(output);
}

function startupFailure(error: unknown, command: string, terms: string[]) {
  const original = error instanceof Error && error.message ? error.message : String(error);
  const detail = redactStartupOutput(original, command, terms);
  return new Error(`ladder-search failed to start${detail ? `: ${detail}` : ''}`);
}

function abortError() {
  const error = new Error('ladder-search aborted');
  error.name = 'AbortError';
  return error;
}

function execute(
  command: string,
  argv: string[],
  timeoutMs: number,
  localBrowser: boolean,
  signal?: AbortSignal,
): Promise<LadderResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const environment = childEnvironment(localBrowser);
    const terms = redactionTerms(environment);
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, argv, {
        detached: process.platform !== 'win32',
        env: environment,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      reject(startupFailure(error, command, terms));
      return;
    }
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let aborted = false;
    let tooLarge = false;
    let settled = false;
    const finish = (error?: Error, result?: LadderResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else if (result) resolve(result);
    };
    const kill = () => {
      try {
        if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    };
    const onAbort = () => {
      aborted = true;
      kill();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout!.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > stdoutLimit) {
        tooLarge = true;
        kill();
        return;
      }
      stdout.push(chunk);
    });
    child.stderr!.on('data', (chunk: Buffer) => {
      const remaining = stderrCaptureLimit - stderrBytes;
      if (remaining <= 0) return;
      const part = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      stderrBytes += part.length;
      stderr.push(part);
    });
    child.on('error', (error) => finish(startupFailure(error, command, terms)));
    child.on('close', (code) => {
      if (timedOut) {
        finish(new Error('ladder-search timed out'));
        return;
      }
      if (aborted) {
        finish(abortError());
        return;
      }
      if (tooLarge) {
        finish(new Error('ladder-search output exceeded 2 MB'));
        return;
      }
      if (code === null) {
        finish(new Error('ladder-search exited without an exit code'));
        return;
      }
      finish(undefined, {
        code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: redactOutput(Buffer.concat(stderr).toString('utf8'), terms),
      });
    });
  });
}

function detail(result: LadderResult) {
  return result.stderr ? `: ${result.stderr}` : '';
}

function failure(result: LadderResult) {
  return new Error(`ladder-search exited with code ${result.code}${detail(result)}`);
}

function unavailable(result: LadderResult) {
  return new LadderUnavailable(`ladder-search unavailable${detail(result)}`);
}

function parseHits(stdout: string): WebHit[] {
  const hits: WebHit[] = [];
  for (const line of stdout.split('\n')) {
    const row = line.endsWith('\r') ? line.slice(0, -1) : line;
    if (!row) continue;
    const tab = row.indexOf('\t');
    if (tab < 0) continue;
    const title = row.slice(0, tab);
    const url = row.slice(tab + 1);
    if (url.startsWith('http://') || url.startsWith('https://')) hits.push({ title, url });
  }
  return hits;
}

function parsePage(line: string): WebPage | undefined {
  const row = line.endsWith('\r') ? line.slice(0, -1) : line;
  const fields: string[] = [];
  let rest = row;
  for (let index = 0; index < 4; index++) {
    const tab = rest.indexOf('\t');
    if (tab < 0) return undefined;
    fields.push(rest.slice(0, tab));
    rest = rest.slice(tab + 1);
  }
  const [url, status, rung, title] = fields;
  return { url, status, rung, title, body: rest };
}

function parsePages(stdout: string) {
  const pages = new Map<string, WebPage>();
  for (const line of stdout.split('\n')) {
    const page = parsePage(line);
    if (page) pages.set(page.url, page);
  }
  return pages;
}

function cleanQuery(query: string) {
  return query
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
    .trim();
}

function rejected(url: string, reasonText: string): WebPage {
  return { url, status: 'REJECTED', rung: '-', title: '', body: reasonText };
}

function rejectionReason(error: unknown) {
  return error instanceof Error && error.message ? error.message : String(error);
}

export function createLadderSearch(options: LadderOptions): WebResearch {
  const baseArgs = [...(options.args ?? [])];
  const timeoutMs = options.timeoutMs ?? 90_000;
  const maxChars = options.maxChars ?? 12_000;
  const maxUrls = options.maxUrls ?? 5;
  const localBrowser = options.localBrowser ?? false;
  const resolveUrl = options.resolve ?? ((url: string) => publicUrl(url));
  const run = (argv: string[], signal?: AbortSignal) =>
    execute(options.command, argv, timeoutMs, localBrowser, signal);

  return {
    async search(query, max = 5, signal) {
      const cleaned = cleanQuery(query);
      if (!cleaned) throw new Error('A non-empty query is required.');
      const limit = Number.isFinite(max) ? Math.min(10, Math.max(1, Math.trunc(max))) : 5;
      const result = await run([...baseArgs, 'search', '--max', String(limit), cleaned], signal);
      if (result.code === 2) return [];
      if (result.code === 3) throw unavailable(result);
      if (result.code !== 0) throw failure(result);
      return parseHits(result.stdout);
    },

    async read(urls, signal) {
      const rows: WebPage[] = new Array(urls.length);
      const accepted: Array<{ index: number; url: string }> = [];
      for (const [index, url] of urls.entries()) {
        if (!URL.canParse(url)) {
          rows[index] = rejected(url, 'Invalid URL');
          continue;
        }
        const parsed = new URL(url);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          rows[index] = rejected(url, 'Unsupported protocol');
          continue;
        }
        if (parsed.username || parsed.password) {
          rows[index] = rejected(url, 'Credentials are not allowed');
          continue;
        }
        try {
          await resolveUrl(url);
          accepted.push({ index, url });
        } catch (error) {
          rows[index] = rejected(url, rejectionReason(error));
        }
      }
      const passing = accepted.slice(0, Math.max(0, maxUrls));
      for (const item of accepted.slice(Math.max(0, maxUrls)))
        rows[item.index] = rejected(item.url, 'Too many URLs');
      if (!passing.length) return rows;
      const result = await run(
        [...baseArgs, 'read', '--max-chars', String(maxChars), ...passing.map((item) => item.url)],
        signal,
      );
      if (result.code === 3) throw unavailable(result);
      if (![0, 2, 5].includes(result.code)) throw failure(result);
      const pages = parsePages(result.stdout);
      for (const item of passing)
        rows[item.index] = pages.get(item.url) ?? {
          url: item.url,
          status: 'ERR',
          rung: '-',
          title: '',
          body: 'no result',
        };
      return rows;
    },
  };
}
