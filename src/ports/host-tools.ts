export interface HostTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  eager?: boolean;
  execute(args: Record<string, unknown>, signal?: AbortSignal): Promise<string>;
}
