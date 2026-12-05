export type SessionMemoryItem = {
  id: string;
  kind: 'observation' | 'session' | 'prompt';
  title: string;
  text: string;
  project?: string;
  at?: string;
};

export interface SessionMemory {
  ready(): Promise<boolean>;
  search(query: string, limit?: number, signal?: AbortSignal): Promise<SessionMemoryItem[]>;
  recent(limit?: number, signal?: AbortSignal): Promise<SessionMemoryItem[]>;
}
