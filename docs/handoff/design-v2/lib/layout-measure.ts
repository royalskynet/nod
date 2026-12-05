import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Box = { display: string; left: number; right: number; top: number; bottom: number; width: number };
export type Measured = Record<string, Record<string, Box | null>>;

function cssFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) =>
      entry.isDirectory()
        ? cssFiles(join(directory, entry.name))
        : entry.name.endsWith('.css')
          ? [join(directory, entry.name)]
          : [],
    );
}

export function museCss(root = 'src/web/muse') {
  const files = cssFiles(root);
  const tokens = files.filter((file) => file.endsWith('/tokens.css'));
  const rest = files.filter((file) => !file.endsWith('/tokens.css'));
  return [...tokens, ...rest].map((file) => readFileSync(file, 'utf8')).join('\n');
}

export function measure(
  directory: string,
  cases: Array<{ name: string; html: string; width: number }>,
  css: string,
  testids: string[],
  height = 800,
): Measured {
  const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (!existsSync(chrome)) throw new Error(`verify: 找不到 Chrome（${chrome}），可用環境變數 CHROME 指定`);
  const frames = cases.map((item) => ({
    name: item.name,
    width: item.width,
    doc: `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%}#host{display:flex;flex-direction:column;height:100%}\n${css}</style><div id="host" class="app-shell muse-app-shell">${item.html}</div>`,
  }));
  const script = `
const frames = ${JSON.stringify(frames).replaceAll('</', '<\\/')};
const testids = ${JSON.stringify(testids)};
const out = {};
let pending = frames.length;
for (const item of frames) {
  const frame = document.createElement('iframe');
  frame.width = String(item.width);
  frame.height = '${height}';
  frame.style.border = '0';
  frame.style.display = 'block';
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    out[item.name] = { viewport: { display: '', left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight, width: view.innerWidth } };
    for (const id of testids) {
      const element = doc.querySelector('[data-testid="' + id + '"]');
      if (!element) { out[item.name][id] = null; continue; }
      const rect = element.getBoundingClientRect();
      out[item.name][id] = { display: view.getComputedStyle(element).display, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width };
    }
    pending -= 1;
    if (!pending) {
      const pre = document.createElement('pre');
      pre.id = 'measured';
      pre.textContent = JSON.stringify(out);
      document.body.append(pre);
    }
  });
  frame.srcdoc = item.doc;
  document.body.append(frame);
}
`;
  const page = join(directory, 'layout-page.html');
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>${script}</script></body>`);
  const dumped = execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--hide-scrollbars',
      '--window-size=1700,1000',
      '--virtual-time-budget=4000',
      `--user-data-dir=${join(process.cwd(), directory, 'chrome-profile')}`,
      '--dump-dom',
      `file://${join(process.cwd(), page)}`,
    ],
    { encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 },
  );
  const match = /<pre id="measured">([^<]*)<\/pre>/.exec(dumped);
  if (!match) throw new Error('verify: Chrome 沒有回傳量測結果');
  return JSON.parse(
    match[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>'),
  ) as Measured;
}
