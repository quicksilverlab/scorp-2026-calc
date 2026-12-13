#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { runScorpSimulation } from "../src/tax_engine.js";
import { PAUSE, STATE_RULES, unavailableState } from "../src/states_data.js";
import { BLS_DATA } from "../src/bls_data.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url))).version;

const usd = (n) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  });

function main(args) {
  // No comparison arguments are needed. Never echo a supplied financial value.
  const only = args.length === 1 ? args[0] : null;
  if (only === "--version" || only === "-v") { console.log(VERSION); return; }
  if (only === "--help" || only === "-h") {
    console.log(PAUSE + "\nReference commands: --list-states, --list-roles, --version" +
      "\nComparison commands return exit code 2. Use --json to read status." +
      "\nBlank worksheet: https://scorpreport.com/review.txt");
    return;
  }
  if (only === "--list-states") {
    for (const [code, rule] of Object.entries(STATE_RULES)) {
      console.log(`${code.padEnd(4)}  ${rule.option}`);
    }
    return;
  }

  if (only === "--list-roles") {
    const occs = BLS_DATA.socs || {};
    for (const [soc, o] of Object.entries(occs)) {
      const w = Array.isArray(o.w) ? o.w : [];
      console.log(`${soc.padEnd(9)}  ${String(o.title || "").padEnd(42)}  P25=${usd(w[1] || 0)}  P50=${usd(w[2] || 0)}  P75=${usd(w[3] || 0)}`);
    }
    return;
  }

  const states = args.flatMap((arg, i) => arg === "--state" ? [args[i + 1]]
    : arg.startsWith("--state=") ? [arg.slice(8)] : []);
  const state = states.length === 1 ? unavailableState(states[0]) : null;
  const result = runScorpSimulation({ stateCode: state?.code });
  process.exitCode = 2;
  if (args.includes("--json")) {
    console.log(JSON.stringify(result));
    return;
  }
  if (state && state.note !== PAUSE) console.error(state.title + ". " + state.note);
  console.error(PAUSE);
  console.error("Blank worksheet: https://scorpreport.com/review.txt");
}

main(process.argv.slice(2));
