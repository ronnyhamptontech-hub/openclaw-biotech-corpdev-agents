import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { projectRoot } from "./config.js";

export interface LastRun {
  ts: string;                 // ISO
  status: "ok" | "partial" | "fail";
  notes?: string;
}

function ensureDir(p: string): void {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

export class AgentState {
  constructor(public readonly agentId: string) {}

  private dir(): string {
    return join(projectRoot(), "state", this.agentId);
  }

  private path(name: string): string {
    return join(this.dir(), name);
  }

  ensure(): void {
    ensureDir(this.dir());
    ensureDir(join(this.dir(), "cache"));
  }

  readSeen(): Set<string> {
    const p = this.path("seen.jsonl");
    if (!existsSync(p)) return new Set();
    const lines = readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean);
    return new Set(lines.map((l) => {
      try { return JSON.parse(l).key as string; } catch { return ""; }
    }).filter(Boolean));
  }

  appendSeen(key: string, payload: Record<string, unknown> = {}): void {
    this.ensure();
    const line = JSON.stringify({ key, ts_processed: new Date().toISOString(), ...payload }) + "\n";
    appendFileSync(this.path("seen.jsonl"), line);
  }

  readLastRun(): LastRun | null {
    const p = this.path("last_run.json");
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, "utf8")) as LastRun;
  }

  writeLastRun(r: LastRun): void {
    this.ensure();
    writeFileSync(this.path("last_run.json"), JSON.stringify(r, null, 2));
  }

  cacheGet<T = unknown>(key: string): T | null {
    const p = join(this.dir(), "cache", `${key}.json`);
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, "utf8")) as T;
  }

  cachePut(key: string, value: unknown): void {
    this.ensure();
    const p = join(this.dir(), "cache", `${key}.json`);
    ensureDir(dirname(p));
    writeFileSync(p, JSON.stringify(value, null, 2));
  }
}
