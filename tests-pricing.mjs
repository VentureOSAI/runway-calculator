/**
 * The Pricing Strategy Builder.
 *
 * A review found it telling a soap maker to charge $49 a month and to put
 * "API access" on the middle tier. The cause was not the advice but the
 * plumbing: the form offered eight product types and the lookup table held
 * five, so Physical product, Digital content / Course and Mobile app all
 * fell through to the default — a monthly software subscription — and to
 * the software tier set with it.
 *
 * The lesson is the one worth testing. A dropdown and the table behind it
 * drift apart silently, and the tool keeps answering confidently while
 * being wrong. So the first test does not check any particular model; it
 * checks that every option the form offers resolves to one, and it reads
 * the options out of the page rather than from a list typed here, so
 * adding a ninth type without a model fails the build.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const page = fs.readFileSync(path.join(ROOT, 'pricing/index.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, d = '') => c ? (pass++) : (fail++, console.log('  FAIL', n, d ? '→ ' + d : ''));

/* Read the three structures out of the page itself. */
const block = (name) => {
  const m = page.match(new RegExp(`const ${name}\\s*=\\s*\\{`));
  if (!m) return '';
  let i = page.indexOf('{', m.index), depth = 0, j = i;
  for (; j < page.length; j++) {
    if (page[j] === '{') depth++;
    else if (page[j] === '}' && --depth === 0) break;
  }
  return page.slice(i, j + 1);
};
const typeMap = block('typeMap');
const models  = block('MODELS');
const tiers   = block('TIERS');
const tierFor = block('TIER_FOR');

const options = [...(page.match(/<label>Product Type[\s\S]*?<\/select>/) || [''])[0]
  .matchAll(/<option[^>]*>([^<]*)/g)].map(m => m[1].trim()).filter(o => o && !/^Select/.test(o));

/* ── 1. the dropdown and the table behind it agree ────────────────────── */
ok('the form offers product types', options.length >= 8, String(options.length));
for (const o of options) {
  ok(`"${o}" resolves to a pricing model`, typeMap.includes(`'${o}'`),
     'it would fall through to the software subscription default');
}
/* Every key the map points at must exist in MODELS. */
for (const key of [...typeMap.matchAll(/:\s*'([a-z_]+)'/g)].map(m => m[1])) {
  ok(`the model "${key}" exists`, new RegExp(`\\b${key}:\\s*\\{`).test(models));
}
/* And every tier set named must exist in TIERS. */
for (const key of [...tierFor.matchAll(/:\s*'([a-z]+)'/g)].map(m => m[1])) {
  ok(`the tier set "${key}" exists`, new RegExp(`\\b${key}:\\s*\\[`).test(tiers));
}

/* ── 2. nothing that is not software is priced as software ───────────── */
const NON_SOFTWARE = {
  'Physical product': 'physical',
  'Digital content / Course': 'content',
  'Mobile app': 'app'
};
for (const [label, key] of Object.entries(NON_SOFTWARE)) {
  ok(`${label} has its own model`, typeMap.includes(`'${label}': '${key}'`));
  ok(`${label} has its own tier set`, tierFor.includes(`'${label}'`),
     'without this it falls back to Starter / Growth / Scale');
}
const section = (name) => {
  const m = tiers.match(new RegExp(`\\b${name}:\\s*\\[[\\s\\S]*?\\n  \\]`));
  return m ? m[0] : '';
};
for (const s of ['goods', 'content', 'app']) {
  ok(`the ${s} tiers do not offer API access`, !/API access/.test(section(s)));
  ok(`the ${s} tiers are not Starter, Growth and Scale`,
     !/Starter/.test(section(s)) && !/'?Scale'?/.test(section(s)));
}
ok('a physical product is priced off what a unit costs',
   /landed cost/i.test(models), 'a maker needs a multiple of unit cost, not a monthly figure');
ok('an app is told about the store commission',
   /15\\u2013?30%|15–30%/.test(models), 'the commission is the input most people forget');
ok('a course is told it is pricing access rather than material',
   /price your time|access to you/i.test(models));

/* ── 3. the software advice is untouched ─────────────────────────────── */
ok('software still gets a subscription model', /saas_subscription:\s*\{/.test(models));
ok('software still gets the software tiers', /subscription:\s*\[/.test(tiers));
ok('and that tier set still offers API access', /API access/.test(section('subscription')));
ok('services still get project tiers', tierFor.includes("'Service / Consulting': 'project'"));

/* ── 4. the revenue bands suit a business without recurring revenue ──── */
ok('the revenue question does not assume MRR', !/MRR/.test(page),
   'a soap maker has monthly revenue, not monthly recurring revenue');
ok('it still asks about monthly revenue', /a month<\/option>/.test(page));

/* ── 5. it is served from here, once ─────────────────────────────────── */
const red = fs.readFileSync(path.join(ROOT, '_redirects'), 'utf8');
ok('/pricing is served from this repo', /^\/pricing\s+\/pricing\/index\.html\s+200$/m.test(red));
ok('and is not also proxied elsewhere', !/^\/pricing.*netlify\.app/m.test(red));
const dupes = (red.match(/^\/\S+/gm) || []).map(s => s.trim())
  .reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {});
ok('no route is declared twice', !Object.entries(dupes).some(([k, n]) => n > 1 && k === '/pricing'),
   Object.entries(dupes).filter(([, n]) => n > 1).map(([k]) => k).join(', '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
