import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO, fileExists, occurrences } from './_probeHelpers';
import { walkTsFiles } from '@/test/_helpers/fsWalk';
// @ts-expect-error — .mjs scanner has no types
import { collectSizes } from '../../../scripts/function-length.mjs';

/**
 * Structural-invariant ratchet runner — data rows, not version-stamped specs.
 *
 * The recurring megaplan guard shapes (file absence, literal/regex pins,
 * line budgets, tree-wide absence, occurrence counts) live as ROWS in
 * invariants.baseline.json. A new invariant is a row — not a new v* file.
 * Behavioral contracts that need code (dynamic imports, call-shape checks)
 * stay in named-by-subject specs like dedupContracts.guard.test.ts.
 *
 * Row kinds:
 *  - fileText {file, contains?, matches?, notContains?, notMatches?}
 *      Literal/regex pins on one file. Missing file reads as '' — so
 *      contains/matches fail, notContains/notMatches pass (deliberate:
 *      whole-file removal satisfies "stays dead" rows).
 *  - exists {file} / existsAny {candidates} / existsAll {files} / notExists {file}
 *  - fileMaxLines {file, max}        absent OR ≤max lines (restructure target)
 *  - splitOrAbsent {file, max, alternatives}
 *      (exists && ≤max) OR any alternative path exists — SRP unit splits
 *  - fnMaxLines {file, max}          no function in file exceeds max (shared census)
 *  - treeAbsent {dir, pattern, exclude?}
 *      regex absent across every ts/tsx under dir (paths containing `exclude`
 *      are skipped — e.g. the megaplan dir which mentions dead symbols)
 *  - occurrencesExactly / occurrencesAtLeast {files?|dir, pattern, count, exclude?}
 *  - orderedLiterals {file, sequence}    indexOf strictly increasing
 *  - fileNonEmpty {file}
 */

interface Row {
  id: string;
  kind: string;
  file?: string;
  files?: string[];
  dir?: string;
  candidates?: string[];
  alternatives?: string[];
  contains?: string[];
  matches?: string[];
  notContains?: string[];
  notMatches?: string[];
  sequence?: string[];
  pattern?: string;
  flags?: string;
  exclude?: string;
  max?: number;
  count?: number;
  note?: string;
}

const BASELINE = JSON.parse(
  readFileSync(path.join(REPO, 'src/test/megaplan/invariants.baseline.json'), 'utf8')
) as { rows: Row[] };

const KINDS = new Set([
  'fileText',
  'exists',
  'existsAny',
  'existsAll',
  'notExists',
  'fileMaxLines',
  'splitOrAbsent',
  'fnMaxLines',
  'treeAbsent',
  'occurrencesExactly',
  'occurrencesAtLeast',
  'orderedLiterals',
  'fileNonEmpty',
]);

interface FnRec {
  file: string;
  name: string;
  len: number;
}

// One census per run — the scanner walks the whole tree, so fnMaxLines rows
// share a single collectSizes() call (the source SRP specs did the same).
const FN_CENSUS: FnRec[] = (collectSizes() as { functions: FnRec[] }).functions;

const treeFiles = (dir: string): string[] => [...walkTsFiles(path.join(REPO, dir))];

const read = (rel: string): string => {
  try {
    return readFileSync(path.join(REPO, rel), 'utf8');
  } catch {
    return '';
  }
};

const treeCount = (row: Row): number => {
  const files =
    row.files ??
    (row.dir
      ? treeFiles(row.dir).map((f) => path.relative(REPO, f).split(path.sep).join('/'))
      : []);
  const re = new RegExp(row.pattern!, 'g');
  return files
    .filter((f) => !row.exclude || !f.includes(row.exclude))
    .reduce((n, f) => n + (read(f).match(re) ?? []).length, 0);
};

