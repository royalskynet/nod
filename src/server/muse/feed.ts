import { listFiles, type MuseFile } from './library.ts';
import {
  normalizeGoal,
  normalizeIdea,
  readMuseList,
  type MuseGoal,
  type MuseIdea,
} from './lists.ts';
import type { SessionMemory, SessionMemoryItem } from '../../ports/session-memory.ts';

export type MuseTaskRow = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  result?: string | null;
  now?: string | null;
};
type SourceState = 'ok' | 'off' | 'unavailable';

function contains(value: string, query: string) {
  return value.toLowerCase().includes(query);
}

export async function museSearch(input: { root?: string; query: string; memory?: SessionMemory }) {
  const query = input.query.trim().toLowerCase();
  let files: MuseFile[] = [];
  let goals: MuseGoal[] = [];
  let ideas: MuseIdea[] = [];
  const sources: { files: SourceState; memory: SourceState } = { files: 'off', memory: 'off' };
  if (input.root) {
    try {
      files = (
        await listFiles(input.root, undefined, 'all', {
          limit: 50,
          match: (file) => contains(file.name, query) || contains(file.path, query),
        })
      ).files;
      sources.files = 'ok';
    } catch {
      sources.files = 'unavailable';
    }
    goals = (await readMuseList(input.root, 'goals', normalizeGoal)).items.filter(
      (item) => contains(item.title, query) || contains(item.detail, query),
    );
    ideas = (await readMuseList(input.root, 'ideas', normalizeIdea)).items.filter(
      (item) => contains(item.title, query) || contains(item.detail, query),
    );
  }
  let memory: Array<Pick<SessionMemoryItem, 'kind' | 'title' | 'text' | 'project' | 'at'>> = [];
  if (input.memory) {
    try {
      memory = (await input.memory.search(input.query.trim(), 10)).map((item) => ({
        kind: item.kind,
        title: item.title,
        text: item.text,
        ...(item.project ? { project: item.project } : {}),
        ...(item.at ? { at: item.at } : {}),
      }));
      sources.memory = 'ok';
    } catch {
      sources.memory = 'unavailable';
    }
  }
  return { query: input.query.trim(), files, goals, ideas, memory, sources };
}
