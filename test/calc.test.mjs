import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runScorpSimulation, lookupBlsWages, calcStateEntityTaxDelta } from "../src/tax_engine.js";
import { STATE_RULES } from "../src/states_data.js";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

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

test("every jurisdiction and saved slug withholds results, including the state-only API", () => {
  assert.equal(Object.keys(STATE_RULES).length, 52);
  for (const [code, info] of Object.entries(STATE_RULES)) {
    assert.equal(info.available, false);
    assert.equal(info.rate, undefined);
    for (const state of [code, info.slug, code.toLowerCase(), " " + info.slug + " "]) {
      const result = runScorpSimulation({ stateCode: state, netProfit: 225398 });
      assert.equal(result.status, "unavailable");
      assert.equal(result.inputs.stateCode, code);
      assert.equal(result.netAnnualSavings, null);
      assert.equal(result.verdict, null);
      assert.deepEqual(result.comparison, { soleProp: { stateEntityTax: null }, sCorp: { stateEntityTax: null } });
      const delta = calcStateEntityTaxDelta(state, 80000, 150000, 70000);
      assert.equal(delta.status, "unavailable");
      assert.deepEqual([delta.netExtraEntityTax, delta.scorpEntityTax, delta.solePropEntityTax], [null, null, null]);
    }
  }
});

test("no defaults, raw values, stale results or misleading zeroes", () => {
  for (const input of [null, {}, { stateCode: "TX", state: "CA" }, { state: "constructor" },
    { stateCode: "?" }, { netProfit: -225398 }, { netProfit: "" }, { netProfit: "(225398)" }]) {
    const result = runScorpSimulation(input);
    assert.equal(result.status, "unavailable");
    assert.equal(result.inputs.stateCode, null);
    assert.equal(result.verdict, null);
    assert.equal(result.netAnnualSavings, null);
    assert.doesNotMatch(JSON.stringify(result), /225398|ELECT_SCORP|STAY_LLC/);
  }
  assert.match(runScorpSimulation({ state: "CA" }).reason, /LLC charges/);
  assert.match(runScorpSimulation({ state: "TX" }).reason, /outdated/);
});

test("comparison invocations exit 2 with no estimate in text or JSON", () => {
  const cli = join(ROOT, "bin/scorp-calc.mjs");
  const run = args => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  for (const args of [[], ["--profit", "-225398"], ["--state=TX", "--profit", "225398"],
    ["--state", "nyc"], ["--state", "CA", "--profit", ""], ["--state", "FL", "--help"]]) {
    const plain = run(args);
    assert.equal(plain.status, 2);
    assert.equal(plain.stdout, "");
    assert.match(plain.stderr, /estimates are paused/);
    assert.doesNotMatch(plain.stderr, /225398|VERDICT|SAVINGS|\$/);
    const json = run([...args, "--json"]);
    assert.equal(json.status, 2);
    assert.equal(json.stderr, "");
    assert.equal(JSON.parse(json.stdout).status, "unavailable");
    assert.doesNotMatch(json.stdout, /225398/);
  }
  assert.match(run(["--help"]).stdout, /estimates are paused/);
  assert.equal(run(["--list-roles"]).status, 0);
  assert.equal(run(["--list-states"]).stdout.match(/unavailable/g).length, 52);
});
