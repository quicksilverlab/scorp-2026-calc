# ScorpReport engine and CLI

**Estimates paused · December 13, 2026**

Please review any previous result with a tax professional before relying on it. Version 1.0.1 could omit [California LLC charges](https://www.ftb.ca.gov/file/business/types/limited-liability-company/index.html) and used an outdated [Texas revenue threshold](https://comptroller.texas.gov/taxes/franchise/). On the separate web calculator a loss could appear as profit. A cleared field could leave a previous result visible.

This correction applies to the current source on main. Existing downloads, installed copies, pinned versions and saved reports have not changed. The [blank review worksheet](https://scorpreport.com/review.txt) can help you gather records for a CPA without entering any amounts online.

## Handling an unavailable estimate

All comparison commands exit with code 2. Plain text goes to standard error. With `--json`, standard output contains a single object with `status: "unavailable"`. The JavaScript calls `runScorpSimulation` and `calcStateEntityTaxDelta` also return this status. Check it before doing any arithmetic. Null amounts mean the calculation was withheld. Never convert them to zero.

The jurisdiction list now contains labels and reasons only. The standalone federal and wage helpers remain for compatibility and have not been independently validated for filing or elections. Run `node bin/scorp-calc.mjs --help` for reference commands or `npm test` to check the pause offline.

MIT © 2026 Quicksilver Lab
