import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createDefaultAdapters } from '../src/server/composition.ts';

interface BootFixture {
  bin: string;
  noContainers: string;
  root: string;
  script: string;
  cleanup: () => Promise<void>;
}

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

async function writeExecutable(path: string, content: string) {
  await writeFile(path, content);
  await chmod(path, 0o755);
}

async function makeBootFixture(): Promise<BootFixture> {
  const root = await mkdtemp(join(tmpdir(), 'nod-boot-check-'));
  const noContainers = join(root, 'scripts', 'no-containers');
  const bin = join(root, 'bin');
  await mkdir(join(noContainers, 'data'), { recursive: true });
  await mkdir(bin);
  const script = join(noContainers, 'boot-check.sh');
  await copyFile(join(repositoryRoot, 'scripts', 'no-containers', 'boot-check.sh'), script);
  await chmod(script, 0o755);
  return {
    bin,
    noContainers,
    root,
    script,
    cleanup: () => rm(root, { force: true, recursive: true }),
  };
}

function runBoot(fixture: BootFixture, env: NodeJS.ProcessEnv) {
  return new Promise<{ code: number | null; stderr: string; stdout: string }>((resolve) => {
    const child = spawn('bash', [fixture.script], {
      env: { ...process.env, ...env, PATH: `${fixture.bin}:${process.env.PATH}` },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 8000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stderr, stdout });
    });
  });
}

async function assertProcessExits(pid: number) {
  for (let i = 0; i < 30; i += 1) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`process ${pid} is still running`);
}

test('NOD_NO_CONTAINERS=1 assembles adapters without the container browser or docker workspace', async () => {
  const adapters = createDefaultAdapters({ NOD_NO_CONTAINERS: '1' });
  assert.equal(adapters.computer.typedLogin, undefined);
  assert.equal(adapters.computer.screenStatus('thread').state, 'unavailable');
  assert.equal(adapters.workspace.available?.(), false);
  assert.throws(
    () =>
      adapters.workspace.open({
        threadId: 'thread',
        workspacePath: '/workspace/thread',
        signal: new AbortController().signal,
      }),
    /NOD_NO_CONTAINERS/,
  );
  await assert.rejects(adapters.computer.act('thread', { action: 'open' }), /NOD_NO_CONTAINERS/);
  await assert.rejects(
    adapters.workspace.readArtifact('thread', 'file.txt', 1024),
    /NOD_NO_CONTAINERS/,
  );
});

test('without NOD_NO_CONTAINERS the docker workspace and container browser are assembled', () => {
  const adapters = createDefaultAdapters({});
  assert.equal(adapters.workspace.available?.(), true);
  assert.equal(typeof adapters.computer.typedLogin, 'function');
});

test('postgres startup timeout exits and cleans up the launcher it started', async () => {
  const fixture = await makeBootFixture();
  let launcherPid = 0;
  try {
    const pidFile = join(fixture.root, 'launcher.pid');
    await writeExecutable(
      join(fixture.bin, 'node'),
      `#!/bin/sh\necho $$ > '${pidFile}'\nexec sleep 30\n`,
    );
    const result = await runBoot(fixture, { BOOT_PG_TIMEOUT_SECONDS: '1' });
    assert.notEqual(result.code, 0);
    launcherPid = Math.trunc(Number(await readFile(pidFile, 'utf8')));
    assert.ok(Number.isInteger(launcherPid));
    await assertProcessExits(launcherPid);
  } finally {
    if (launcherPid) {
      try {
        process.kill(launcherPid, 'SIGKILL');
      } catch {}
    }
    await fixture.cleanup();
  }
});

test('cleanup does not stop postgres that was already running', async () => {
  const fixture = await makeBootFixture();
  const postgresPath = join(fixture.root, 'postgres');
  await copyFile('/bin/sleep', postgresPath);
  await chmod(postgresPath, 0o755);
  const postgres = spawn(postgresPath, ['30'], { stdio: 'ignore' });
  try {
    assert.ok(postgres.pid);
    await writeFile(join(fixture.noContainers, 'data', 'postmaster.pid'), `${postgres.pid}\n`);
    await writeExecutable(
      join(fixture.bin, 'node'),
      '#!/bin/sh\nprintf "DATABASE_URL=postgres://example\\n"\nexec sleep 30\n',
    );
    await writeExecutable(join(fixture.bin, 'openssl'), '#!/bin/sh\necho deadbeef\n');
    await writeExecutable(join(fixture.bin, 'pnpm'), '#!/bin/sh\nexec sleep 30\n');
    await writeExecutable(join(fixture.bin, 'curl'), '#!/bin/sh\nprintf 000\nexit 1\n');
    const result = await runBoot(fixture, {
      BOOT_HEALTH_TIMEOUT_SECONDS: '1',
      BOOT_PG_TIMEOUT_SECONDS: '1',
    });
    assert.notEqual(result.code, 0);
    assert.doesNotThrow(() => process.kill(postgres.pid!, 0));
  } finally {
    postgres.kill('SIGKILL');
    await fixture.cleanup();
  }
});
