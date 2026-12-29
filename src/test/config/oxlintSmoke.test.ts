import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

interface LintOverride {
  files: string[];
  rules: Record<string, unknown>;
}

describe('oxlint config smoke test', () => {
  const projectRoot = path.resolve(__dirname, '../../..');
  const config = JSON.parse(fs.readFileSync(path.join(projectRoot, '.oxlintrc.json'), 'utf8')) as {
    jsPlugins: string[];
    overrides: LintOverride[];
  };

  const overrideFor = (glob: string) => config.overrides.find((o) => o.files.includes(glob));

  it('enforces no-console and the Math.random ban, exempting the logger sink', () => {
    const base = overrideFor('**/*.{ts,tsx}');
    expect(base?.rules['no-console']).toBe('error');
    expect(base?.rules['no-restricted-properties']).toBeDefined();
    expect(overrideFor('src/utils/logger.ts')?.rules['no-console']).toBe('off');
  });

  it('keeps both architectural import boundaries', () => {
    expect(overrideFor('src/engine/**/*.{ts,tsx}')?.rules['no-restricted-imports']).toBeDefined();
    expect(
      overrideFor('src/components/**/*.{ts,tsx}')?.rules['no-restricted-imports']
    ).toBeDefined();
  });

  it('loads every local JS plugin it references', async () => {
    for (const plugin of config.jsPlugins) {
      const mod = await import(path.join(projectRoot, plugin));
      expect(mod.default.meta.name).toBe('stable-lords');
    }
  });

  // A slash-less glob such as `*.ts` matches every depth in oxlint, which would
  // silently switch rules off across the whole tree.
  it('has no slash-less override glob that matches nested source files', () => {
    for (const glob of config.overrides.flatMap((o) => o.files)) {
      if (!glob.includes('/')) expect(glob).not.toMatch(/^\*\.\{?tsx?/);
    }
  });
});
