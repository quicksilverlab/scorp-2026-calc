#!/usr/bin/env node
import { runScorpSimulation, TAX_2026 } from "../src/tax_engine.js";
import { STATE_RULES, unavailableState } from "../src/states_data.js";
import { BLS_DATA } from "../src/bls_data.js";

const VERSION = "1.0.1";

const usd = (n) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  });

function printHelp() {
  console.log(`scorp-calc v${VERSION} — 100% offline 2026 US S-Corp vs. LLC breakeven CLI
Grounded strictly in IRS Rev. Proc. 2025-32, OBBBA (P.L. 119-21), May 2025 BLS OEWS wages, and 51 US jurisdictions.
Zero network calls. Zero telemetry. For educational / pre-CPA planning only (not tax or legal advice).

USAGE:
  scorp-calc --profit <usd> [options]
  scorp-calc --list-states
  scorp-calc --list-roles

OPTIONS:
  --profit <usd>          Annual net business profit before owner comp (default: 180000)
  --state <code>          2-letter US state code, DC, or NYC (default: TX)
  --filing <status>       single | mfj | hoh | mfs (default: single)
  --soc <code>            BLS SOC code (default: 15-1252 Software Developers; see --list-roles)
  --msa <id>              BLS Metro Area ID or NAT (default: NAT)
  --percentile <p>        p25 | p50 | p75 BLS wage benchmark (default: p50)
  --salary <usd>          Override reasonable W-2 salary manually (optional)
  --compliance <usd>      Annual S-Corp payroll + Form 1120-S cost (default: 1800)
  --sstb                  Flag business as Specified Service Trade or Business (199A SSTB)
  --max-401k              Evaluate Solo 401(k) room impact (2026 max $24,500 emp / $72,000 total)
  --json                  Emit full structured JSON output

EXAMPLES:
  npx github:quicksilverlab/scorp-2026-calc --profit 220000 --state TX --filing single
  npx github:quicksilverlab/scorp-2026-calc --profit 140000 --state NYC --soc 27-1024 --msa 35620
  npx github:quicksilverlab/scorp-2026-calc --profit 380000 --state CA --filing single --max-401k

Interactive web calculator + 1-page CPA PDF: https://scorpreport.com`);
}

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") flags.help = true;
    else if (a === "-v" || a === "--version") flags.version = true;
    else if (["--json", "--sstb", "--max-401k", "--list-states", "--list-roles"].includes(a)) {
      flags[a.slice(2)] = true;
    } else if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const k = a.slice(2);
        const v = argv[i + 1];
        if (v === undefined || v.startsWith("--")) throw new Error(`Missing value for --${k}`);
        flags[k] = v;
        i++;
      }
    }
  }
  return flags;
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.version) { console.log(VERSION); return; }
  if (flags.help) { printHelp(); return; }

  if (flags["list-states"]) {
    for (const [code, rule] of Object.entries(STATE_RULES)) {
      console.log(`${code.padEnd(4)}  ${(rule.option || rule.name || code).padEnd(24)}  ${rule.summary || ""}`);
    }
    return;
  }

  if (flags["list-roles"]) {
    const occs = BLS_DATA.socs || {};
    for (const [soc, o] of Object.entries(occs)) {
      const w = Array.isArray(o.w) ? o.w : [];
      console.log(`${soc.padEnd(9)}  ${String(o.title || "").padEnd(42)}  P25=${usd(w[1] || 0)}  P50=${usd(w[2] || 0)}  P75=${usd(w[3] || 0)}`);
    }
    return;
  }

  const netProfit = Number(flags.profit ?? 180000);
  const stateCode = unavailableState(flags.state)?.code || String(flags.state || "TX").toUpperCase();
  const filingStatus = String(flags.filing || "single").toLowerCase();
  const soc = String(flags.soc || "15-1252");
  const msaId = String(flags.msa || "NAT");
  const percentile = String(flags.percentile || "p50").toLowerCase();
  const complianceCost = Number(flags.compliance ?? 1800);

  if (!Number.isFinite(netProfit) || netProfit <= 0) throw new RangeError("--profit must be a positive USD number.");
  if (!STATE_RULES[stateCode]) throw new RangeError(`Unknown --state "${stateCode}". Run --list-states to inspect all 51 supported jurisdictions.`);

  const input = {
    netProfit,
    filingStatus,
    stateCode,
    msaId,
    hats: [{ soc, pct: 100 }],
    percentile,
    complianceCost,
    isSstb: Boolean(flags.sstb),
    maxSolo401k: Boolean(flags["max-401k"])
  };
  if (flags.salary !== undefined) {
    const s = Number(flags.salary);
    if (!Number.isFinite(s) || s < 0) throw new RangeError("--salary must be a non-negative USD number.");
    input.customSalary = s;
  }

  const sim = runScorpSimulation(input);
  if (sim.status === "unavailable") {
    process.exitCode = 2;
    if (flags.json) console.log(JSON.stringify(sim, null, 2));
    else console.error(STATE_RULES[stateCode].title + ". " + sim.reason);
    return;
  }
  if (flags.json) {
    console.log(JSON.stringify(sim, null, 2));
    return;
  }

  const sp = sim.comparison.soleProp;
  const sc = sim.comparison.sCorp;
  const sign = sim.netAnnualSavings >= 0 ? "+" : "";
  console.log(`
ScorpReport · 2026 OBBBA + BLS S-Corp vs. LLC Audit (Offline)
─────────────────────────────────────────────────────────────
Net Profit:             ${usd(netProfit)} (${filingStatus.toUpperCase()} · ${sim.inputs.stateName})
Reasonable W-2 Salary:  ${usd(sim.salaryUsed)} (${percentile.toUpperCase()} BLS · SOC ${soc} · MSA ${msaId})
S-Corp Distribution:    ${usd(sc.passThroughDistribution)}
2026 SS Wage Base:      ${usd(TAX_2026.ssWageBase)} | QBI Threshold: ${usd(TAX_2026.qbiThreshold[filingStatus] || 201775)}

Comparison                 Sole Prop / LLC        S-Corp (1120-S)
─────────────────────────  ─────────────────────  ─────────────────────
Federal Income Tax:        ${usd(sp.fedIncomeTax).padEnd(21)}  ${usd(sc.fedIncomeTax)}
SE / Payroll Taxes:        ${usd(sp.seOrPayrollTax).padEnd(21)}  ${usd(sc.seOrPayrollTax)}
QBI Deduction (199A):      ${usd(sp.qbiDeduction).padEnd(21)}  ${usd(sc.qbiDeduction)}
State/Local Entity Tax:    ${usd(sp.stateEntityTax).padEnd(21)}  ${usd(sc.stateEntityTax)}
S-Corp Compliance Cost:    ${usd(sp.complianceCost).padEnd(21)}  ${usd(sc.complianceCost)}
Solo 401(k) Max Room:      ${usd(sp.solo401kCapacity).padEnd(21)}  ${usd(sc.solo401kCapacity)}
Total Annual Tax + Cost:   ${usd(sp.totalTaxAndCost).padEnd(21)}  ${usd(sc.totalTaxAndCost)}

NET ANNUAL SAVINGS:        ${sign}${usd(sim.netAnnualSavings)}/yr
VERDICT:                   ${sim.verdict} — ${sim.verdictTitle}
`);

  if (sim.traps && sim.traps.length > 0) {
    console.log("Jurisdiction & Tax Traps Flagged:");
    for (const t of sim.traps) {
      console.log(`- ${t.title}: ${t.detail || ""}`);
    }
    console.log("");
  }
  console.log("Interactive 1-Page CPA PDF & Side-by-Side Pinning: https://scorpreport.com");
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
