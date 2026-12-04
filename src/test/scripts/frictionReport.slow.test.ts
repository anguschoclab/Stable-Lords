// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

/**
 * friction-report smoke spec — the more-better skill's audit entry point.
 *
 * The skill documents three report sections over a --days window:
 * commit-type mix (product vs process), rework rate (fix/revert share),
 * and files re-fixed within 7 days. This pins that the script exists,
 * runs against the live repo history, and prints all three sections.
 */
const REPO = path.resolve(__dirname, '../../..');
const SCRIPT = path.join(REPO, 'scripts', 'friction-report.mjs');

function runReport(days = 30): string {
  return execFileSync('node', [SCRIPT, '--days', String(days)], {
    cwd: REPO,
    encoding: 'utf8',
  });
}

function expectedCommitCount(days: number): number {
  const out = execFileSync('git', ['rev-list', '--count', `--since=${days} days ago`, 'HEAD'], {
    cwd: REPO,
    encoding: 'utf8',
  });
  return Number(out.trim());
}

describe('friction-report.mjs', () => {
  it('runs against repo history and prints the three documented sections', () => {
    const out = runReport(30);
    expect(out).toMatch(/commit-type mix/i);
    expect(out).toMatch(/rework rate/i);
    expect(out).toMatch(/re-fixed within 7 days/i);
  });

  it('counts every commit in the window, not only the first record', () => {
    const before = expectedCommitCount(30);
    const out = runReport(30);
    const after = expectedCommitCount(30);
    const reported = Number(out.match(/last 30 days \((\d+) commits\)/)?.[1]);

    expect(Number.isFinite(reported)).toBe(true);
    expect(reported).toBeGreaterThanOrEqual(Math.min(before, after));
    expect(reported).toBeLessThanOrEqual(Math.max(before, after));
  });

  it('honours a custom --days window', () => {
    const out = runReport(7);
    expect(out).toMatch(/last 7 days/i);
  });
});
