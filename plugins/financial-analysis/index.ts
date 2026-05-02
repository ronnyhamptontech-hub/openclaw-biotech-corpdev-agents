import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "financial-analysis";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Financial Analysis",
  description: "Builds biotech financial tearsheets bottom-up from SEC XBRL.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "xbrl_company_facts",
      description: "Fetches the SEC XBRL company facts JSON for a CIK — every reported financial fact across filings.",
      parameters: Type.Object({ cik: Type.String() }),
      async execute(_id, params) {
        const cik = params.cik.padStart(10, "0");
        const data = await fetchJson<unknown>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "xbrl_company_concept",
      description: "Fetches a single XBRL concept (e.g., 'Revenues', 'ResearchAndDevelopmentExpense') for a CIK across all periods.",
      parameters: Type.Object({
        cik: Type.String(),
        taxonomy: Type.String({ default: "us-gaap" }),
        tag: Type.String(),
      }),
      async execute(_id, params) {
        const cik = params.cik.padStart(10, "0");
        const url = `https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${params.taxonomy}/${params.tag}.json`;
        const data = await fetchJson<unknown>(url);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "xbrl_frames",
      description: "Returns the same XBRL concept across all reporters in one period (us-gaap tag, period like 'CY2025Q4I'). Use to build peer comp tables.",
      parameters: Type.Object({
        taxonomy: Type.String({ default: "us-gaap" }),
        tag: Type.String(),
        unit: Type.String({ default: "USD" }),
        period: Type.String({ description: "e.g., 'CY2025Q4I' (instant) or 'CY2025Q4' (duration)" }),
      }),
      async execute(_id, params) {
        const url = `https://data.sec.gov/api/xbrl/frames/${params.taxonomy}/${params.tag}/${params.unit}/${params.period}.json`;
        const data = await fetchJson<unknown>(url);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "fetch_filing_html",
      description: "Fetches a filing's HTML body from EDGAR. Use to read footnotes and MD&A that are sparse in XBRL.",
      parameters: Type.Object({ url: Type.String({ description: "Must be on sec.gov" }) }),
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
