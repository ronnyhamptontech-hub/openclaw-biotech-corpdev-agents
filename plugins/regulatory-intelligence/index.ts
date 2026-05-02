import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchJson, fetchText, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "regulatory-intelligence";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Regulatory Intelligence",
  description: "Tracks FDA/EMA actions affecting watchlist biotech companies.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "openfda_query",
      description: "Queries the OpenFDA API. endpoint is one of 'drug/drugsfda', 'drug/event', 'drug/label', 'drug/enforcement'. Pass a Lucene-style search string.",
      parameters: Type.Object({
        endpoint: Type.Union([
          Type.Literal("drug/drugsfda"),
          Type.Literal("drug/event"),
          Type.Literal("drug/label"),
          Type.Literal("drug/enforcement"),
        ]),
        search: Type.String({ description: "OpenFDA search syntax, e.g., 'sponsor_name:\"Kymera\"'" }),
        limit: Type.Optional(Type.Number({ default: 50, maximum: 1000 })),
      }),
      async execute(_id, params) {
        const qs = new URLSearchParams({ search: params.search, limit: String(params.limit ?? 50) });
        const data = await fetchJson<unknown>(`https://api.fda.gov/${params.endpoint}.json?${qs}`);
        return { content: [{ type: "text", text: JSON.stringify(data).slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "fda_fetch_page",
      description: "Fetches an FDA web page (warning letters, AdComm calendar, drug approvals page) as text. Use for non-API-backed FDA content.",
      parameters: Type.Object({ url: Type.String({ description: "Must be an fda.gov URL" }) }),
      async execute(_id, params) {
        if (!/^https?:\/\/(?:[\w-]+\.)?fda\.gov\//i.test(params.url)) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "URL must be on fda.gov" }) }], isError: true };
        }
        const text = await fetchText(params.url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "ema_fetch_page",
      description: "Fetches an EMA (ema.europa.eu) web page (CHMP agenda, EPAR) as text.",
      parameters: Type.Object({ url: Type.String() }),
      async execute(_id, params) {
        if (!/^https?:\/\/(?:[\w-]+\.)?ema\.europa\.eu\//i.test(params.url)) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "URL must be on ema.europa.eu" }) }], isError: true };
        }
        const text = await fetchText(params.url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });
  },
});
