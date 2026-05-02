import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fetchJson, registerStandardTools, projectRoot } from "@biotech/shared";

const AGENT_ID = "competitive-landscape";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Competitive Landscape",
  description: "Builds ranked competitive matrices and identifies white space.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "load_brief",
      description: "Reads another agent's brief markdown for a given date. Use to aggregate upstream agent outputs (e.g., clinical-trials-watcher, sec-filings-sentinel).",
      parameters: Type.Object({
        date: Type.String({ description: "YYYY-MM-DD" }),
        agentId: Type.String(),
      }),
      async execute(_id, params) {
        const p = join(projectRoot(), "briefs", params.date, `${params.agentId}.md`);
        if (!existsSync(p)) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "brief not found", path: p }) }], isError: true };
        }
        return { content: [{ type: "text", text: readFileSync(p, "utf8").slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "ctgov_search",
      description: "Searches ClinicalTrials.gov v2 (same as the trials watcher) — for ad-hoc competitive scans.",
      parameters: Type.Object({
        condition: Type.Optional(Type.String()),
        intervention: Type.Optional(Type.String()),
        phase: Type.Optional(Type.String()),
        pageSize: Type.Optional(Type.Number({ default: 100, maximum: 1000 })),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams();
        if (params.condition) qs.set("query.cond", params.condition);
        if (params.intervention) qs.set("query.intr", params.intervention);
        if (params.phase) qs.set("filter.advanced", `AREA[Phase]${params.phase}`);
        qs.set("fields", "NCTId,BriefTitle,OverallStatus,LeadSponsorName,Phase,Condition,InterventionName,PrimaryCompletionDate,StartDate");
        qs.set("pageSize", String(params.pageSize ?? 100));
        const data = await fetchJson<unknown>(`https://clinicaltrials.gov/api/v2/studies?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });
  },
});
