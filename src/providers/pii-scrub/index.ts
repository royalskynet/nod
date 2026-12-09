const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);

export type PiiScrub = (texts: string[], signal?: AbortSignal) => Promise<string[]>;

export function createPiiScrub(options: { url: string; timeoutMs?: number }): PiiScrub {
  let endpoint: URL;
  try {
    endpoint = new URL('/scrub', options.url);
  } catch {
    throw new Error('PII scrub url must be a loopback http URL');
  }
  if (
    endpoint.protocol !== 'http:' ||
    !loopbackHosts.has(endpoint.hostname) ||
    endpoint.username !== '' ||
    endpoint.password !== ''
  )
    throw new Error('PII scrub url must be a loopback http URL');
  const timeoutMs = options.timeoutMs ?? 15000;

  return async (texts, signal) => {
    if (texts.length === 0) return [];
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texts }),
      signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]),
    });
    if (!response.ok) throw new Error(`PII scrub failed: HTTP ${response.status}`);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new Error('PII scrub returned invalid JSON');
    }
    const scrubbed =
      typeof body === 'object' && body !== null ? (body as { texts?: unknown }).texts : undefined;
    if (
      !Array.isArray(scrubbed) ||
      scrubbed.length !== texts.length ||
      !scrubbed.every((text) => typeof text === 'string')
    )
      throw new Error('PII scrub returned an unsupported shape');
    return scrubbed as string[];
  };
}
