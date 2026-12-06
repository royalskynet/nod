import { readdir, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { spaceId } from './paths.ts';

export type MuseSpace = { id: string; name: string; files: number; updatedAt: string | null };
export type MuseFile = {
  space: string;
  path: string;
  name: string;
  ext: string;
  size: number;
  kind: 'file' | 'media';
  updatedAt: string;
};

const mediaExtensions = new Set(
  'png jpg jpeg gif webp svg mp3 wav m4a ogg mp4 mov webm mkv'.split(' '),
);
const entryBudget = 20000;

function iso(date: Date) {
  return date.toISOString();
}

function fileKind(path: string) {
  const ext = extname(path).slice(1).toLowerCase();
  return mediaExtensions.has(ext) ? 'media' : 'file';
}

async function safeStat(path: string) {
  try {
    return await stat(path);
  } catch {
    return undefined;
  }
}

async function rootFiles(root: string, budget: { used: number; exceeded: boolean }) {
  const files: MuseFile[] = [];
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    budget.used += 1;
    if (budget.used > entryBudget) {
      budget.exceeded = true;
      break;
    }
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || !entry.isFile()) continue;
    const info = await safeStat(join(root, entry.name));
    if (!info?.isFile()) continue;
    files.push({
      space: '_root',
      path: entry.name,
      name: entry.name,
      ext: extname(entry.name).slice(1).toLowerCase(),
      size: info.size,
      kind: fileKind(entry.name),
      updatedAt: iso(info.mtime),
    });
  }
  return files;
}

async function walkSpace(root: string, space: string, budget: { used: number; exceeded: boolean }) {
  const files: MuseFile[] = [];
  const base = join(root, space);
  async function walk(directory: string, relative: string, depth: number) {
    if (budget.exceeded) return;
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      budget.used += 1;
      if (budget.used > entryBudget) {
        budget.exceeded = true;
        return;
      }
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink())
        continue;
      const path = relative ? `${relative}/${entry.name}` : entry.name;
      const full = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (depth < 6) await walk(full, path, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const info = await safeStat(full);
      if (!info?.isFile()) continue;
      files.push({
        space,
        path,
        name: basename(entry.name),
        ext: extname(entry.name).slice(1).toLowerCase(),
        size: info.size,
        kind: fileKind(entry.name),
        updatedAt: iso(info.mtime),
      });
    }
  }
  await walk(base, '', 1);
  return files;
}

async function spaceNames(root: string) {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.isSymbolicLink() &&
        !entry.name.startsWith('.') &&
        entry.name !== 'node_modules' &&
        spaceId.test(entry.name),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

async function collectFiles(root: string, spaces: string[], includeRoot: boolean) {
  const budget = { used: 0, exceeded: false };
  const files = includeRoot ? [...(await rootFiles(root, budget))] : [];
  for (const space of spaces) {
    if (budget.exceeded) break;
    files.push(...(await walkSpace(root, space, budget)));
  }
  return { files, walked: budget.exceeded };
}

function sortFiles(files: MuseFile[]) {
  return files.sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.path.localeCompare(b.path),
  );
}

export async function listFiles(
  root: string,
  space: string | undefined,
  kind: 'files' | 'media' | 'all',
  options?: { limit?: number; match?: (file: MuseFile) => boolean },
): Promise<{ files: MuseFile[]; truncated: boolean }> {
  const spaces = await spaceNames(root);
  if (space !== undefined && space !== '_root' && !spaces.includes(space)) {
    const error = new Error('Space does not exist.') as Error & { statusCode: number };
    error.statusCode = 404;
    throw error;
  }
  const selected = space === undefined ? spaces : space === '_root' ? [] : [space];
  const collected =
    space === '_root'
      ? { files: await rootFiles(root, { used: 0, exceeded: false }), walked: false }
      : await collectFiles(root, selected, space === undefined);
  const wanted = kind === 'all' ? undefined : kind === 'media' ? 'media' : 'file';
  const filtered = sortFiles(
    collected.files.filter(
      (file) => (!wanted || file.kind === wanted) && (!options?.match || options.match(file)),
    ),
  );
  const limit = Math.max(0, Math.min(500, Math.trunc(options?.limit ?? 500)));
  return {
    files: filtered.slice(0, limit),
    truncated: collected.walked || filtered.length > limit,
  };
}

export async function listSpaces(root: string): Promise<MuseSpace[]> {
  const spaces = ['_root', ...(await spaceNames(root))];
  const result: MuseSpace[] = [];
  for (const space of spaces) {
    const listed = await listFiles(root, space, 'all', { limit: 500 });
    result.push({
      id: space,
      name: space === '_root' ? 'Home' : space,
      files: listed.files.length,
      updatedAt: listed.files[0]?.updatedAt ?? null,
    });
  }
  return result;
}
