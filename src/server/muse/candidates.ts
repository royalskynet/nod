import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';

export type MuseCandidate = {
  id: string;
  ownerId: string;
  kind: 'followup' | 'goal' | 'idea' | 'schedule';
  payload: Record<string, unknown>;
  source: 'conversation' | 'event' | 'schedule';
  createdAt: string;
};

const maxCandidatesPerOwner = 30;
const minimumOwnerMessageLength = 200;

export function prescreenOwnerMessage(text: string, sensitive: boolean) {
  const trimmed = text.trim();
  if (trimmed.length < minimumOwnerMessageLength) return null;
  if (sensitive) return null;
  return trimmed.slice(0, 2000);
}

export async function collectCandidate(
  client: Pick<PoolClient, 'query'>,
  input: {
    ownerId: string;
    kind: MuseCandidate['kind'];
    payload: Record<string, unknown>;
    source: MuseCandidate['source'];
  },
) {
  const count = await client.query<{ count: string }>(
    'SELECT count(*)::text AS count FROM muse_candidates WHERE owner_id=$1 AND used_at IS NULL',
    [input.ownerId],
  );
  if (Number(count.rows[0]?.count ?? 0) >= maxCandidatesPerOwner) {
    await client.query(
      `DELETE FROM muse_candidates WHERE id IN (
         SELECT id FROM muse_candidates WHERE owner_id=$1 AND used_at IS NULL
         ORDER BY created_at ASC LIMIT 1)`,
      [input.ownerId],
    );
  }
  const result = await client.query<{ id: string }>(
    `INSERT INTO muse_candidates(id,owner_id,kind,payload,source) VALUES($1,$2,$3,$4::jsonb,$5)
     RETURNING id`,
    [randomUUID(), input.ownerId, input.kind, JSON.stringify(input.payload), input.source],
  );
  return result.rows[0]?.id;
}

export async function unusedCandidates(pool: Pool, ownerId: string, limit = 10) {
  const result = await pool.query(
    `SELECT id,owner_id AS "ownerId",kind,payload,source,created_at AS "createdAt"
     FROM muse_candidates WHERE owner_id=$1 AND used_at IS NULL
     ORDER BY created_at DESC LIMIT $2`,
    [ownerId, limit],
  );
  return result.rows as MuseCandidate[];
}

export async function markCandidatesUsed(
  client: Pick<PoolClient, 'query'>,
  ownerId: string,
  ids: string[],
) {
  if (!ids.length) return;
  await client.query(
    'UPDATE muse_candidates SET used_at=now() WHERE owner_id=$1 AND id=ANY($2::uuid[])',
    [ownerId, ids],
  );
}
