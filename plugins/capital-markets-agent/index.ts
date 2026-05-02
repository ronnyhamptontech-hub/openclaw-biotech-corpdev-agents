import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "capital-markets-agent";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Capital Markets Agent",
  description: "Tracks biotech financings and computes watchlist cash runway.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "xbrl_company_facts",
      description: "Fetches the SEC XBRL company facts JSON for a CIK (every reported financial fact across filings). Source for cash, burn, R&D.",
      parameters: Type.Object({ cik: Type.String({ description: "10-digit zero-padded CIK" }) }),
      async execute(_id, params) {
        const cik = params.cik.padStart(10, "0");
        const data = await fetchJson<unknown>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "xbrl_company_concept",
      description: "Fetches a single XBRL concept (e.g., us-gaap:CashAndCashEquivalentsAtCarryingValue) across all reporting periods for a CIK.",
      parameters: Type.Object({
        cik: Type.String(),
        taxonomy: Type.String({ default: "us-gaap" }),
        tag: Type.String({ description: "e.g., 'CashAndCashEquivalentsAtCarryingValue'" }),
      }),
      async execute(_id, params) {
        const cik = params.cik.padStart(10, "0");
        const url = `https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${params.taxonomy}/${params.tag}.json`;
        const data = await fetchJson<unknown>(url);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "edgar_search_financings",
      description: "EDGAR full-text search for biotech financing forms (S-1, 424B, FWP, 8-K Item 3.02) in a date window. Filters by SIC if provided.",
      parameters: Type.Object({
        forms: Type.Optional(Type.String({ default: "S-1,424B5,FWP" })),
        startdt: Type.String(),
        enddt: Type.String(),
        sic: Type.Optional(Type.String({ description: "Biotech SIC: 2834, 2836, or 8731" })),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams({
          q: "biotech",
          forms: params.forms ?? "S-1,424B5,FWP",
          dateRange: "custom",
          startdt: params.startdt,
          enddt: params.enddt,
        });
        if (params.sic) qs.set("sic", params.sic);
        const data = await fetchJson<unknown>(`https://efts.sec.gov/LATEST/search-index?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });
  },
});
