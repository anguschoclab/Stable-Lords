import { describe, it, expect } from 'vitest';
import {
  resolvePath,
  isGeneratedPath,
  extractPaths,
  repoFileIndex,
  // @ts-expect-error — .mjs scanner has no types
} from '../../../scripts/skill-path-scan.mjs';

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

/**
 * .claude/ coverage — more-better fold-in.
 *
 * Skill and agent docs legitimately cite `.claude/` paths (agent files,
 * skill files, journal dirs). Without a `.claude` alternative in PATH_RE
 * the refs are invisible to the scan; without `.claude` in the file-index
 * roots the glob refs (`.claude/skills/*\/SKILL.md`) can never resolve;
 * and `.claude/backups/` is gitignored local output — resolvable locally,
 * absent on clean CI — the same miss-class as `scripts/out`.
 */
describe('extractPaths .claude coverage', () => {
  it('emits .claude/ path refs from doc text', () => {
    const text = 'See .claude/agents/bard.md and `.claude/skills/more-better/SKILL.md`.';
    const refs = extractPaths(text);
    expect(refs).toContain('.claude/agents/bard.md');
    expect(refs).toContain('.claude/skills/more-better/SKILL.md');
  });
});

describe('repoFileIndex .claude coverage', () => {
  it('indexes files under .claude/skills/', () => {
    const index = repoFileIndex();
    expect([...index].some((f) => f.startsWith('.claude/skills/'))).toBe(true);
  });
});

describe('resolvePath .claude coverage', () => {
  it('resolves .claude/skills/*/SKILL.md via the file index', () => {
    expect(resolvePath('.claude/skills/*/SKILL.md', repoFileIndex())).toBeTruthy();
  });

  it('resolves .claude/agents/*.md via the file index', () => {
    expect(resolvePath('.claude/agents/*.md', repoFileIndex())).toBeTruthy();
  });

  it('resolves .claude/backups refs by convention even on a clean checkout', () => {
    // .claude/backups/ is gitignored local output — absent on clean CI.
    expect(isGeneratedPath('.claude/backups/narrative/x.md')).toBe(true);
    expect(resolvePath('.claude/backups/narrative/x.md', cleanIndex)).toBeTruthy();
  });

  it('still flags a missing .claude/ path that is not generated', () => {
    expect(resolvePath('.claude/definitely-missing-xyz.ts', cleanIndex)).toBeNull();
  });
});

/**
 * .github/ coverage — same miss-class as .claude/.
 *
 * Skill docs cite `.github/workflows/**` when wiring CI-adjacent checks
 * (actionlint). PATH_RE already admits `.github` refs, but without `.github`
 * in the file-index roots the glob refs could never resolve — every workflow
 * citation was a guaranteed false positive.
 */
describe('extractPaths .github coverage', () => {
  it('emits .github/ path refs from doc text', () => {
    const refs = extractPaths('Run actionlint when .github/workflows/ci.yml changes.');
    expect(refs).toContain('.github/workflows/ci.yml');
  });
});

describe('repoFileIndex .github coverage', () => {
  it('indexes files under .github/workflows/', () => {
    const index = repoFileIndex();
    expect([...index].some((f) => f.startsWith('.github/workflows/'))).toBe(true);
  });
});

describe('resolvePath .github coverage', () => {
  it('resolves .github/workflows/** via the file index', () => {
    expect(resolvePath('.github/workflows/**', repoFileIndex())).toBeTruthy();
    expect(resolvePath('.github/workflows/*.yml', repoFileIndex())).toBeTruthy();
  });

  it('still flags a missing .github/ path', () => {
    expect(resolvePath('.github/definitely-missing-xyz.ts', cleanIndex)).toBeNull();
  });
});
