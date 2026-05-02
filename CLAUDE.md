# Shared Conventions — Biotech Corp Dev Agent Kit

Every agent in this kit reads this file before doing work. It defines the contracts every agent honors.

## Watchlists (the first-class objects)

All agents read from `config/watchlists/`. Edit once; every agent picks it up:

| File | Purpose |
|---|---|
| `config/watchlists/companies.yaml` | Companies, tickers, CIKs, aliases, priority tier |
| `config/watchlists/therapy_areas.yaml` | Disease areas, MeSH mappings, priority |
| `config/watchlists/targets.yaml` | Molecular targets, MoAs, alias names |
| `config/watchlists/kols.yaml` | Named KOLs the user is tracking |

`config/preferences.yaml` holds thresholds (alert levels, runway floor, throttling).

## State (per-agent differential memory)

Each agent owns `state/{agent-name}/` and writes:
- `seen.jsonl` — what's already been processed (idempotency key per agent)
- `last_run.json` — `{ "ts": "ISO", "status": "ok|partial|fail" }`
- `cache/` — agent-specific caches (raw API responses, hashes)

Never write to another agent's state directory.

## Briefs (output)

Every run writes to `briefs/YYYY-MM-DD/{agent-name}.md`. Daily orchestrator reads the same directory.

## Provenance standard (non-negotiable)

Every claim ships with:
- **Primary source URL** (filing accession, NCT, PMID, DOI, official page)
- **Retrieval timestamp** (ISO 8601)
- **≤25-word verbatim snippet**

If the chain breaks, the claim does not ship — it goes to **Open Questions**.

## Severity tagging

| Tag | Meaning | Examples |
|---|---|---|
| P0 | Same-day attention required | Approval, CRL, pivotal endpoint missed, M&A 8-K |
| P1 | Important; act this week | New BTD, pivotal trial start, material agreement |
| P2 | Notable; weekly review | Routine 10-Q with new risk language, S-3 shelf |
| P3 | Background; one-line list | Routine Form 4 under threshold, admin filings |

## Output skeleton (every agent's brief)

```markdown
# {Agent Name} — {YYYY-MM-DD}

**Run:** {ISO}
**Window:** {prev_run} → {now}
**Coverage:** {N watchlist entries scanned}

## Findings
### P0
### P1
### P2
### P3 (one-liners)

## Open Questions
{things requiring user input}

## Source Health
{which sources succeeded, which failed, with details}
```

## Differential alerts

After the first `[BACKFILL]` run, every agent diffs against `state/{agent}/seen.jsonl` and reports only what changed. A run with no changes writes the brief with empty Findings — that absence is itself useful.

## Conference mode

When `preferences.mode.conference_mode: true`, agents tag conference-relevant items with `[CONF:{name}]` and the literature tracker shifts to higher polling frequency.

## No silent inference

If a number is computed (runway, rNPV, dilution), the formula and inputs are shown inline. If a fact is extrapolated rather than sourced, it is labeled `[ASSUMPTION]` or `[INFERRED]`.

## Refusal

If an agent cannot complete a job (rate limit, source down, ambiguous identity), it says so in **Source Health** and **Open Questions**. It does not invent.

## Openclaw integration notes

Agents are packaged as Openclaw plugins under `plugins/{agent-name}/`. Each plugin:
- Registers domain tools via `api.registerTool(...)` (see Openclaw SDK)
- Reads watchlists/preferences via the shared config loader (`packages/shared-lib`)
- Persists state via the shared state store
- Is invoked by the `daily-brief-orchestrator` plugin via the Openclaw orchestration primitives

The `daily-brief-orchestrator` and `diligence-memo-builder` agents are orchestrator plugins; the rest are leaf plugins.
