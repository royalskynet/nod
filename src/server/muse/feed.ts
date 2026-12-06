import { listFiles, type MuseFile } from './library.ts';
import {
  normalizeGoal,
  normalizeIdea,
  readMuseList,
  type MuseGoal,
  type MuseIdea,
} from './lists.ts';
import type { SessionMemory } from '../../ports/session-memory.ts';

export type MuseTaskRow = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  result?: string | null;
  now?: string | null;
};
export type MuseFeedCard = {
  id: string;
  title: string;
  summary: string;
  time: string;
  source: 'task' | 'file' | 'memory';
};
type SourceState = 'ok' | 'off' | 'unavailable';

function clip(value: string) {
  return value.slice(0, 200);
}

function contains(value: string, query: string) {
  return value.toLowerCase().includes(query);
}

export async function museFeed(input: {
  root?: string;
  tasks?: () => Promise<MuseTaskRow[]>;
  memory?: SessionMemory;
}) {
  const cards: MuseFeedCard[] = [];
  const sources: { tasks: SourceState; files: SourceState; memory: SourceState } = {
    tasks: 'off',
    files: 'off',
    memory: 'off',
  };
  if (input.tasks) {
    try {
      const tasks = [...(await input.tasks())]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 20);
      for (const task of tasks)
        cards.push({
          id: `task:${task.id}`,
          title: task.title,
          summary: clip(task.result || task.now || task.status),
          time: task.updatedAt,
          source: 'task',
        });
      sources.tasks = 'ok';
    } catch {
      sources.tasks = 'unavailable';
    }
  }
  if (input.root) {
    try {
      const listed = await listFiles(input.root, undefined, 'all', {
        limit: 20,
        match: (file) => file.space !== 'muse',
      });
      for (const file of listed.files)
        cards.push({
          id: `file:${file.space}/${file.path}`,
          title: file.name,
          summary: `${file.space === '_root' ? 'Home' : file.space}/${file.path}`,
          time: file.updatedAt,
          source: 'file',
        });
      sources.files = 'ok';
    } catch {
      sources.files = 'unavailable';
    }
  }
  if (input.memory) {
    try {
      for (const item of await input.memory.recent(20)) {
        if (!item.at) continue;
        cards.push({
          id: `memory:${item.id}`,
          title: item.title || 'Session note',
          summary: clip(item.text),
          time: item.at,
          source: 'memory',
        });
      }
      sources.memory = 'ok';
    } catch {
      sources.memory = 'unavailable';
    }
  }
  cards.sort((a, b) => b.time.localeCompare(a.time));
  return { cards: cards.slice(0, 50), sources };
}

export async function museSearch(input: { root?: string; query: string; memory?: SessionMemory }) {
  const query = input.query.trim().toLowerCase();
  let files: MuseFile[] = [];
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
  }
  let goals: MuseGoal[] = [];
  let ideas: MuseIdea[] = [];
  if (input.root) {
    goals = (await readMuseList(input.root, 'goals', normalizeGoal)).items.filter(
      (item) => contains(item.title, query) || contains(item.detail, query),
    );
    ideas = (await readMuseList(input.root, 'ideas', normalizeIdea)).items.filter(
      (item) => contains(item.title, query) || contains(item.detail, query),
    );
  }
  let memory: Array<
    Pick<
      import('../../ports/session-memory.ts').SessionMemoryItem,
      'kind' | 'title' | 'text' | 'project' | 'at'
    >
  > = [];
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
