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
import { pathToFileURL } from 'node:url';

const PRODUCT_TYPES = new Set(['feat', 'fix', 'perf', 'refactor']);
const REWORK_RE = /^(fix|revert|hotfix)/i;
const DAY_MS = 86_400_000;
const COMMIT_HEADER_RE = /^\x1e(\d+)\x1f(.*)$/;

/**
 * Parse `git log --format="%x1e%ct%x1f%s" --numstat` output.
 *
 * The record separator must prefix the commit header: when it is emitted at
 * the end of the --format line, git writes the numstat rows AFTER it, so a
 * naive raw.split('\x1e') attributes those rows to the wrong record and drops
 * every commit after the first. Line parsing keeps each numstat row with the
 * header that precedes it.
 */
export function parseGitLog(raw) {
  const commits = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    const header = line.match(COMMIT_HEADER_RE);
    if (header) {
      current = { date: Number(header[1]) * 1000, subject: header[2].trim(), files: [] };
      commits.push(current);
      continue;
    }
    const m = line.match(/^[\d-]+\t[\d-]+\t(.+)$/);
    if (current && m?.[1]) current.files.push(m[1].trim());
  }
  return commits;
}

function parseDays(argv) {
  const i = argv.indexOf('--days');
  const n = i >= 0 ? Number(argv[i + 1]) : 60;
  if (!Number.isFinite(n) || n <= 0) {
    console.error(`invalid --days value: ${argv[i + 1]}`);
    process.exit(2);
  }
  return n;
}

function printReport(commits, days) {
  const typeOf = (subject) =>
    /^([a-z]+)(\([^)]*\))?!?:/i.exec(subject)?.[1]?.toLowerCase() ?? 'other';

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
}

function main() {
  const days = parseDays(process.argv);
  const raw = execSync(
    `git log --since="${days} days ago" --format="%x1e%ct%x1f%s" --numstat`,
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }
  );
  printReport(parseGitLog(raw), days);
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isMain) main();
