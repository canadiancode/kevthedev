// Runs the education safety tests: node scripts/edu-tests/run.mjs
import { results } from './harness.mjs'
import { replayReport } from './output-filter.test.mjs'
import './sanitizer.test.mjs'
import './validate-args.test.mjs'
import './sql-guard.test.mjs'

const replayHits = replayReport()
if (replayHits.length) {
  console.log(`Note: ${replayHits.length} recorded-run text(s) would be hidden by the filter (not a failure):`)
  for (const h of replayHits) console.log(`  ${h}`)
}

for (const f of results.failures) console.log(`FAIL ${f}`)
console.log(`\n${results.pass} passed, ${results.fail} failed`)
process.exit(results.fail ? 1 : 0)
