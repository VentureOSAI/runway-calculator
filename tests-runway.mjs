/**
 * The runway arithmetic, tested against the real page.
 *
 * A review found that £6,000 at £1,000 a month with no income reported
 * five months. Six months were fully funded. The loop treated the month
 * that empties the balance as unfunded.
 *
 * This extracts the live loop out of index.html rather than restating it,
 * so the test cannot drift away from the code it is guarding.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* Lift the arithmetic out of calculate(): from the net-burn line down to
   the end of the branch that produces `months`. */
const from = src.indexOf('const netBurn = burn - revenue;');
const to = src.indexOf('let colour, verdictText', from);
if (from < 0 || to < 0) {
  console.error('FAIL: could not find the runway loop in index.html — did it move?');
  process.exit(1);
}
const body = src.slice(from, to);

const runway = new Function('cash', 'burn', 'revenue', 'growth',
  `${body}\nreturn { months, breakEvenMonth };`);

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; }
  else { fail++; console.log(`  FAIL ${name}${detail ? ' → ' + detail : ''}`); }
};
const months = (c, b, r = 0, g = 0) => runway(c, b, r, g).months;

/* ── the reported case ── */
ok('6,000 at 1,000 a month is six months', months(6000, 1000) === 6,
   'got ' + months(6000, 1000));

/* ── exact division, which is where the off-by-one lived ── */
for (const n of [1, 2, 3, 6, 12, 18, 24]) {
  ok(`${n} x 1,000 of cash at 1,000 a month is ${n} months`,
     months(n * 1000, 1000) === n, 'got ' + months(n * 1000, 1000));
}

/* ── a partial final month counts only the months fully covered ── */
ok('6,500 at 1,000 a month is six full months', months(6500, 1000) === 6,
   'got ' + months(6500, 1000));
ok('6,999 at 1,000 a month is six full months', months(6999, 1000) === 6,
   'got ' + months(6999, 1000));
ok('7,000 at 1,000 a month is seven months', months(7000, 1000) === 7,
   'got ' + months(7000, 1000));

/* ── less than one month of cash ── */
ok('500 at 1,000 a month is no full month', months(500, 1000) === 0,
   'got ' + months(500, 1000));
ok('no cash is no runway', months(0, 1000) === 0, 'got ' + months(0, 1000));

/* ── revenue offsets burn ── */
ok('revenue reduces the net burn', months(6000, 1000, 500) === 12,
   'got ' + months(6000, 1000, 500));
ok('revenue matching burn is capped as indefinite', months(6000, 1000, 1000) === 120,
   'got ' + months(6000, 1000, 1000));
ok('revenue above burn is capped as indefinite', months(6000, 1000, 2000) === 120,
   'got ' + months(6000, 1000, 2000));

/* ── growth shortens nothing and can only extend runway ── */
ok('growth never shortens runway',
   months(6000, 1000, 200, 10) >= months(6000, 1000, 200, 0),
   `${months(6000, 1000, 200, 10)} vs ${months(6000, 1000, 200, 0)}`);

/* ── the cap holds ── */
ok('runway is capped at 120 months', months(10_000_000, 1000) === 120,
   'got ' + months(10_000_000, 1000));

/* ── monotonic in cash: more money is never less runway ── */
let mono = true, prev = -1;
for (let c = 0; c <= 24000; c += 250) {
  const m = months(c, 1000);
  if (m < prev) { mono = false; break; }
  prev = m;
}
ok('more cash is never less runway', mono);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
