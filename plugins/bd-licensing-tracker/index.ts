import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "bd-licensing-tracker";

export default definePluginEntry({
  id: AGENT_ID,
  name: "BD / Licensing Deal Tracker",
  description: "Captures public licensing/collaboration/option deals from SEC 8-K filings.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "edgar_search_8k_item_101",
      description: "EDGAR full-text search for 8-K Item 1.01 (material agreement) disclosures in a date range. Optionally narrow by party name.",
      parameters: Type.Object({
        startdt: Type.String(),
        enddt: Type.String(),
        partyName: Type.Optional(Type.String()),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams({
          q: params.partyName ? `"Item 1.01" "${params.partyName}"` : `"Item 1.01"`,
          forms: "8-K",
          dateRange: "custom",
          startdt: params.startdt,
          enddt: params.enddt,
        });
        const data = await fetchJson<unknown>(`https://efts.sec.gov/LATEST/search-index?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "fetch_8k_exhibit",
      description: "Fetches an EDGAR document (typically an 8-K or its Exhibit 10.x license agreement) given a full URL on sec.gov.",
      parameters: Type.Object({ url: Type.String() }),
      async execute(_id, params) {
        if (!/^https?:\/\/(?:[\w-]+\.)?sec\.gov\//i.test(params.url)) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "URL must be on sec.gov" }) }], isError: true };
        }
        const text = await fetchText(params.url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });
  },
});
