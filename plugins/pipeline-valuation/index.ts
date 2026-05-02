import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { Type } from "@sinclair/typebox";
import { registerStandardTools } from "@biotech/shared";

const AGENT_ID = "pipeline-valuation";

interface ProgramAssumptions {
  asset: string;
  indication: string;
  pos: number;                    // P(approval | now), 0..1
  peakSalesUsdM: number;
  launchYear: number;
  loeYear: number;
  rampPctOfPeak?: number[];       // year 1..N; defaults to S-curve
  cogsFactor?: number;            // gross margin = 1 - COGS factor (default 0.85 for SM)
  sgaUsdM?: number;               // annual SG&A from launch
  rdRemainingUsdM?: number;       // pre-launch R&D investment (this year forward)
  discountRate?: number;          // default 0.12
  taxRate?: number;               // default 0.21
}

interface ProgramRnpv {
  asset: string;
  indication: string;
  unrisked_npv_usdM: number;
  rnpv_usdM: number;
  cashflow: { year: number; revenue: number; aftertax: number }[];
  pos: number;
  discount_rate: number;
}

const DEFAULT_RAMP = [0.05, 0.15, 0.35, 0.60, 0.85, 1.0];

function rnpv(p: ProgramAssumptions): ProgramRnpv {
  const ramp = p.rampPctOfPeak ?? DEFAULT_RAMP;
  const cogs = p.cogsFactor ?? 0.15;
  const r = p.discountRate ?? 0.12;
  const tax = p.taxRate ?? 0.21;
  const sga = p.sgaUsdM ?? 50;
  const startYear = new Date().getUTCFullYear();
  const horizon = p.loeYear + 10;

  let unrisked = 0;
  const cashflow: { year: number; revenue: number; aftertax: number }[] = [];
  for (let y = startYear; y <= horizon; y++) {
    let revenue = 0;
    if (y >= p.launchYear) {
      const yearsSinceLaunch = y - p.launchYear;
      const rampPct = ramp[Math.min(yearsSinceLaunch, ramp.length - 1)];
      let erosion = 1.0;
      if (y > p.loeYear) {
        const ye = y - p.loeYear;
        erosion = ye === 1 ? 0.5 : ye === 2 ? 0.25 : ye === 3 ? 0.15 : 0.10;
      }
      revenue = p.peakSalesUsdM * rampPct * erosion;
    }
    const grossMargin = revenue * (1 - cogs);
    const opex = sga + (y < p.launchYear ? (p.rdRemainingUsdM ?? 0) / Math.max(1, p.launchYear - startYear) : 0);
    const pretax = grossMargin - opex;
    const aftertax = pretax * (1 - tax);
    const discount = Math.pow(1 + r, y - startYear);
    unrisked += aftertax / discount;
    cashflow.push({ year: y, revenue, aftertax });
  }
  return {
    asset: p.asset,
    indication: p.indication,
    unrisked_npv_usdM: round(unrisked),
    rnpv_usdM: round(unrisked * p.pos),
    cashflow: cashflow.map((c) => ({ year: c.year, revenue: round(c.revenue), aftertax: round(c.aftertax) })),
    pos: p.pos,
    discount_rate: r,
  };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

export default definePluginEntry({
  id: AGENT_ID,
  name: "Pipeline Valuation",
  description: "Computes rNPV and SOTP for biotech pipelines.",
  register(api) {
    registerStandardTools(api, AGENT_ID);

    api.registerTool({
      name: "compute_program_rnpv",
      description: "Computes rNPV for a single program given an assumption set. Returns the year-by-year cash flow table, unrisked NPV, and rNPV.",
      parameters: Type.Object({
        asset: Type.String(),
        indication: Type.String(),
        pos: Type.Number({ description: "P(approval | now), 0..1" }),
        peakSalesUsdM: Type.Number(),
        launchYear: Type.Number(),
        loeYear: Type.Number(),
        rampPctOfPeak: Type.Optional(Type.Array(Type.Number())),
        cogsFactor: Type.Optional(Type.Number()),
        sgaUsdM: Type.Optional(Type.Number()),
        rdRemainingUsdM: Type.Optional(Type.Number()),
        discountRate: Type.Optional(Type.Number()),
        taxRate: Type.Optional(Type.Number()),
      }),
      async execute(_id, params) {
        const result = rnpv(params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      },
    });

    api.registerTool({
      name: "compute_sotp",
      description: "Sums per-program rNPV plus net cash to produce SOTP equity value. Each program is the same shape as compute_program_rnpv input.",
      parameters: Type.Object({
        programs: Type.Array(Type.Object({
          asset: Type.String(),
          indication: Type.String(),
          pos: Type.Number(),
          peakSalesUsdM: Type.Number(),
          launchYear: Type.Number(),
          loeYear: Type.Number(),
        })),
        cashUsdM: Type.Number(),
        debtUsdM: Type.Optional(Type.Number({ default: 0 })),
        sharesOutstandingM: Type.Optional(Type.Number()),
      }),
      async execute(_id, params) {
        const programResults = params.programs.map((p) => rnpv(p as ProgramAssumptions));
        const programRnpvSum = programResults.reduce((a, b) => a + b.rnpv_usdM, 0);
        const equity = programRnpvSum + params.cashUsdM - (params.debtUsdM ?? 0);
        const perShare = params.sharesOutstandingM ? equity / params.sharesOutstandingM : null;
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              programs: programResults,
              program_rnpv_sum_usdM: round(programRnpvSum),
              cash_usdM: params.cashUsdM,
              debt_usdM: params.debtUsdM ?? 0,
              equity_value_usdM: round(equity),
              per_share_usd: perShare === null ? null : round(perShare),
            }, null, 2),
          }],
        };
      },
    });
  },
});
