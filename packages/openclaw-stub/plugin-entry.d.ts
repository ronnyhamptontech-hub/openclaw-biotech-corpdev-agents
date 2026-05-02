// Local TypeScript stub for the Openclaw plugin SDK. Replace at deploy time
// with the real `openclaw` npm package. This stub mirrors the public shape
// documented at https://docs.openclaw.ai/plugins/sdk-overview as of fetch
// time and is intentionally minimal — only what these plugins use.
import type { TSchema, Static } from "@sinclair/typebox";

export interface ToolContent {
  type: "text";
  text: string;
}

export interface ToolResult {
  content: ToolContent[];
  isError?: boolean;
}

export interface ToolDefinition<P extends TSchema> {
  name: string;
  description: string;
  parameters: P;
  execute(toolCallId: string, params: Static<P>): Promise<ToolResult> | ToolResult;
}

export interface ToolRegisterOpts {
  optional?: boolean;
}

export interface CommandDefinition {
  name: string;
  description: string;
  // command shape kept open — this stub does not constrain it
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (...args: any[]) => unknown;
}

export type HookEvent =
  | "session.start"
  | "session.end"
  | "turn.before"
  | "turn.after"
  | "tool.before"
  | "tool.after";

export interface HookHandler {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (ctx: any): unknown;
}

export interface OpenClawPluginApi {
  registerTool<P extends TSchema>(tool: ToolDefinition<P>, opts?: ToolRegisterOpts): void;
  registerCommand(def: CommandDefinition): void;
  registerHook(events: HookEvent | HookEvent[], handler: HookHandler, opts?: { priority?: number }): void;
}

export interface PluginEntryDefinition {
  id: string;
  name: string;
  description: string;
  register(api: OpenClawPluginApi): void;
}

export declare function definePluginEntry(def: PluginEntryDefinition): PluginEntryDefinition;
