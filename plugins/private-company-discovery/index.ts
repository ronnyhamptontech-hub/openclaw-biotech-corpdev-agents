import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { fetchText, registerStandardTools } from "@biotech/shared";

const AGENT_ID = "private-company-discovery";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Private Company & Pipeline Discovery",
  description: "Surfaces emerging private biotechs from public grant and tech-transfer signals.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "nih_reporter_search",
      description: "POSTs to the NIH RePORTER project search API. Use to find SBIR/STTR projects (activity_codes R41/R42/R43/R44) by text and fiscal year.",
      parameters: Type.Object({
        text: Type.Optional(Type.String({ description: "advanced_text_search.search_text" })),
        activityCodes: Type.Optional(Type.Array(Type.String(), { default: ["R41", "R42", "R43", "R44"] })),
        fiscalYears: Type.Optional(Type.Array(Type.Number())),
        limit: Type.Optional(Type.Number({ default: 100, maximum: 500 })),
        offset: Type.Optional(Type.Number({ default: 0 })),
      }),
      async execute(_id, params) {
        const body = {
          criteria: {
            activity_codes: params.activityCodes ?? ["R41", "R42", "R43", "R44"],
            fiscal_years: params.fiscalYears ?? [],
            advanced_text_search: params.text
              ? { operator: "and", search_field: "all", search_text: params.text }
              : undefined,
          },
          limit: params.limit ?? 100,
          offset: params.offset ?? 0,
        };
        const res = await fetch("https://api.reporter.nih.gov/v2/projects/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const text = await res.text();
        if (!res.ok) {
          return { content: [{ type: "text", text: JSON.stringify({ status: res.status, body: text.slice(0, 5_000) }) }], isError: true };
        }
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "fetch_tto_page",
      description: "Fetches a university tech transfer office announcements page as text. Provide a full URL.",
      parameters: Type.Object({ url: Type.String() }),
      async execute(_id, params) {
        const text = await fetchText(params.url);
        return { content: [{ type: "text", text: text.slice(0, 200_000) }] };
      },
    });
  },
});
