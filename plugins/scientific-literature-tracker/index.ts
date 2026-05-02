import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, loadPreferences, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "scientific-literature-tracker";

function pubmedTail(): string {
  const prefs = loadPreferences();
  const email = prefs.api_keys?.pubmed_email ?? prefs.user.email ?? "";
  const tail = `tool=biotech-corpdev-agents&email=${encodeURIComponent(email)}`;
  const key = process.env.PUBMED_API_KEY;
  return key ? `${tail}&api_key=${encodeURIComponent(key)}` : tail;
}

export default definePluginEntry({
  id: AGENT_ID,
  name: "Scientific Literature Tracker",
  description: "Tracks PubMed, preprints, and conference abstracts.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "pubmed_search",
      description: "PubMed E-utilities ESearch. Returns matching PMIDs for a query (use MeSH terms, [Author], date filters). Polite-pool email is added automatically.",
      parameters: Type.Object({
        term: Type.String({ description: "PubMed query, e.g., '(KRAS G12D[Title/Abstract]) AND (\"2026/04/01\"[PDAT] : \"2026/04/30\"[PDAT])'" }),
        retmax: Type.Optional(Type.Number({ default: 100, maximum: 10_000 })),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams({
          db: "pubmed",
          term: params.term,
          retmode: "json",
          retmax: String(params.retmax ?? 100),
        });
        const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${qs}&${pubmedTail()}`;
        const data = await fetchJson<unknown>(url);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "pubmed_fetch",
      description: "PubMed EFetch — retrieves full records (XML) for a list of PMIDs. Use after pubmed_search.",
      parameters: Type.Object({
        pmids: Type.Array(Type.String(), { maxItems: 200 }),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams({ db: "pubmed", id: params.pmids.join(","), rettype: "abstract", retmode: "xml" });
        const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?${qs}&${pubmedTail()}`;
        const text = await fetchText(url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "biorxiv_recent",
      description: "Pulls recent bioRxiv/medRxiv preprints in a date range. server is 'biorxiv' or 'medrxiv'.",
      parameters: Type.Object({
        server: Type.Union([Type.Literal("biorxiv"), Type.Literal("medrxiv")]),
        from: Type.String({ description: "YYYY-MM-DD" }),
        to: Type.String({ description: "YYYY-MM-DD" }),
        cursor: Type.Optional(Type.Number({ default: 0 })),
      }),
      async execute(_id, params) {
        const url = `https://api.biorxiv.org/details/${params.server}/${params.from}/${params.to}/${params.cursor ?? 0}`;
        const data = await fetchJson<unknown>(url);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "europepmc_search",
      description: "Europe PMC search across PubMed + preprints + Agricola. Useful as a cross-source check.",
      parameters: Type.Object({ query: Type.String(), pageSize: Type.Optional(Type.Number({ default: 50, maximum: 1000 })) }),
      async execute(_id, params) {
        const qs = new URLSearchParams({ query: params.query, format: "json", pageSize: String(params.pageSize ?? 50) });
        const data = await fetchJson<unknown>(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });
  },
});
