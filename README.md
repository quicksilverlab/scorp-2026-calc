# ScorpReport 2026 Engine & CLI (`@quicksilverlab/scorp-2026-calc`)

> **No estimate for New Hampshire.** A New Hampshire business tax comparison needs gross receipts and other business details that this calculator does not collect. The CLI exits with code `2` for `--state NH`. With `--json`, check `status === "unavailable"` before using any estimate. The verdict, annual savings and entity taxes are `null`.

**100% offline, zero-dependency 2026 US S-Corp vs. LLC breakeven engine and CLI grounded strictly in primary federal and state tax rules — zero "60/40" rules of thumb, zero network calls, zero client financial data uploaded.**

- **Primary 2026 Federal Rules:** IRS Rev. Proc. 2025-32 2026 brackets & standard deductions (`$16,100` Single / `$32,200` MFJ), `$184,500` Social Security wage base, OBBBA (`P.L. 119-21`) permanent 20% Section 199A QBI deduction (`$201,775` / `$403,500` thresholds + W-2 wage unlock), and 2026 Solo 401(k) limits (`$24,500` employee / `$72,000` total).
- **May 2025 BLS OEWS Wage Benchmarks:** Built-in occupation SOC codes & US metro MSA P25 / P50 / P75 percentiles so CPAs and founders can inspect reasonable-compensation assumptions transparently.
- **51 US Jurisdictions (49 States + DC + NYC):** Models real S-Corp entity-level tax traps that generic calculators ignore — including **NYC 8.85% General Corporation Tax (GCT)**, **California 1.5% / `$800` minimum franchise tax**, **Illinois 1.5% Personal Property Replacement Tax**, **DC 8.25% franchise tax**, and **Tennessee F&E**.
- **Auditable & Zero-Network:** Pure ESM JavaScript (`Node >= 18`), zero runtime dependencies, zero telemetry (enforced by automated tests).

> Prefer an interactive web UI with 1-click **1-Page CPA Summary PDF** and side-by-side **Scenario Pinning**? Use **[scorpreport.com](https://scorpreport.com)**.

---

## Quick Start

Run directly with Node `>=18` (no install or clone needed):

```bash
# Texas $220k solo consultant (Single)
npx github:quicksilverlab/scorp-2026-calc --profit 220000 --state TX --filing single

# NYC $110k designer (shows why NYC 8.85% GCT often makes STAY_LLC smarter)
npx github:quicksilverlab/scorp-2026-calc --profit 110000 --state NYC --soc 27-1024 --msa 35620 --percentile p25

# California $380k non-SSTB with 2026 OBBBA QBI W-2 wage unlock + Solo 401(k) impact
npx github:quicksilverlab/scorp-2026-calc --profit 380000 --state CA --filing single --max-401k

# List US jurisdictions or built-in May 2025 BLS SOC roles
npx github:quicksilverlab/scorp-2026-calc --list-states
npx github:quicksilverlab/scorp-2026-calc --list-roles
```

---

## Programmatic API

```js
import { runScorpSimulation, lookupBlsWages, TAX_2026 } from "@quicksilverlab/scorp-2026-calc";

const sim = runScorpSimulation({
  netProfit: 220000,
  filingStatus: "single",
  stateCode: "CA",
  msaId: "31080",
  hats: [{ soc: "15-1252", pct: 70 }, { soc: "43-6011", pct: 30 }],
  percentile: "p50",
  complianceCost: 1800
});

if (sim.status === "unavailable") {
  console.error(sim.reason);
} else {
  console.log(sim.verdict, sim.netAnnualSavings, sim.traps);
}
```

## Verification

```bash
npm test
```

## Disclaimer & License

Educational / pre-CPA modeling software grounded in published 2026 federal/state rules and May 2025 BLS OEWS data. Not tax, accounting, or legal advice — review Form 2553 elections and reasonable-compensation files with a licensed CPA.

MIT © 2026 Quicksilver Lab · [scorpreport.com](https://scorpreport.com) · Contact: `hello@scorpreport.com`