const check = (row: Row): string | null => {
  switch (row.kind) {
    case 'fileText': {
      const text = read(row.file!);
      const flags = row.flags ?? '';
      const mflags = flags.includes('m') ? flags : `${flags}m`;
      for (const n of row.contains ?? []) if (!text.includes(n)) return `${row.file} lost '${n}'`;
      for (const p of row.matches ?? [])
        if (!new RegExp(p, flags).test(text)) return `${row.file} lost pattern /${p}/`;
      for (const n of row.notContains ?? [])
        if (text.includes(n)) return `${row.file} regained '${n}'`;
      for (const p of row.notMatches ?? [])
        if (new RegExp(p, mflags).test(text)) return `${row.file} regained pattern /${p}/`;
      return null;
    }
    case 'exists':
      return fileExists(row.file!) ? null : `${row.file} missing`;
    case 'existsAny':
      return (row.candidates ?? []).some(fileExists)
        ? null
        : `none of ${row.candidates!.join(', ')} exists`;
    case 'existsAll': {
      const missing = (row.files ?? []).filter((f) => !fileExists(f));
      return missing.length ? `missing: ${missing.join(', ')}` : null;
    }
    case 'notExists':
      return existsSync(path.join(REPO, row.file!)) ? `${row.file} regrew` : null;
    case 'fileMaxLines': {
      const p = path.join(REPO, row.file!);
      if (!existsSync(p)) return null;
      const n = readFileSync(p, 'utf8').split('\n').length;
      return n <= row.max! ? null : `${row.file} is ${n} lines (> ${row.max})`;
    }
    case 'splitOrAbsent': {
      const shrunk =
        fileExists(row.file!) &&
        readFileSync(path.join(REPO, row.file!), 'utf8').split('\n').length <= row.max!;
      const landed = (row.alternatives ?? []).some(fileExists);
      return shrunk || landed
        ? null
        : `${row.file} not decomposed (>${row.max} lines, no sibling module)`;
    }
    case 'fnMaxLines': {
      const over = FN_CENSUS.filter((f) => f.file === row.file && f.len > row.max!);
      return over.length
        ? `${row.file}: ${over.map((f) => `${f.name}(${f.len})`).join(', ')} exceed ${row.max}`
        : null;
    }
    case 'treeAbsent': {
      const re = new RegExp(row.pattern!);
      const hits = treeFiles(row.dir!)
        .map((f) => path.relative(REPO, f).split(path.sep).join('/'))
        .filter((f) => !row.exclude || !f.includes(row.exclude))
        .filter((f) => re.test(read(f)));
      return hits.length ? `${row.pattern} found in: ${hits.join(', ')}` : null;
    }
    case 'occurrencesExactly': {
      const n = treeCount(row);
      return n === row.count ? null : `expected ${row.count} × /${row.pattern}/, found ${n}`;
    }
    case 'occurrencesAtLeast': {
      const n = row.files ? occurrences(row.files, new RegExp(row.pattern!, 'g')) : treeCount(row);
      return n >= row.count! ? null : `expected ≥${row.count} × /${row.pattern}/, found ${n}`;
    }
    case 'orderedLiterals': {
      const text = read(row.file!);
      let prev = -1;
      for (const lit of row.sequence!) {
        const i = text.indexOf(lit);
        if (i < 0) return `${row.file} lost '${lit}'`;
        if (i <= prev) return `${row.file}: '${lit}' out of order`;
        prev = i;
      }
      return null;
    }
    case 'fileNonEmpty':
      return read(row.file!).length > 0 ? null : `${row.file} is empty/missing`;
    default:
      return `unknown kind '${row.kind}'`;
  }
};

describe('invariants baseline', () => {
  it('row schema is valid — unique ids, known kinds, required fields, compilable regexes', () => {
    const ids = BASELINE.rows.map((r) => r.id);
    expect(new Set(ids).size, 'duplicate row ids').toBe(ids.length);
    for (const r of BASELINE.rows) {
      expect(KINDS.has(r.kind), `${r.id}: unknown kind`).toBe(true);
      for (const p of [
        ...(r.matches ?? []),
        ...(r.notMatches ?? []),
        ...(r.pattern ? [r.pattern] : []),
      ])
        expect(() => new RegExp(p), `${r.id}: bad regex ${p}`).not.toThrow();
      if (r.kind === 'fileText')
        expect(
          (r.contains?.length ?? 0) +
            (r.matches?.length ?? 0) +
            (r.notContains?.length ?? 0) +
            (r.notMatches?.length ?? 0),
          `${r.id}: fileText row has no assertions`
        ).toBeGreaterThan(0);
    }
  });

  it.each(BASELINE.rows.map((r) => [r.id, r] as const))('%s', (_id, row) => {
    const fail = check(row);
    expect(fail, fail ?? undefined).toBeNull();
  });
});
