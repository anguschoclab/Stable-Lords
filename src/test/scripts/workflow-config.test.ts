import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const repoRoot = resolve(__dirname, '../../..');

function readFile(relPath: string): string {
  return readFileSync(resolve(repoRoot, relPath), 'utf-8');
}

describe('workflow-config', () => {
  it('daily-balance-report.md is NOT gitignored', () => {
    const gitignore = readFile('.gitignore');
    const lines = gitignore.split('\n');
    const matches = lines.filter(
      (l) => l.trim() === 'daily-balance-report.md' && !l.trim().startsWith('#')
    );
    expect(matches).toHaveLength(0);
  });

  it('tsconfig.json has @/* path alias', () => {
    const tsconfig = JSON.parse(readFile('tsconfig.json'));
    expect(tsconfig.compilerOptions).toBeDefined();
    expect(tsconfig.compilerOptions.paths).toBeDefined();
    expect(tsconfig.compilerOptions.paths['@/*']).toBeDefined();
  });

  it('daily_sim.yml references scripts/daily_oracle.ts, not benchmark.ts', () => {
    const yml = readFile('.github/workflows/daily_sim.yml');
    expect(yml).not.toContain('benchmark.ts');
    expect(yml).toContain('scripts/daily_oracle.ts');
  });

  it('daily workflow YAMLs resolve Bun from package.json', () => {
    const files = ['.github/workflows/daily_sim.yml', '.github/workflows/daily_bard.yml'];
    for (const f of files) {
      const yml = readFile(f);
      expect(yml).not.toMatch(/^\s*bun-version:\s/m);
      expect(yml).toContain('bun-version-file: package.json');
    }
  });

  it('both workflow YAMLs have permissions: contents: write', () => {
    const files = ['.github/workflows/daily_sim.yml', '.github/workflows/daily_bard.yml'];
    for (const f of files) {
      const yml = readFile(f);
      expect(yml, `${f} should have contents: write`).toContain('contents: write');
    }
  });

  it('daily_oracle.ts awaits runSimulation', () => {
    const src = readFile('scripts/daily_oracle.ts');
    expect(src).toContain('await runSimulation');
  });

  it('daily_balance_report.yml has been removed', () => {
    expect(() => readFile('.github/workflows/daily_balance_report.yml')).toThrow();
  });

  it('daily_sim.yml does NOT contain git push origin HEAD:main', () => {
    const yml = readFile('.github/workflows/daily_sim.yml');
    expect(yml).not.toContain('git push origin HEAD:main');
  });

  // megaplan V33 W3: protected main rejects direct pushes (GH006) — report
  // commits must land via a dated bot branch + PR with auto-merge instead.
  const dailies = ['.github/workflows/daily_sim.yml', '.github/workflows/daily_bard.yml'];

  it.each(dailies)('%s pushes a dated bot branch, never the checkout ref', (f) => {
    const yml = readFile(f);
    expect(yml).toContain('git push -u origin HEAD');
    expect(yml).not.toMatch(/git push\s*$/m);
    expect(yml).not.toContain('git push origin HEAD:main');
  });

  it.each(dailies)('%s opens a PR and enables auto-merge', (f) => {
    const yml = readFile(f);
    expect(yml).toContain('gh pr create');
    expect(yml).toMatch(/gh pr merge --auto/);
  });

  it.each(dailies)('%s declares pull-requests: write', (f) => {
    expect(readFile(f)).toContain('pull-requests: write');
  });

  // megaplan V33 W2: MOCK output must never be committed — the commit step
  // is skipped entirely when the run is a dry run.
  it('daily_bard.yml skips the commit step under DRY_RUN', () => {
    const yml = readFile('.github/workflows/daily_bard.yml');
    expect(yml).toMatch(/if:[^\n]*DRY_RUN/);
  });

  it('daily_bard.yml falls back to DRY_RUN when GEMINI_API_KEY is absent', () => {
    const yml = readFile('.github/workflows/daily_bard.yml');
    expect(yml).toContain('DRY_RUN:');
    expect(yml).toContain('!secrets.GEMINI_API_KEY');
  });

  it('daily_bard.yml passes GEMINI_API_KEY through when available', () => {
    const yml = readFile('.github/workflows/daily_bard.yml');
    expect(yml).toContain('GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}');
  });

  it('ci.yml resolves Bun from package.json for every setup-bun step', () => {
    const yml = readFile('.github/workflows/ci.yml');
    const setupCount = yml.match(/setup-bun@v2/g)?.length ?? 0;
    const versionFileCount = yml.match(/bun-version-file: package\.json/g)?.length ?? 0;

    expect(setupCount).toBeGreaterThan(0);
    expect(versionFileCount).toBe(setupCount);
    expect(yml).not.toMatch(/^\s*bun-version:\s/m);
  });

  it('package.json declares the canonical Bun version', () => {
    const pkg = JSON.parse(readFile('package.json'));
    expect(pkg.packageManager).toBe('bun@1.4.5');
  });

  it('.devin/config.json keeps project rules and Claude imports enabled', () => {
    const config = JSON.parse(readFile('.devin/config.json'));
    expect(config.read_config_from.agents_standard).toBe(true);
    expect(config.read_config_from.claude).toBe(true);
    expect(config.permissions.ask).toContain('Exec(bun run)');
    expect(config.permissions.ask).toContain('Exec(git)');
    expect(config.permissions.deny).toContain('Exec(sudo)');
  });

  it('local agent config files are gitignored', () => {
    const gitignore = readFile('.gitignore');
    expect(gitignore).toContain('.devin/*.local.json');
    expect(gitignore).toContain('.claude/settings.local.json');
  });
});
