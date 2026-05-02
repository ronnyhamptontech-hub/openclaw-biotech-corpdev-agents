import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { Company, TherapyArea, Target, Kol, Preferences } from "./types.js";

let _projectRoot: string | null = null;

export function setProjectRoot(p: string): void {
  _projectRoot = p;
}

export function projectRoot(): string {
  if (_projectRoot) return _projectRoot;
  const env = process.env.BIOTECH_PROJECT_ROOT;
  if (env && existsSync(env)) return env;
  return process.cwd();
}

function readYaml<T>(relPath: string): T {
  const full = join(projectRoot(), relPath);
  if (!existsSync(full)) {
    throw new Error(`Config file missing: ${relPath}`);
  }
  return parseYaml(readFileSync(full, "utf8")) as T;
}

export function loadCompanies(): Company[] {
  const data = readYaml<{ companies: Company[] }>("config/watchlists/companies.yaml");
  return data.companies ?? [];
}

export function loadTherapyAreas(): TherapyArea[] {
  const data = readYaml<{ priority_areas: TherapyArea[] }>("config/watchlists/therapy_areas.yaml");
  return data.priority_areas ?? [];
}

export function loadTargets(): Target[] {
  const data = readYaml<{ targets: Target[] }>("config/watchlists/targets.yaml");
  return data.targets ?? [];
}

export function loadKols(): Kol[] {
  const data = readYaml<{ kols: Kol[] | null }>("config/watchlists/kols.yaml");
  return data.kols ?? [];
}

export function loadPreferences(): Preferences {
  return readYaml<Preferences>("config/preferences.yaml");
}
