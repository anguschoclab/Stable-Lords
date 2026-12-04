// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  parseGitLog,
  // @ts-expect-error — .mjs script has no types
} from '../../../scripts/friction-report.mjs';

describe('parseGitLog', () => {
  it('keeps numstat rows with the commit header that precedes them', () => {
    const raw = [
      '\x1e1700000000\x1ffeat(core): first',
      '',
      '1\t2\tsrc/a.ts',
      '3\t0\tsrc/b.ts',
      '\x1e1700000100\x1ffix(core): second',
      '',
      '-\t-\tassets/image.png',
      '\x1e1700000200\x1fdocs: third',
      '',
    ].join('\n');

    const commits = parseGitLog(raw);

    expect(commits).toHaveLength(3);
    expect(commits[0]).toMatchObject({
      date: 1700000000 * 1000,
      subject: 'feat(core): first',
      files: ['src/a.ts', 'src/b.ts'],
    });
    expect(commits[1]).toMatchObject({
      subject: 'fix(core): second',
      files: ['assets/image.png'],
    });
    expect(commits[2]).toMatchObject({ subject: 'docs: third', files: [] });
  });

  it('ignores numstat rows before the first commit header', () => {
    const commits = parseGitLog('4\t1\torphan.ts\n\x1e1700000000\x1ffix: first\n1\t0\tsrc/a.ts\n');

    expect(commits).toHaveLength(1);
    expect(commits[0]?.files).toEqual(['src/a.ts']);
  });
});
