export interface Company {
  ticker: string;
  name: string;
  cik?: string;
  aliases?: string[];
  therapy_areas?: string[];
  priority?: 1 | 2 | 3;
  foreign_listings?: { exchange: string; symbol: string }[];
}

export interface TherapyArea {
  id: string;
  name: string;
  mesh_terms: string[];
  priority: 1 | 2 | 3;
}

export interface Target {
  id: string;
  name: string;
  aliases: string[];
  modality_focus?: string[];
  priority: 1 | 2 | 3;
}

export interface Kol {
  name: string;
  orcid?: string;
  affiliation?: string;
  topics?: string[];
  notes?: string;
}

export interface Preferences {
  user: { name: string; email: string };
  api_keys: { pubmed_email?: string };
  throttling: {
    edgar_requests_per_sec: number;
    pubmed_requests_per_sec: number;
    default_backoff_sec: number;
  };
  alerts: {
    filing_types_to_flag_immediately: string[];
    insider_buy_min_value_usd: number;
    cash_runway_threshold_months: number;
    trial_status_changes_to_flag: string[];
  };
  mode: { conference_mode: boolean; conference_name: string | null };
  output: { max_findings_per_brief: number; brief_root: string; state_root: string };
}

export type Severity = "P0" | "P1" | "P2" | "P3";

export interface Finding {
  severity: Severity;
  ticker?: string;
  company?: string;
  headline: string;
  why_it_matters: string;
  source: { url: string; label: string; retrieved_at: string };
  snippet: string;
  extra?: Record<string, unknown>;
}

export interface Brief {
  agent: string;
  date: string;        // YYYY-MM-DD
  run_at: string;      // ISO
  window: { from: string | null; to: string };
  coverage_summary: string;
  findings: Finding[];
  open_questions: string[];
  source_health: { source: string; status: "ok" | "partial" | "fail"; detail?: string }[];
}
