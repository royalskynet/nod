import { realpath } from 'node:fs/promises';
import { isAbsolute, join, normalize, sep } from 'node:path';

export const spaceId = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;

export async function resolveInside(root: string, ...segments: string[]): Promise<string> {
  for (const segment of segments) {
    if (
      !segment ||
      isAbsolute(segment) ||
      segment.includes('\0') ||
      segment.includes('\\') ||
      normalize(segment).split('/').includes('..')
    )
      throw new Error('Path is outside the workspace.');
  }
  const realRoot = await realpath(root);
  const result = await realpath(join(realRoot, ...segments));
  if (result !== realRoot && !result.startsWith(realRoot + sep))
    throw new Error('Path is outside the workspace.');
  return result;
}
