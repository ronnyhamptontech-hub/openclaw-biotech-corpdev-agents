import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "patent-ip-monitor";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Patent & IP Monitor",
  description: "Monitors USPTO grants/applications, PTAB IPRs, court litigation, and Orange Book LoE.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "patentsview_search",
      description: "Queries the USPTO PatentsView API. Pass a JSON query body (assignee_organization, abstract, claims, etc.). See https://patentsview.org for the query language.",
      parameters: Type.Object({
        endpoint: Type.Union([Type.Literal("patents"), Type.Literal("applications")], { default: "patents" }),
        query: Type.Unknown({ description: "PatentsView query object" }),
        fields: Type.Optional(Type.Array(Type.String())),
        per_page: Type.Optional(Type.Number({ default: 50, maximum: 1000 })),
      }),
      async execute(_id, params) {
        const url = `https://api.patentsview.org/${params.endpoint}/query`;
        const body = JSON.stringify({
          q: params.query,
          f: params.fields ?? ["patent_number", "patent_title", "patent_date", "assignee_organization", "cpc_subgroup_id"],
          o: { per_page: params.per_page ?? 50 },
        });
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });
        const text = await res.text();
        if (!res.ok) {
          return { content: [{ type: "text", text: JSON.stringify({ status: res.status, body: text.slice(0, 5_000) }) }], isError: true };
        }
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "orange_book_query",
      description: "Fetches a page from the FDA Orange Book search (Approved Drug Products). Use for listed-patent and exclusivity lookups by ingredient or applicant.",
      parameters: Type.Object({ url: Type.String({ description: "Must be on accessdata.fda.gov" }) }),
      async execute(_id, params) {
        if (!/^https?:\/\/(?:[\w-]+\.)?accessdata\.fda\.gov\//i.test(params.url)) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "URL must be on accessdata.fda.gov" }) }], isError: true };
        }
        const text = await fetchText(params.url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "ptab_search",
      description: "Queries the USPTO PTAB API for inter partes reviews. Filters by party, patent number, date.",
      parameters: Type.Object({
        partyName: Type.Optional(Type.String()),
        patentNumber: Type.Optional(Type.String()),
        startDate: Type.Optional(Type.String()),
        endDate: Type.Optional(Type.String()),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams();
        if (params.partyName) qs.set("party", params.partyName);
        if (params.patentNumber) qs.set("patent", params.patentNumber);
        if (params.startDate) qs.set("startDate", params.startDate);
        if (params.endDate) qs.set("endDate", params.endDate);
        const data = await fetchJson<unknown>(`https://developer.uspto.gov/ptab-api/proceedings?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });
  },
});
