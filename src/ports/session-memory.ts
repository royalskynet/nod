export type SessionMemoryItem = {
  id: string;
  kind: 'observation' | 'session' | 'prompt';
  title: string;
  text: string;
  project?: string;
  at?: string;
};

export interface SessionMemory {
  search(query: string, limit?: number, signal?: AbortSignal): Promise<SessionMemoryItem[]>;
}
