import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "clinical-trials-watcher";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Clinical Trials Watcher",
  description: "Monitors ClinicalTrials.gov v2 for watchlist sponsors, indications, and targets.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "ctgov_search",
      description: "Searches ClinicalTrials.gov v2. Use sponsor / condition / intervention filters and lastUpdate range to pull deltas.",
      parameters: Type.Object({
        sponsor: Type.Optional(Type.String()),
        condition: Type.Optional(Type.String()),
        intervention: Type.Optional(Type.String()),
        lastUpdateFrom: Type.Optional(Type.String({ description: "YYYY-MM-DD" })),
        lastUpdateTo: Type.Optional(Type.String({ description: "YYYY-MM-DD" })),
        pageSize: Type.Optional(Type.Number({ default: 50, maximum: 1000 })),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams();
        if (params.sponsor) qs.set("query.spons", params.sponsor);
        if (params.condition) qs.set("query.cond", params.condition);
        if (params.intervention) qs.set("query.intr", params.intervention);
        if (params.lastUpdateFrom && params.lastUpdateTo) {
          qs.set("filter.lastUpdatePostDateRange", `${params.lastUpdateFrom}_${params.lastUpdateTo}`);
        }
        qs.set(
          "fields",
          "NCTId,BriefTitle,OverallStatus,LeadSponsorName,Phase,PrimaryOutcomeMeasure,EnrollmentCount,StartDate,PrimaryCompletionDate,LastUpdatePostDate,HasResults,Condition,InterventionName",
        );
        qs.set("pageSize", String(params.pageSize ?? 50));
        const data = await fetchJson<unknown>(`https://clinicaltrials.gov/api/v2/studies?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "ctgov_get_study",
      description: "Fetch the full record for one NCT ID (protocol, design, sites, results module if available).",
      parameters: Type.Object({ nct: Type.String() }),
      async execute(_id, params) {
        const data = await fetchJson<unknown>(`https://clinicaltrials.gov/api/v2/studies/${params.nct}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });
  },
});
