import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const previewDir = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(previewDir, 'dist');
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function usage() {
  console.error('Usage: node measure.mjs --width <px> --height <px>');
}

function dimension(flag) {
  const index = process.argv.indexOf(flag);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (!value || !/^[1-9][0-9]*$/.test(value)) {
    usage();
    process.exit(1);
  }
  return Number(value);
}

function decodeHtml(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, value) =>
      String.fromCodePoint(Math.trunc(Number(`0x${value}`))),
    )
    .replace(/&#([0-9]+);/g, (_, value) => String.fromCodePoint(Math.trunc(Number(value))))
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function serveStatic() {
  return createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }
    const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
    const filePath = resolve(distDir, relativePath);
    if (filePath !== distDir && !filePath.startsWith(`${distDir}${sep}`)) {
      response.writeHead(403);
      response.end();
      return;
    }
    response.writeHead(200, {
      'content-type': mimeTypes[extname(filePath)] ?? 'application/octet-stream',
    });
    createReadStream(filePath)
      .on('error', () => {
        if (!response.headersSent) response.writeHead(404);
        response.end();
      })
      .pipe(response);
  });
}

function listen(server) {
  return new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        rejectListen(new Error('Static server did not expose a port.'));
        return;
      }
      resolveListen(address.port);
    });
  });
}

function close(server) {
  return new Promise((resolveClose) => server.close(() => resolveClose()));
}

function runChrome(url, width, height, profileDir) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(
      chromePath,
      [
        '--headless',
        '--no-sandbox',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        `--user-data-dir=${profileDir}`,
        `--window-size=${width},${height}`,
        '--virtual-time-budget=2000',
        '--dump-dom',
        url,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000 },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', rejectRun);
    child.on('close', (code, signal) => {
      if (code === 0) {
        resolveRun(stdout);
        return;
      }
      rejectRun(
        new Error(
          `Chrome exited with ${signal ? `signal ${signal}` : `code ${code}`}.${stderr ? `\n${stderr.trim()}` : ''}`,
        ),
      );
    });
  });
}

const width = dimension('--width');
const height = dimension('--height');

if (!existsSync(chromePath)) {
  console.error(`Chrome not found at ${chromePath}`);
  process.exit(2);
}
if (!existsSync(join(distDir, 'index.html'))) {
  console.error(`Missing ${join(distDir, 'index.html')}; run vite build first.`);
  process.exit(1);
}

const server = serveStatic();
const profileDir = await mkdtemp(join(tmpdir(), 'muse-preview-chrome-'));
try {
  const port = await listen(server);
  const dom = await runChrome(`http://127.0.0.1:${port}/index.html`, width, height, profileDir);
  const match = dom.match(/<pre[^>]*id="muse-measure"[^>]*>([\s\S]*?)<\/pre>/);
  if (!match) throw new Error('Chrome output did not contain #muse-measure.');
  const json = decodeHtml(match[1]).trim();
  const measurements = JSON.parse(json);
  if (!Array.isArray(measurements)) throw new Error('#muse-measure did not contain a JSON array.');
  console.log(json);
  console.log(`measured=${measurements.length} testids`);
} finally {
  await close(server);
  await rm(profileDir, { recursive: true, force: true });
}
