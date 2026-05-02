import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { registerStandardTools, projectRoot } from "@biotech/shared";

const AGENT_ID = "daily-brief-orchestrator";

const TIER1_DAILY = [
  "sec-filings-sentinel",
  "clinical-trials-watcher",
  "regulatory-intelligence",
  "scientific-literature-tracker",
];

const TIER2_DAILY = ["bd-licensing-tracker", "capital-markets-agent"];

const WEEKLY = ["patent-ip-monitor", "private-company-discovery"];

export default definePluginEntry({
  id: AGENT_ID,
  name: "Daily Brief Orchestrator",
  description: "Aggregates monitoring agents into a single prioritized brief.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "list_agent_briefs",
      description: "Lists which agents have produced a brief for the given date and which are missing.",
      parameters: Type.Object({
        date: Type.String({ description: "YYYY-MM-DD" }),
        weekday: Type.Optional(Type.Number({ description: "0=Sun..6=Sat. Used to decide whether weekly agents are expected." })),
      }),
      async execute(_id, params) {
        const dir = join(projectRoot(), "briefs", params.date);
        const present = existsSync(dir) ? new Set(readdirSync(dir).map((f) => f.replace(/\.md$/, ""))) : new Set();
        const expected = [...TIER1_DAILY, ...TIER2_DAILY];
        if (params.weekday === 1) expected.push(...WEEKLY); // Monday
        const status = expected.map((a) => ({ agent: a, present: present.has(a) }));
        return { content: [{ type: "text", text: JSON.stringify({ date: params.date, status }, null, 2) }] };
      },
    });

    api.registerTool({
      name: "load_brief",
      description: "Reads a specific agent's brief markdown for a given date.",
      parameters: Type.Object({ date: Type.String(), agentId: Type.String() }),
      async execute(_id, params) {
        const p = join(projectRoot(), "briefs", params.date, `${params.agentId}.md`);
        if (!existsSync(p)) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "brief not found", path: p }) }], isError: true };
        }
        return { content: [{ type: "text", text: readFileSync(p, "utf8").slice(0, 200_000) }] };
      },
    });

    api.registerTool({
      name: "write_morning_brief",
      description: "Writes the synthesized daily brief to briefs/{date}/daily-brief.md. Pass the fully-composed markdown content.",
      parameters: Type.Object({
        date: Type.String(),
        content: Type.String(),
      }),
      async execute(_id, params) {
        const dir = join(projectRoot(), "briefs", params.date);
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        const p = join(dir, "daily-brief.md");
        writeFileSync(p, params.content);
        return { content: [{ type: "text", text: JSON.stringify({ wrote: p }) }] };
      },
    });
  },
});
