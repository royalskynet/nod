# 04 host-tools-seam：runtime 開一個「主機工具」擴充縫

## 目標
讓 fork 之後能用新檔新增「在 Nod server 行程（主機）執行」的唯讀 Agent 工具，而不必再改 `src/runtime/tools.ts`。本工單只開縫，不新增任何實際工具。

## 做法要點（已決定，不要改方案）

### 新檔 `src/ports/host-tools.ts`
```ts
export interface HostTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  eager?: boolean;
  execute(args: Record<string, unknown>, signal?: AbortSignal): Promise<string>;
}
```

### 新檔 `src/runtime/host-tools.ts`
```ts
import type { HostTool } from '../ports/host-tools.ts';
export const isHostTool = (name: string) => /^host_[a-z0-9_]{1,40}$/.test(name);
export function hostTools(tools: readonly HostTool[]): HostTool[]
```
`hostTools` 檢查每個 name 都通過 `isHostTool` 且不重複，否則丟 `Error`（訊息含該 name）；通過就回傳同序的新陣列。

### 改 `src/runtime/index.ts`（只准最小改動，三處）
1. `createAgentRuntime` 的 dependencies 加選填 `hostTools?: readonly HostTool[]`；建立 runtime 時呼叫一次 `hostTools(dependencies.hostTools ?? [])` 做檢查。
2. 組工具清單的地方（目前是 `...nodTools(turn, skills, dependencies.documentation, dependencies.flights), ...(context.proactivity ? [] : connectedTools(turn)),`）再加一項：非 proactivity 時附上主機工具，每個轉成 `{ name, description, parameters, eager: tool.eager, execute: (args) => tool.execute(args, context.signal) }`（型別不合處用最小的 cast，不改 `NodTool` 定義）。
3. 決定是否把結果包成不可信資料的條件（目前是 `delimitedTools.has(name) || name.startsWith('mcp__') || catalogResult`）加上 `|| isHostTool(name)`。主機工具的結果一律當不可信資料。

關於 `eager`：Nod 在一般（非 restricted）session 會把沒有 `eager` 的工具設成 deferred，模型要先用 `nod_tool_search` 才載得到（`src/providers/pi/index.ts` 的 `exposure` 判斷）。`eager: true` 的主機工具會直接提供給模型。這個欄位必須原樣傳下去，緊接其後既有的 `.map((tool): AgentTool => …)` 會讀 `tool.eager`。

主機工具不呼叫 `confirm`、不寫入任何東西，所以不經核可流程；proactivity（背景主動工作）模式下不提供。

## 不准做的事
- 不改 `src/runtime/tools.ts`、`src/server/*`、`src/providers/*`。
- `src/runtime/index.ts` 的改動（增刪合計）不得超過 25 行；不重排、不格式化整檔。
- 不加依賴。不寫程式碼註解與 JSDoc。不 commit、不 push。
