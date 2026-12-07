import type { FastifyInstance } from 'fastify';
import type { CaptureAnalytics } from '../analytics.ts';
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
import { museSearch, type MuseTaskRow } from './feed.ts';
import { memoryMuseCards, museCardKinds, museCardPatch, type MuseCardStore } from './cards.ts';

export type MuseDeps = {
  workspace: () => Promise<string | undefined>;
  tasks?: () => Promise<MuseTaskRow[]>;
  memory?: SessionMemory;
  ownerId?: string;
  cards?: MuseCardStore;
  generateBrief?: () => Promise<{ accepted: boolean; reason?: string }>;
  discuss?: (card: import('./cards.ts').MuseCard) => Promise<void>;
  analytics?: CaptureAnalytics;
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
        return bad(reply, '空間無效。');
      const segments = validFilePath(query.path);
      if (!segments) return bad(reply, '檔案路徑無效。');
      const root = await workspace(deps);
      if (!root) return reply.code(404).send({ error: '檔案不存在。' });
      try {
        const path = await fileInside(root, query.space, segments);
        const { stat } = await import('node:fs/promises');
        const info = await stat(path);
        return await sendWorkspaceFile(reply, path, info.size);
      } catch (error) {
        const status = (error as { statusCode?: unknown }).statusCode;
        if (status === 404) return reply.code(404).send({ error: '檔案不存在。' });
        if (status === 413) return reply.code(413).send({ error: '檔案太大。' });
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          return reply.code(404).send({ error: '檔案不存在。' });
        throw error;
      }
    });
  }

  function registerCreateSpaceRoute() {
    app.post('/api/muse/spaces', async (request, reply) => {
      const body = request.body as { name?: unknown } | undefined;
      if (!validSpaceName(body?.name)) return bad(reply, '空間名稱無效。');
      const root = await workspace(deps);
      if (!root) return reply.code(503).send({ error: '工作區無法使用。' });
      try {
        const space = await createSpaceDirectory(root, body.name);
        return reply.code(201).send({ space });
      } catch (error) {
        const status = (error as { statusCode?: unknown }).statusCode;
        if (status === 409) return reply.code(409).send({ error: '空間已存在。' });
        throw error;
      }
    });
  }

  function registerLibraryRoutes() {
    app.get('/api/muse/library', async (request, reply) => {
      const query = request.query as MuseQuery;
      const kind = query.kind ?? 'files';
      if (kind !== 'files' && kind !== 'media') return bad(reply, '檔案庫類型無效。');
      if (query.space !== undefined && query.space !== '_root' && !spaceId.test(query.space))
        return bad(reply, '空間無效。');
      const root = await workspace(deps);
      if (!root) return reply.send({ available: false, files: [], truncated: false });
      try {
        const result = await listFiles(root, query.space, kind);
        return reply.send({ available: true, ...result });
      } catch (error) {
        if ((error as { statusCode?: unknown }).statusCode === 404)
          return reply.code(404).send({ error: '空間不存在。' });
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
    return reply.code(503).send({ error: '工作區無法使用。' });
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
        return bad(reply, '目標無效。');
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
            return { error: Object.assign(new Error('目標清單已滿。'), { statusCode: 409 }) };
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
        return bad(reply, '目標更新無效。');
      const root = await workspace(deps);
      if (!root) return listUnavailable(reply);
      try {
        const goal = await mutateMuseList(root, 'goals', normalizeGoal, (items) => {
          const index = items.findIndex((item) => item.id === id);
          if (index < 0)
            return { error: Object.assign(new Error('目標不存在。'), { statusCode: 404 }) };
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
        if (status === 404) return reply.code(404).send({ error: '目標不存在。' });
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
            return { error: Object.assign(new Error('目標不存在。'), { statusCode: 404 }) };
          return { items: items.filter((item) => item.id !== id), result: undefined };
        });
        return reply.code(204).send();
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 404) return reply.code(404).send({ error: '目標不存在。' });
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
        return bad(reply, '想法無效。');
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
            return { error: Object.assign(new Error('想法清單已滿。'), { statusCode: 409 }) };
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
            return { error: Object.assign(new Error('想法不存在。'), { statusCode: 404 }) };
          return { items: items.filter((item) => item.id !== id), result: undefined };
        });
        return reply.code(204).send();
      } catch (error) {
        const status = listErrorStatus(error);
        if (status === 404) return reply.code(404).send({ error: '想法不存在。' });
        if (status === 409) return reply.code(409).send({ error: (error as Error).message });
        throw error;
      }
    });
  }

  function registerFeedSearchRoutes() {
    const ownerId = deps.ownerId ?? 'local-development';
    const cards = deps.cards ?? memoryMuseCards();
    app.get('/api/muse/feed', async (request, reply) => {
      const query = request.query as { kind?: unknown };
      const kind = typeof query.kind === 'string' ? query.kind : undefined;
      if (kind && !museCardKinds.includes(kind as (typeof museCardKinds)[number]))
        return bad(reply, '動態類型無效。');
      const rows = await cards.list(ownerId, kind as (typeof museCardKinds)[number] | undefined);
      return reply.send({ cards: rows, count: rows.length });
    });
    app.patch('/api/muse/feed/:id', async (request, reply) => {
      const parsed = museCardPatch.safeParse(request.body ?? {});
      if (!parsed.success) return bad(reply, '動態更新無效。');
      const id = (request.params as { id?: string }).id ?? '';
      const row = await cards.patch(ownerId, id, parsed.data);
      if (!row) return reply.code(404).send({ error: '動態不存在。' });
      if (parsed.data.feedback)
        deps.analytics?.({
          event: 'muse_card',
          properties: {
            action: 'feedback',
            kind: row.kind,
            feedback: parsed.data.feedback,
            ...(parsed.data.feedbackReason ? { feedback_reason: parsed.data.feedbackReason } : {}),
          },
        });
      else if (parsed.data.state)
        deps.analytics?.({
          event: 'muse_card',
          properties: { action: 'state', kind: row.kind },
        });
      return reply.send({ card: row });
    });
    app.delete('/api/muse/feedback', async (_request, reply) => {
      return reply.send({ deleted: await cards.deleteFeedback(ownerId) });
    });
    app.post('/api/muse/feed/:id/discuss', async (request, reply) => {
      if (!deps.discuss) return reply.code(503).send({ error: '討論無法使用。' });
      const id = (request.params as { id?: string }).id ?? '';
      const row = await cards.get(ownerId, id);
      if (!row) return reply.code(404).send({ error: '動態不存在。' });
      await deps.discuss(row);
      deps.analytics?.({
        event: 'muse_card',
        properties: { action: 'discussed', kind: row.kind },
      });
      return reply.code(202).send({ accepted: true });
    });
    app.post('/api/muse/brief/run', async (_request, reply) => {
      if (!deps.generateBrief) return reply.code(503).send({ error: '動態生成無法使用。' });
      const result = await deps.generateBrief();
      if (result.accepted && !result.reason)
        deps.analytics?.({ event: 'muse_card', properties: { action: 'brief_started' } });
      return reply.code(result.accepted ? 202 : 429).send(result);
    });
    app.get('/api/muse/search', async (request, reply) => {
      const query = (request.query as { q?: unknown }).q;
      if (typeof query !== 'string' || query.trim().length < 1 || query.trim().length > 200)
        return bad(reply, '搜尋字串無效。');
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
