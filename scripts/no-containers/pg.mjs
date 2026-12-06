import EmbeddedPostgres from 'embedded-postgres';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const dataDir = process.env.NOD_NO_CONTAINERS_PG_DATA || join(root, 'data');
const port = 54329;
const user = 'postgres';
const password = 'password';

if (process.argv[2] === 'stop') {
  const pid = Math.trunc(Number(
    (await readFile(join(dataDir, 'postmaster.pid'), 'utf8').catch(() => '')).split('\n')[0]
  ));
  let comm = '';
  try {
    comm = execFileSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8' });
  } catch {}
  if (Number.isInteger(pid) && comm.includes('postgres')) {
    try {
      process.kill(pid, 'SIGINT');
    } catch {}
    for (let i = 0; i < 30; i += 1) {
      try {
        process.kill(pid, 0);
        console.log(`waiting for postgres to exit (${i + 1}/30)`);
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch {
        break;
      }
    }
  }
  process.exit(0);
}

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  port,
  user,
  password,
  persistent: true,
  autoRehydrateSymlinks: true,
});
if (!existsSync(join(dataDir, 'PG_VERSION'))) await pg.initialise();
await pg.start();
await pg.createDatabase('nod').catch((error) => {
  if (!/already exists/.test(String(error))) throw error;
});
console.log(`DATABASE_URL=postgres://${user}:${password}@127.0.0.1:${port}/nod`);
