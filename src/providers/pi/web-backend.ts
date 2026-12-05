import type { WebResearch } from '../../ports/web-research.ts';

type WebBackendOutput = {
  content: [{ type: 'text'; text: string }];
  details: Record<string, never>;
};

function stringValue(value: unknown) {
  return typeof value === 'string' ? [value] : [];
}

function stringArrayValues(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function collectValues(single: unknown, multiple: unknown, maximum: number) {
  const values: string[] = [];
  const seen = new Set<string>();
  for (const item of [...stringValue(single), ...stringArrayValues(multiple)]) {
    const value = item.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    values.push(value);
    if (values.length === maximum) break;
  }
  return values;
}

function output(text: string): WebBackendOutput {
  return { content: [{ type: 'text', text }], details: {} };
}

export async function webBackendResult(
  name: string,
  params: Record<string, unknown>,
  backend: WebResearch | undefined,
  signal?: AbortSignal,
): Promise<WebBackendOutput | undefined> {
  if (!backend) return undefined;
  if (name === 'web_search') {
    const queries = collectValues(params.query, params.queries, 4);
    if (!queries.length) return undefined;
    try {
      const sections: string[] = [];
      let total = 0;
      for (const query of queries) {
        const hits = await backend.search(query, 5, signal);
        total += hits.length;
        sections.push(
          [`Query: ${query}`, ...hits.flatMap((hit) => [hit.title, hit.url])].join('\n'),
        );
      }
      if (!total) return undefined;
      return output(sections.join('\n\n'));
    } catch {
      return undefined;
    }
  }
  if (name !== 'fetch_content') return undefined;
  const urls = collectValues(params.url, params.urls, 5);
  if (!urls.length) return undefined;
  let pages: Awaited<ReturnType<WebResearch['read']>>;
  try {
    pages = await backend.read(urls, signal);
  } catch {
    return undefined;
  }
  if (!pages.some((page) => page.status.startsWith('200'))) return undefined;
  return output(
    pages
      .map(
        (page) =>
          `URL: ${page.url}\nStatus: ${page.status} (${page.rung})\nTitle: ${page.title}\n\n${page.body}`,
      )
      .join('\n\n'),
  );
}
