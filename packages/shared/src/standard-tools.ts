import { Type } from "@sinclair/typebox";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-entry";
import { AgentState } from "./state.js";
import {
  loadCompanies,
  loadTherapyAreas,
  loadTargets,
  loadKols,
  loadPreferences,
} from "./config.js";
import { writeBrief } from "./brief.js";
import type { Brief } from "./types.js";

/**
 * Registers the boilerplate tools every leaf agent uses:
 *   - load_watchlists
 *   - load_preferences
 *   - state_seen_check / state_seen_append
 *   - cache_get / cache_put
 *   - read_last_run / write_last_run
 *   - write_daily_brief
 *
 * Domain-specific data-fetch tools are registered separately by each plugin.
 */
export function registerStandardTools(api: OpenClawPluginApi, agentId: string): void {
  const state = new AgentState(agentId);

  api.registerTool({
    name: "load_watchlists",
    description: "Returns the user's watchlists (companies, therapy areas, targets, KOLs) and preferences. Always call this once at run start.",
    parameters: Type.Object({}),
    async execute() {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            companies: loadCompanies(),
            therapy_areas: loadTherapyAreas(),
            targets: loadTargets(),
            kols: loadKols(),
            preferences: loadPreferences(),
          }, null, 2),
        }],
      };
    },
  });

  api.registerTool({
    name: "state_seen_check",
    description: `Returns whether a dedupe key has been processed by this agent (${agentId}) before.`,
    parameters: Type.Object({ key: Type.String() }),
    async execute(_id, params) {
      return { content: [{ type: "text", text: JSON.stringify({ seen: state.readSeen().has(params.key) }) }] };
    },
  });

  api.registerTool({
    name: "state_seen_append",
    description: `Marks a dedupe key as processed by this agent (${agentId}). Pass key and optional metadata.`,
    parameters: Type.Object({
      key: Type.String(),
      metadata: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
    }),
    async execute(_id, params) {
      state.appendSeen(params.key, params.metadata ?? {});
      return { content: [{ type: "text", text: "ok" }] };
    },
  });

  api.registerTool({
    name: "read_last_run",
    description: `Returns the timestamp of the agent's last successful run (or null if never).`,
    parameters: Type.Object({}),
    async execute() {
      return { content: [{ type: "text", text: JSON.stringify(state.readLastRun() ?? null) }] };
    },
  });

  api.registerTool({
    name: "cache_get",
    description: "Reads a cached JSON value by key from this agent's state cache.",
    parameters: Type.Object({ key: Type.String() }),
    async execute(_id, params) {
      const v = state.cacheGet(params.key);
      return { content: [{ type: "text", text: JSON.stringify(v) }] };
    },
  });

  api.registerTool({
    name: "cache_put",
    description: "Writes a JSON value to this agent's state cache by key.",
    parameters: Type.Object({ key: Type.String(), value: Type.Unknown() }),
    async execute(_id, params) {
      state.cachePut(params.key, params.value);
      return { content: [{ type: "text", text: "ok" }] };
    },
  });

  api.registerTool({
    name: "write_daily_brief",
    description: `Writes this agent's daily brief to briefs/{date}/${agentId}.md and stamps last_run.json.`,
    parameters: Type.Object({
      date: Type.String({ description: "YYYY-MM-DD" }),
      windowFrom: Type.Union([Type.String(), Type.Null()]),
      coverageSummary: Type.String(),
      findings: Type.Array(Type.Object({
        severity: Type.Union([Type.Literal("P0"), Type.Literal("P1"), Type.Literal("P2"), Type.Literal("P3")]),
        ticker: Type.Optional(Type.String()),
        company: Type.Optional(Type.String()),
        headline: Type.String(),
        why_it_matters: Type.String(),
        source: Type.Object({ url: Type.String(), label: Type.String(), retrieved_at: Type.String() }),
        snippet: Type.String(),
      })),
      openQuestions: Type.Array(Type.String()),
      sourceHealth: Type.Array(Type.Object({
        source: Type.String(),
        status: Type.Union([Type.Literal("ok"), Type.Literal("partial"), Type.Literal("fail")]),
        detail: Type.Optional(Type.String()),
      })),
    }),
    async execute(_id, params) {
      const brief: Brief = {
        agent: agentId,
        date: params.date,
        run_at: new Date().toISOString(),
        window: { from: params.windowFrom, to: new Date().toISOString() },
        coverage_summary: params.coverageSummary,
        findings: params.findings,
        open_questions: params.openQuestions,
        source_health: params.sourceHealth,
      };
      const path = writeBrief(brief);
      state.writeLastRun({ ts: brief.run_at, status: "ok" });
      return { content: [{ type: "text", text: JSON.stringify({ wrote: path, finding_count: brief.findings.length }) }] };
    },
  });
}
