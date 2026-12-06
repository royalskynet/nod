import type { FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { listFiles, listSpaces } from './library.ts';
import {
  createSpaceDirectory,
  fileInside,
  sendWorkspaceFile,
  validFilePath,
  validSpaceName,
} from './files.ts';
import { spaceId } from './paths.ts';
import {
  listErrorStatus,
  mutateMuseList,
  normalizeGoal,
  normalizeIdea,
  readMuseList,
  type MuseGoal,
  type MuseIdea,
} from './lists.ts';
import { randomUUID } from 'node:crypto';
import type { SessionMemory } from '../../ports/session-memory.ts';
import { museFeed, museSearch, type MuseTaskRow } from './feed.ts';

export type MuseDeps = {
  workspace: () => Promise<string | undefined>;
  tasks?: () => Promise<MuseTaskRow[]>;
  memory?: SessionMemory;
};

type MuseQuery = { space?: string; kind?: string };

function bad(
  reply: { code: (status: number) => { send: (body: unknown) => unknown } },
  message: string,
) {
  return reply.code(400).send({ error: message });
}

async function workspace(deps: MuseDeps) {
  const root = await deps.workspace();
  return root && existsSync(root) ? root : undefined;
}

export function registerMuseRoutes(app: FastifyInstance, deps: MuseDeps): void {
  function registerSpaceRoutes() {
    app.get('/api/muse/spaces', async (_request, reply) => {
      const root = await workspace(deps);
      if (!root) return reply.send({ available: false, spaces: [] });
      return reply.send({ available: true, spaces: await listSpaces(root) });
    });
  }

  function registerFileRoutes() {
    app.get('/api/muse/library/file', async (request, reply) => {
      const query = request.query as { space?: string; path?: string };
      if (!query.space || (query.space !== '_root' && !spaceId.test(query.space)))
        return bad(reply, 'Invalid space.');
      const segments = validFilePath(query.path);
      if (!segments) return bad(reply, 'Invalid file path.');
      const root = await workspace(deps);
      if (!root) return reply.code(404).send({ error: 'File does not exist.' });
      try {
        const path = await fileInside(root, query.space, segments);
        const { stat } = await import('node:fs/promises');
        const info = await stat(path);
        return await sendWorkspaceFile(reply, path, info.size);
      } catch (error) {
        const status = (error as { statusCode?: unknown }).statusCode;
        if (status === 404) return reply.code(404).send({ error: 'File does not exist.' });
        if (status === 413) return reply.code(413).send({ error: 'File is too large.' });
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          return reply.code(404).send({ error: 'File does not exist.' });
        throw error;
      }
    });
  }

  function registerCreateSpaceRoute() {
    app.post('/api/muse/spaces', async (request, reply) => {
      const body = request.body as { name?: unknown } | undefined;
      if (!validSpaceName(body?.name)) return bad(reply, 'Invalid space name.');
      const root = await workspace(deps);
      if (!root) return reply.code(503).send({ error: 'Workspace is unavailable.' });
      try {
        const space = await createSpaceDirectory(root, body.name);
        return reply.code(201).send({ space });
      } catch (error) {
        const status = (error as { statusCode?: unknown }).statusCode;
        if (status === 409) return reply.code(409).send({ error: 'Space already exists.' });
        throw error;
      }
    });
  }

  function registerLibraryRoutes() {
    app.get('/api/muse/library', async (request, reply) => {
      const query = request.query as MuseQuery;
      const kind = query.kind ?? 'files';
      if (kind !== 'files' && kind !== 'media') return bad(reply, 'Invalid library kind.');
      if (query.space !== undefined && query.space !== '_root' && !spaceId.test(query.space))
        return bad(reply, 'Invalid space.');
      const root = await workspace(deps);
      if (!root) return reply.send({ available: false, files: [], truncated: false });
      try {
        const result = await listFiles(root, query.space, kind);
        return reply.send({ available: true, ...result });
      } catch (error) {
        if ((error as { statusCode?: unknown }).statusCode === 404)
          return reply.code(404).send({ error: 'Space does not exist.' });
        throw error;
      }
    });
  }

  function validKeys(body: Record<string, unknown>, keys: string[]) {
    return Object.keys(body).every((key) => keys.includes(key));
  }

  function validTitle(value: unknown) {
    return typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 200;
  }

  function validDetail(value: unknown) {
    return value === undefined || (typeof value === 'string' && value.length <= 2000);
  }

  function listUnavailable(reply: {
    code: (status: number) => { send: (body: unknown) => unknown };
  }) {
    return reply.code(503).send({ error: 'Workspace is unavailable.' });
  }

  function registerGoalRoutes() {
    app.get('/api/muse/goals', async (_request, reply) => {
      const root = await workspace(deps);
      if (!root) return reply.send({ available: false, invalid: false, goals: [] });
      const result = await readMuseList(root, 'goals', normalizeGoal);
      const goals = result.items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return reply.send({ available: true, invalid: result.invalid, goals });
    });

    app.post('/api/muse/goals', async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (
        !validKeys(body, ['title', 'detail']) ||
        !validTitle(body.title) ||
        !validDetail(body.detail)
      )
        return bad(reply, 'Invalid goal.');
      const root = await workspace(deps);
      if (!root) return listUnavailable(reply);
      const now = new Date().toISOString();
      const goal: MuseGoal = {
        id: randomUUID(),
        title: (body.title as string).trim(),
        detail: typeof body.detail === 'string' ? body.detail : '',
        done: false,
        createdAt: now,
        updatedAt: now,
      };
      try {
        await mutateMuseList(root, 'goals', normalizeGoal, (items) => {
          if (items.length >= 200)
            return { error: Object.assign(new Error('Goal list is full.'), { statusCode: 409 }) };
          return { items: [...items, goal], result: goal };
        });
        return reply.code(201).send({ goal });
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 409) return reply.code(409).send({ error: (error as Error).message });
        throw error;
      }
    });

    app.patch('/api/muse/goals/:id', async (request, reply) => {
      const id = (request.params as { id?: string }).id ?? '';
      const body = (request.body ?? {}) as Record<string, unknown>;
      const keys = ['title', 'detail', 'done'];
      if (
        !validKeys(body, keys) ||
        !keys.some((key) => body[key] !== undefined) ||
        (body.title !== undefined && !validTitle(body.title)) ||
        !validDetail(body.detail) ||
        (body.done !== undefined && typeof body.done !== 'boolean')
      )
        return bad(reply, 'Invalid goal update.');
      const root = await workspace(deps);
      if (!root) return listUnavailable(reply);
      try {
        const goal = await mutateMuseList(root, 'goals', normalizeGoal, (items) => {
          const index = items.findIndex((item) => item.id === id);
          if (index < 0)
            return { error: Object.assign(new Error('Goal does not exist.'), { statusCode: 404 }) };
          const patch: Partial<Pick<MuseGoal, 'title' | 'detail' | 'done'>> = {};
          if (body.title !== undefined) patch.title = (body.title as string).trim();
          if (body.detail !== undefined) patch.detail = body.detail as string;
          if (body.done !== undefined) patch.done = body.done as boolean;
          const updated: MuseGoal = {
            ...items[index],
            ...patch,
            updatedAt: new Date().toISOString(),
          };
          const next = [...items];
          next[index] = updated;
          return { items: next, result: updated };
        });
        return reply.send({ goal });
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 404) return reply.code(404).send({ error: 'Goal does not exist.' });
        if (status === 409) return reply.code(409).send({ error: (error as Error).message });
        throw error;
      }
    });

    app.delete('/api/muse/goals/:id', async (request, reply) => {
      const id = (request.params as { id?: string }).id ?? '';
      const root = await workspace(deps);
      if (!root) return listUnavailable(reply);
      try {
        await mutateMuseList(root, 'goals', normalizeGoal, (items) => {
          if (!items.some((item) => item.id === id))
            return { error: Object.assign(new Error('Goal does not exist.'), { statusCode: 404 }) };
          return { items: items.filter((item) => item.id !== id), result: undefined };
        });
        return reply.code(204).send();
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 404) return reply.code(404).send({ error: 'Goal does not exist.' });
        if (status === 409) return reply.code(409).send({ error: (error as Error).message });
        throw error;
      }
    });
  }

  function registerIdeaRoutes() {
    app.get('/api/muse/ideas', async (_request, reply) => {
      const root = await workspace(deps);
      if (!root) return reply.send({ available: false, invalid: false, ideas: [] });
      const result = await readMuseList(root, 'ideas', normalizeIdea);
      const ideas = result.items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return reply.send({ available: true, invalid: result.invalid, ideas });
    });

    app.post('/api/muse/ideas', async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (
        !validKeys(body, ['title', 'detail', 'group']) ||
        !validTitle(body.title) ||
        !validDetail(body.detail) ||
        (body.group !== undefined &&
          (typeof body.group !== 'string' || body.group.trim().length > 60))
      )
        return bad(reply, 'Invalid idea.');
      const root = await workspace(deps);
      if (!root) return listUnavailable(reply);
      const now = new Date().toISOString();
      const idea: MuseIdea = {
        id: randomUUID(),
        title: (body.title as string).trim(),
        detail: typeof body.detail === 'string' ? body.detail : '',
        group: typeof body.group === 'string' ? body.group.trim() : '',
        createdAt: now,
        updatedAt: now,
      };
      try {
        await mutateMuseList(root, 'ideas', normalizeIdea, (items) => {
          if (items.length >= 200)
            return { error: Object.assign(new Error('Idea list is full.'), { statusCode: 409 }) };
          return { items: [...items, idea], result: idea };
        });
        return reply.code(201).send({ idea });
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 409) return reply.code(409).send({ error: (error as Error).message });
        throw error;
      }
    });

    app.delete('/api/muse/ideas/:id', async (request, reply) => {
      const id = (request.params as { id?: string }).id ?? '';
      const root = await workspace(deps);
      if (!root) return listUnavailable(reply);
      try {
        await mutateMuseList(root, 'ideas', normalizeIdea, (items) => {
          if (!items.some((item) => item.id === id))
            return { error: Object.assign(new Error('Idea does not exist.'), { statusCode: 404 }) };
          return { items: items.filter((item) => item.id !== id), result: undefined };
        });
        return reply.code(204).send();
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 404) return reply.code(404).send({ error: 'Idea does not exist.' });
        if (status === 409) return reply.code(409).send({ error: (error as Error).message });
        throw error;
      }
    });
  }

  function registerFeedSearchRoutes() {
    app.post('/api/muse/debug-beacon', async (request, reply) => {
      try {
        const fs = await import('node:fs');
        const line = JSON.stringify({ t: Date.now(), body: request.body }) + '\n';
        fs.appendFileSync('/tmp/nod-beacon.log', line);
      } catch {}
      return reply.send({ ok: true });
    });

    app.get('/api/muse/feed', async (_request, reply) => {
      const root = await workspace(deps);
      return reply.send(await museFeed({ root, tasks: deps.tasks, memory: deps.memory }));
    });
    app.get('/api/muse/search', async (request, reply) => {
      const query = (request.query as { q?: unknown }).q;
      if (typeof query !== 'string' || query.trim().length < 1 || query.trim().length > 200)
        return bad(reply, 'Invalid search query.');
      const root = await workspace(deps);
      return reply.send(await museSearch({ root, query, memory: deps.memory }));
    });
  }

  registerSpaceRoutes();
  registerCreateSpaceRoute();
  registerLibraryRoutes();
  registerFileRoutes();
  registerGoalRoutes();
  registerIdeaRoutes();
  registerFeedSearchRoutes();
}
