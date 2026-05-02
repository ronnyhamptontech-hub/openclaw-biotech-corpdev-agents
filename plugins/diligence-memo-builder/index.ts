import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { registerStandardTools, projectRoot } from "@biotech/shared";

const AGENT_ID = "diligence-memo-builder";

export default definePluginEntry({
  id: AGENT_ID,
  name: "Diligence Memo Builder",
  description: "Composes structured diligence memos from upstream analytical agent outputs.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "load_brief",
      description: "Reads any agent's brief by date and id (e.g., financial-analysis, pipeline-valuation, competitive-landscape).",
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
      name: "load_memo_diff",
      description: "Loads a prior memo on the same company (if one exists) for diff. Returns null if no prior memo found in any briefs/*/memo/.",
      parameters: Type.Object({ company: Type.String() }),
      async execute(_id, params) {
        const root = join(projectRoot(), "briefs");
        if (!existsSync(root)) return { content: [{ type: "text", text: JSON.stringify(null) }] };
        const dates = readDirSorted(root).reverse();
        for (const d of dates) {
          const p = join(root, d, "memo", `${params.company}.md`);
          if (existsSync(p)) {
            return { content: [{ type: "text", text: JSON.stringify({ date: d, content: readFileSync(p, "utf8") }) }] };
          }
        }
        return { content: [{ type: "text", text: JSON.stringify(null) }] };
      },
    });

    api.registerTool({
      name: "write_memo",
      description: "Writes a diligence memo to briefs/{date}/memo/{company}.md. Pass full markdown content. Also writes a one-page exec summary to {company}-exec-summary.md.",
      parameters: Type.Object({
        date: Type.String(),
        company: Type.String({ description: "company slug, e.g., 'kymera'" }),
        content: Type.String(),
        execSummary: Type.String(),
      }),
      async execute(_id, params) {
        const dir = join(projectRoot(), "briefs", params.date, "memo");
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        const main = join(dir, `${params.company}.md`);
        const exec = join(dir, `${params.company}-exec-summary.md`);
        writeFileSync(main, params.content);
        writeFileSync(exec, params.execSummary);
        return { content: [{ type: "text", text: JSON.stringify({ memo: main, exec_summary: exec }) }] };
      },
    });
  },
});

function readDirSorted(dir: string): string[] {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
}
