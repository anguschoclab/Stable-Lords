#!/usr/bin/env node
/**
 * friction-report.mjs — repo friction signals for the more-better skill.
 *
 * Prints, over a --days N window (default 60):
 *   1. commit-type mix — product (feat/fix/perf/refactor) vs process
 *      (chore/docs/test/ci/style/build/revert + non-conventional subjects)
 *   2. rework rate — fix/revert share of commits
 *   3. files re-fixed within 7 days of a previous fix touch
 *
 * Zero dependencies. Run: `node scripts/friction-report.mjs [--days 30]`.
 */
import { execSync } from 'node:child_process';

const days = (() => {
  const i = process.argv.indexOf('--days');
  const n = i >= 0 ? Number(process.argv[i + 1]) : 60;
  if (!Number.isFinite(n) || n <= 0) {
    console.error(`invalid --days value: ${process.argv[i + 1]}`);
    process.exit(2);
  }
  return n;
})();

const PRODUCT_TYPES = new Set(['feat', 'fix', 'perf', 'refactor']);
const REWORK_RE = /^(fix|revert|hotfix)/i;
const DAY_MS = 86_400_000;

const raw = execSync(
  `git log --since="${days} days ago" --format="%ct%x1f%s%x1e" --numstat`,
  { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }
);

// Each record: "timestamp\x1fsubject\n<numstat lines>"
const commits = [];
for (const record of raw.split('\x1e')) {
  const nl = record.indexOf('\n');
  const header = nl === -1 ? record : record.slice(0, nl);
  const [ts, subject] = header.trim().split('\x1f');
  if (!subject) continue;
  const files = [];
  for (const line of record.slice(nl + 1).split('\n')) {
    const m = line.match(/^[\d-]+\t[\d-]+\t(.+)$/);
    if (m?.[1]) files.push(m[1].trim());
  }
  commits.push({ date: Number(ts) * 1000, subject: subject.trim(), files });
}

const typeOf = (subject) => /^([a-z]+)(\([^)]*\))?!?:/i.exec(subject)?.[1]?.toLowerCase() ?? 'other';

const types = new Map();
const fixTouches = new Map(); // file -> sorted ms dates of fix/revert touches
let rework = 0;

for (const c of commits) {
  const t = typeOf(c.subject);
  types.set(t, (types.get(t) ?? 0) + 1);
  if (REWORK_RE.test(c.subject) || REWORK_RE.test(t)) {
    rework++;
    for (const f of c.files) {
      const list = fixTouches.get(f) ?? [];
      list.push(c.date);
      fixTouches.set(f, list);
    }
  }
}

const total = commits.length;
const pct = (n) => (total ? ((n / total) * 100).toFixed(1) : '0.0');
const productCount = [...types.entries()]
  .filter(([t]) => PRODUCT_TYPES.has(t))
  .reduce((n, [, c]) => n + c, 0);

console.log(`friction report — last ${days} days (${total} commits)\n`);
console.log('commit-type mix');
for (const [t, c] of [...types.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${t.padEnd(10)} ${String(c).padStart(4)} (${pct(c)}%)`);
}
console.log(
  `  product (feat+fix+perf+refactor): ${pct(productCount)}% · process: ${pct(total - productCount)}%\n`
);

console.log('rework rate');
console.log(`  fix/revert commits: ${rework} of ${total} (${pct(rework)}%)\n`);

console.log('files re-fixed within 7 days');
const refixed = [...fixTouches.entries()]
  .map(([file, dates]) => {
    dates.sort((a, b) => a - b);
    let pairs = 0;
    for (let i = 1; i < dates.length; i++) if (dates[i] - dates[i - 1] <= 7 * DAY_MS) pairs++;
    return { file, touches: dates.length, pairs };
  })
  .filter((r) => r.pairs > 0)
  .sort((a, b) => b.touches - a.touches || a.file.localeCompare(b.file));

if (refixed.length === 0) {
  console.log('  none');
} else {
  for (const r of refixed.slice(0, 15)) {
    console.log(`  ${r.file} — ${r.touches} fix touches (${r.pairs} within 7d)`);
  }
  if (refixed.length > 15) console.log(`  …and ${refixed.length - 15} more`);
}
