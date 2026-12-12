import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { runScorpSimulation, lookupBlsWages, TAX_2026 } from "../src/tax_engine.js";

const ROOT = resolve(import.meta.dirname, "..");

test("NH one-dollar boundary gives no election in the library, plain text or JSON", () => {
  const cli = join(ROOT, "bin/scorp-calc.mjs");
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(execFileSync(process.execPath, [cli, "--version"], { encoding: "utf8" }).trim(), pkg.version);
  for (const netProfit of [109000, 109001]) {
    const sim = runScorpSimulation({ netProfit, stateCode: "NH" });
    assert.equal(sim.status, "unavailable");
    assert.equal(sim.verdict, null);
    assert.deepEqual(sim.comparison, { soleProp: { stateEntityTax: null }, sCorp: { stateEntityTax: null } });
    assert.equal(sim.netAnnualSavings, null);
    const args = [cli, "--state", "nh", "--profit", String(netProfit)];
    const plain = spawnSync(process.execPath, args, { encoding: "utf8" });
    assert.equal(plain.status, 2);
    assert.equal(plain.stdout, "");
    assert.match(plain.stderr, /No estimate for New Hampshire.*gross receipts/);
    assert.doesNotMatch(plain.stderr, /VERDICT|SAVINGS|\$/);
    const json = spawnSync(process.execPath, [...args, "--json"], { encoding: "utf8" });
    assert.equal(json.status, 2);
    assert.deepEqual(JSON.parse(json.stdout), sim);
  }
  const states = execFileSync(process.execPath, [cli, "--list-states"], { encoding: "utf8" });
  assert.match(states, /NH\s+New Hampshire \(unavailable\)/);
  for (const stateCode of [" nh ", "New Hampshire", "new-hampshire"]) {
    const sim = runScorpSimulation({ stateCode, netProfit: 180000 });
    assert.equal(sim.status, "unavailable");
    assert.equal(sim.inputs.stateCode, "NH");
  }
});

test("May 2025 BLS OEWS lookup matches NYC MSA and National medians", () => {
  const nycDev = lookupBlsWages("15-1252", "35620");
  assert.equal(nycDev.usedMsa, true);
  assert.ok(nycDev.p50 > 130000 && nycDev.p50 < 250000);
  const natDev = lookupBlsWages("15-1252", "NAT");
  assert.equal(natDev.p50, 135980);
});

test("TX $180k consultant clearly elects S-Corp ($0 state entity tax)", () => {
  const txSim = runScorpSimulation({
    netProfit: 180000,
    filingStatus: "single",
    stateCode: "TX",
    msaId: "19100",
    hats: [{ soc: "13-1111", pct: 60 }, { soc: "41-4011", pct: 20 }, { soc: "43-6011", pct: 20 }],
    percentile: "p50",
    complianceCost: 1800
  });
  assert.equal(txSim.comparison.sCorp.stateEntityTax, 0);
  assert.ok(txSim.netAnnualSavings > 3000);
  assert.equal(txSim.verdict, "ELECT_SCORP");
});

test("NYC 8.85% GCT turns $110k S-Corp into a net loss (STAY_LLC)", () => {
  const nycSim = runScorpSimulation({
    netProfit: 110000,
    filingStatus: "single",
    stateCode: "NYC",
    msaId: "35620",
    hats: [{ soc: "27-1024", pct: 70 }, { soc: "43-6011", pct: 30 }],
    percentile: "p25",
    complianceCost: 1800
  });
  assert.ok(nycSim.comparison.sCorp.stateEntityTax >= 1800);
  assert.ok(nycSim.netAnnualSavings < 0);
  assert.equal(nycSim.verdict, "STAY_LLC");
  assert.ok(nycSim.traps.some((t) => t.title.includes("NYC 8.85%")));
});

test("California 1.5% / $800 minimum franchise tax applies accurately", () => {
  const caSim = runScorpSimulation({
    netProfit: 160000,
    filingStatus: "single",
    stateCode: "CA",
    msaId: "31080",
    hats: [{ soc: "27-1024", pct: 70 }, { soc: "41-4011", pct: 15 }, { soc: "43-6011", pct: 15 }],
    percentile: "p50",
    complianceCost: 1800
  });
  assert.ok(caSim.comparison.sCorp.stateEntityTax >= 800);
  assert.ok(caSim.traps.some((t) => t.title.includes("California 1.5%")));
});

test("2026 OBBBA permanent 20% QBI W-2 wage unlock above $276,775 Single (non-SSTB)", () => {
  const highNonSstb = runScorpSimulation({
    netProfit: 380000,
    filingStatus: "single",
    stateCode: "TX",
    msaId: "19100",
    hats: [{ soc: "15-1252", pct: 70 }, { soc: "11-1021", pct: 30 }],
    percentile: "p50",
    isSstb: false,
    complianceCost: 2000
  });
  assert.ok(highNonSstb.comparison.sCorp.qbiDeduction > highNonSstb.comparison.soleProp.qbiDeduction + 15000);
});

test("2026 Solo 401(k) ceiling ($72,000) shrinkage check", () => {
  const retSim = runScorpSimulation({
    netProfit: 220000,
    filingStatus: "single",
    stateCode: "FL",
    msaId: "33100",
    hats: [{ soc: "27-1024", pct: 70 }, { soc: "43-6011", pct: 30 }],
    percentile: "p50",
    maxSolo401k: true
  });
  assert.equal(TAX_2026.solo401kTotalMax, 72000);
  assert.ok(retSim.comparison.deltas.solo401kShrinkage > 10000);
});

test("CLI runs end-to-end (human table, --json, --list-states, --list-roles) with zero NaN", () => {
  const humanOut = execFileSync(
    process.execPath,
    [join(ROOT, "bin/scorp-calc.mjs"), "--profit", "220000", "--state", "TX", "--filing", "single"],
    { encoding: "utf8" }
  );
  assert.doesNotMatch(humanOut, /NaN|undefined/);
  assert.match(humanOut, /NET ANNUAL SAVINGS/);
  const jsonOut = execFileSync(
    process.execPath,
    [join(ROOT, "bin/scorp-calc.mjs"), "--profit", "200000", "--state", "IL", "--filing", "single", "--json"],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(jsonOut);
  assert.ok(parsed.comparison.sCorp.stateEntityTax > 0);
  const statesOut = execFileSync(process.execPath, [join(ROOT, "bin/scorp-calc.mjs"), "--list-states"], { encoding: "utf8" });
  assert.match(statesOut, /NYC/);
  assert.match(statesOut, /CA/);
  const rolesOut = execFileSync(process.execPath, [join(ROOT, "bin/scorp-calc.mjs"), "--list-roles"], { encoding: "utf8" });
  assert.match(rolesOut, /15-1252/);
});

test("Privacy guarantee: zero network imports or fetch calls in bin/ or src/", () => {
  const forbidden = /\b(?:fetch\s*\(|XMLHttpRequest|WebSocket)\b|from\s+["'](?:node:)?(?:http|https|net|dgram|tls)["']|require\s*\(\s*["'](?:node:)?(?:http|https|net|dgram|tls)["']/;
  for (const dir of [join(ROOT, "bin"), join(ROOT, "src")]) {
    for (const f of readdirSync(dir)) {
      const code = readFileSync(join(dir, f), "utf8");
      assert.doesNotMatch(code, forbidden, `Unexpected network import/call in ${f}`);
    }
  }
});
