import { createReadStream } from 'node:fs';
import { lstat, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { FastifyReply } from 'fastify';
import { resolveInside, spaceId } from './paths.ts';

const maxDownload = 100 * 1024 * 1024;

export function validFilePath(path: unknown): string[] | undefined {
  if (typeof path !== 'string' || !path) return undefined;
  const segments = path.split('/');
  if (
    segments.some(
      (segment) =>
        !segment ||
        segment.startsWith('.') ||
        segment === 'node_modules' ||
        segment.includes('\\') ||
        segment.includes('\0'),
    )
  )
    return undefined;
  return segments;
}

export async function fileInside(root: string, space: string, segments: string[]) {
  if (space === '_root' && segments.length !== 1)
    throw Object.assign(new Error('File does not exist.'), { statusCode: 404 });
  const parts = space === '_root' ? segments : [space, ...segments];
  let current = root;
  for (const [index, segment] of parts.entries()) {
    current = join(current, segment);
    const info = await lstat(current).catch(() => undefined);
    if (!info || info.isSymbolicLink())
      throw Object.assign(new Error('File does not exist.'), { statusCode: 404 });
    if (index < parts.length - 1 && !info.isDirectory())
      throw Object.assign(new Error('File does not exist.'), { statusCode: 404 });
    if (index === parts.length - 1 && !info.isFile())
      throw Object.assign(new Error('File does not exist.'), { statusCode: 404 });
  }
  return resolveInside(root, ...parts);
}

export async function sendWorkspaceFile(reply: FastifyReply, path: string, size: number) {
  if (size > maxDownload) return reply.code(413).send({ error: 'File is too large.' });
  return reply
    .code(200)
    .header('content-type', 'application/octet-stream')
    .header(
      'content-disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(basename(path))}`,
    )
    .header('x-content-type-options', 'nosniff')
    .header('content-length', String(size))
    .send(createReadStream(path));
}

export function validSpaceName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    spaceId.test(value) &&
    value !== '_root' &&
    value !== 'node_modules'
  );
}

export async function createSpaceDirectory(root: string, name: string) {
  const path = join(root, name);
  if (
    await lstat(path).then(
      () => true,
      () => false,
    )
  )
    throw Object.assign(new Error('Space already exists.'), { statusCode: 409 });
  await mkdir(path);
  return { id: name, name, files: 0, updatedAt: null };
}
