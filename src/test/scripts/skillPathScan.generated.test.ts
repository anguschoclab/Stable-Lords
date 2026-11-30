import { describe, it, expect } from 'vitest';
// @ts-expect-error — .mjs scanner has no types
import { resolvePath, isGeneratedPath } from '../../../scripts/skill-path-scan.mjs';

/**
 * Generated-output path resolution — megaplan V33 W1.
 *
 * Skill docs legitimately reference `scripts/out/*` artifacts — paths that
 * only exist after their producer runs and are gitignored, so a clean CI
 * checkout has none of them. `resolvePath` must treat the generated prefix
 * as resolvable-by-convention while still flagging genuinely missing
 * source paths. The empty file index below simulates the clean checkout.
 */
const cleanIndex = new Map<string, string>();

describe('isGeneratedPath', () => {
  it('matches the scripts/out dir and anything beneath it', () => {
    expect(isGeneratedPath('scripts/out')).toBe(true);
    expect(isGeneratedPath('scripts/out/knip-report.json')).toBe(true);
    expect(isGeneratedPath('scripts/out/jscpd/deep/report.json')).toBe(true);
  });

  it('matches the gitignored avatar-pool raw output dir', () => {
    expect(isGeneratedPath('scripts/avatar-pool/out')).toBe(true);
    expect(isGeneratedPath('scripts/avatar-pool/out/raw/p-0001.png')).toBe(true);
  });

  it('does not match siblings or unrelated prefixes', () => {
    expect(isGeneratedPath('scripts/outside.ts')).toBe(false);
    expect(isGeneratedPath('scripts/foo.ts')).toBe(false);
    expect(isGeneratedPath('docs/out/file.md')).toBe(false);
  });
});

describe('resolvePath on a clean checkout (empty file index)', () => {
  it('resolves generated scripts/out literal paths that do not exist yet', () => {
    // knip-report.json / jscpd are absent even on dev machines that have
    // never run those producers — unresolved today, resolvable post-fix.
    expect(resolvePath('scripts/out/knip-report.json', cleanIndex)).toBeTruthy();
    expect(resolvePath('scripts/out/jscpd/report.json', cleanIndex)).toBeTruthy();
  });

  it('resolves scripts/out globs even when the index holds no matches', () => {
    expect(resolvePath('scripts/out/*.json', cleanIndex)).toBeTruthy();
  });

  it('still flags a missing NON-generated source path', () => {
    expect(resolvePath('scripts/definitely-not-real-xyz.ts', cleanIndex)).toBeNull();
    expect(resolvePath('src/engine/never-existed-xyz.ts', cleanIndex)).toBeNull();
  });
});
