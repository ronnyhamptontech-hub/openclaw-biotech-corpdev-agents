import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { projectRoot } from "./config.js";
import type { Brief, Finding, Severity } from "./types.js";

function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

function ensureDir(p: string): void {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

export function briefPath(agent: string, date = todayUTC()): string {
  return join(projectRoot(), "briefs", date, `${agent}.md`);
}

const SEV_ORDER: Severity[] = ["P0", "P1", "P2", "P3"];

export function renderBrief(b: Brief): string {
  const grouped: Record<Severity, Finding[]> = { P0: [], P1: [], P2: [], P3: [] };
  for (const f of b.findings) grouped[f.severity].push(f);

  const sectionFor = (sev: Severity, label: string): string => {
    const items = grouped[sev];
    if (items.length === 0) return `### ${sev} — ${label}\n_No findings._\n`;
    if (sev === "P3") {
      return `### P3 — Background\n` +
        items.map((f) => `- ${f.ticker ? `**${f.ticker}**: ` : ""}${f.headline} — [${f.source.label}](${f.source.url})`).join("\n") +
        "\n";
    }
    return `### ${sev} — ${label}\n\n` + items.map((f) => [
      `#### ${f.ticker ? `${f.ticker} — ` : ""}${f.headline}`,
      ...(f.company ? [`- **Company:** ${f.company}`] : []),
      `- **Why it matters:** ${f.why_it_matters}`,
      `- **Source:** [${f.source.label}](${f.source.url}) | Retrieved ${f.source.retrieved_at}`,
      `- **Snippet:** "${f.snippet}"`,
    ].join("\n")).join("\n\n") + "\n";
  };

  const labels: Record<Severity, string> = {
    P0: "Same-day attention required",
    P1: "Important",
    P2: "Notable",
    P3: "Background",
  };

  return [
    `# ${b.agent} — ${b.date}`,
    "",
    `**Run:** ${b.run_at}`,
    `**Window:** ${b.window.from ?? "[BACKFILL]"} → ${b.window.to}`,
    `**Coverage:** ${b.coverage_summary}`,
    "",
    `## Findings`,
    "",
    ...SEV_ORDER.map((s) => sectionFor(s, labels[s])),
    `## Open Questions`,
    b.open_questions.length === 0 ? "_None._" : b.open_questions.map((q) => `- ${q}`).join("\n"),
    "",
    `## Source Health`,
    b.source_health.length === 0 ? "_All sources OK._"
      : b.source_health.map((s) => `- **${s.source}** — ${s.status}${s.detail ? `: ${s.detail}` : ""}`).join("\n"),
    "",
  ].join("\n");
}

export function writeBrief(b: Brief): string {
  const p = briefPath(b.agent, b.date);
  ensureDir(join(projectRoot(), "briefs", b.date));
  writeFileSync(p, renderBrief(b));
  return p;
}
