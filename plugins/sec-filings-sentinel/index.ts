import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "sec-filings-sentinel";

interface EdgarSubmissionsResponse {
  cik: string;
  name: string;
  filings: {
    recent: {
      accessionNumber: string[];
      filingDate: string[];
      reportDate: string[];
      form: string[];
      primaryDocument: string[];
      items?: string[];
    };
  };
}

export default definePluginEntry({
  id: AGENT_ID,
  name: "SEC Filings Sentinel",
  description: "Monitors SEC EDGAR for material filings on watchlist biotech companies.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "edgar_fetch_submissions",
      description: "Fetches the EDGAR submissions index for a single CIK (10-digit zero-padded). Returns recent filings with form, date, accession, and document URL.",
      parameters: Type.Object({
        cik: Type.String({ description: "10-digit zero-padded CIK, e.g., '0001815776'" }),
      }),
      async execute(_id, params) {
        const cik = params.cik.padStart(10, "0");
        const data = await fetchJson<EdgarSubmissionsResponse>(`https://data.sec.gov/submissions/CIK${cik}.json`);
        const r = data.filings.recent;
        const out = r.accessionNumber.map((acc, i) => ({
          accession: acc,
          form: r.form[i],
          filed: r.filingDate[i],
          report_date: r.reportDate[i],
          document: r.primaryDocument[i],
          items: r.items?.[i] ?? null,
          url: `https://www.sec.gov/Archives/edgar/data/${parseInt(cik, 10)}/${acc.replace(/-/g, "")}/${r.primaryDocument[i]}`,
        }));
        return { content: [{ type: "text", text: JSON.stringify({ cik: data.cik, name: data.name, count: out.length, filings: out.slice(0, 200) }, null, 2) }] };
      },
    });

    api.registerTool({
      name: "edgar_fetch_filing",
      description: "Fetches the body of a specific filing document (HTML/text). Use after edgar_fetch_submissions.",
      parameters: Type.Object({
        cik: Type.String(),
        accession: Type.String({ description: "Accession number with dashes, e.g., '0001815776-26-000045'" }),
        filename: Type.String(),
      }),
      async execute(_id, params) {
        const accNoDash = params.accession.replace(/-/g, "");
        const cikNum = parseInt(params.cik, 10);
        const url = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/${params.filename}`;
        const text = await fetchText(url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "edgar_full_text_search",
      description: "EDGAR full-text search across filings. Use to find topic-driven hits across companies (e.g., '8-K Item 8.01' + sponsor name).",
      parameters: Type.Object({
        q: Type.String(),
        forms: Type.Optional(Type.String({ description: "e.g., '8-K' or 'S-1,424B5'" })),
        startdt: Type.Optional(Type.String()),
        enddt: Type.Optional(Type.String()),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams({ q: params.q });
        if (params.forms) qs.set("forms", params.forms);
        if (params.startdt && params.enddt) {
          qs.set("dateRange", "custom");
          qs.set("startdt", params.startdt);
          qs.set("enddt", params.enddt);
        }
        const data = await fetchJson<unknown>(`https://efts.sec.gov/LATEST/search-index?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });
  },
});
