import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, loadPreferences, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "kol-network";

function pubmedTail(): string {
  const prefs = loadPreferences();
  const email = prefs.api_keys?.pubmed_email ?? prefs.user.email ?? "";
  const tail = `tool=biotech-corpdev-agents&email=${encodeURIComponent(email)}`;
  const key = process.env.PUBMED_API_KEY;
  return key ? `${tail}&api_key=${encodeURIComponent(key)}` : tail;
}

export default definePluginEntry({
  id: AGENT_ID,
  name: "KOL & Scientific Network",
  description: "Maps KOLs and scientific networks from public sources.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "pubmed_authors_for_topic",
      description: "Returns top authors (by paper count over a window) for a topic via PubMed ESearch + ESummary. Use to seed a KOL candidate set.",
      parameters: Type.Object({
        topic: Type.String({ description: "Free-text or MeSH expression" }),
        from: Type.String({ description: "YYYY/MM/DD" }),
        to: Type.String({ description: "YYYY/MM/DD" }),
        retmax: Type.Optional(Type.Number({ default: 200, maximum: 1000 })),
      }),
      async execute(_id, params) {
        const term = `(${params.topic}) AND ("${params.from}"[PDAT] : "${params.to}"[PDAT])`;
        const search = await fetchJson<{ esearchresult: { idlist: string[] } }>(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${params.retmax ?? 200}&term=${encodeURIComponent(term)}&${pubmedTail()}`,
        );
        const ids = search.esearchresult?.idlist ?? [];
        if (ids.length === 0) {
          return { content: [{ type: "text", text: JSON.stringify({ ids: [], summaries: [] }) }] };
        }
        const summary = await fetchJson<unknown>(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}&${pubmedTail()}`,
        );
        return { content: [{ type: "text", text: JSON.stringify({ ids, summary }).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "ctgov_principal_investigators",
      description: "Searches ClinicalTrials.gov v2 for trials in a topic and returns their principal investigators (overall officials).",
      parameters: Type.Object({
        condition: Type.Optional(Type.String()),
        intervention: Type.Optional(Type.String()),
        pageSize: Type.Optional(Type.Number({ default: 100 })),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams();
        if (params.condition) qs.set("query.cond", params.condition);
        if (params.intervention) qs.set("query.intr", params.intervention);
        qs.set("fields", "NCTId,BriefTitle,OverallStatus,LeadSponsorName,OverallOfficialName,OverallOfficialAffiliation,OverallOfficialRole");
        qs.set("pageSize", String(params.pageSize ?? 100));
        const data = await fetchJson<unknown>(`https://clinicaltrials.gov/api/v2/studies?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "orcid_works",
      description: "Fetches a researcher's ORCID works list. Use for author disambiguation.",
      parameters: Type.Object({ orcid: Type.String({ description: "0000-0000-0000-0000 format" }) }),
      async execute(_id, params) {
        const data = await fetchJson<unknown>(`https://pub.orcid.org/v3.0/${params.orcid}/works`, {
          headers: { Accept: "application/json" },
        });
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "cms_open_payments",
      description: "Queries the CMS Open Payments datastore (general or research payments) by physician name fragments and year.",
      parameters: Type.Object({
        firstName: Type.Optional(Type.String()),
        lastName: Type.Optional(Type.String()),
        year: Type.Optional(Type.Number({ description: "e.g., 2024" })),
        limit: Type.Optional(Type.Number({ default: 50, maximum: 500 })),
      }),
      async execute(_id, params) {
        const conditions: string[] = [];
        if (params.firstName) conditions.push(`physician_first_name=${encodeURIComponent(params.firstName)}`);
        if (params.lastName) conditions.push(`physician_last_name=${encodeURIComponent(params.lastName)}`);
        if (params.year) conditions.push(`program_year=${params.year}`);
        const qs = conditions.join("&") + `&size=${params.limit ?? 50}`;
        const url = `https://openpaymentsdata.cms.gov/api/1/datastore/query/be15a5fa-b29f-4f48-92e2-b4ad2c6d5b69/0?${qs}`;
        try {
          const data = await fetchJson<unknown>(url);
          return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
        } catch {
          const text = await fetchText(url);
          return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
        }
      },
    });
  },
});
