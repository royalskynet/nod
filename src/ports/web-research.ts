export type WebHit = { title: string; url: string };
export type WebPage = { url: string; status: string; rung: string; title: string; body: string };
export interface WebResearch {
  search(query: string, max?: number, signal?: AbortSignal): Promise<WebHit[]>;
  read(urls: string[], signal?: AbortSignal): Promise<WebPage[]>;
}
