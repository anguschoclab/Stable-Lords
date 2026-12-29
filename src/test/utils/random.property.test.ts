import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { SeededRNG, hashStr, rollWeighted } from '@/utils/random';

/**
 * Property tests for the seeded RNG contract — the engine's determinism
 * foundation (Mulberry32). Complements example-based tests by checking
 * universal invariants over generated inputs.
 *
 * NOTE — contract clarification: IRNGService's doc comment says roll() max
 * is exclusive, but the implementation (and every caller built on it) is
 * inclusive of max. These properties test the ACTUAL inclusive contract;
 * the interface doc is wrong and should be fixed.
 */

const NUM_RUNS = 50;

/** realistic roll() ranges: ordered pairs within engine-plausible magnitudes */
const rangeArb = fc
  .tuple(
    fc.integer({ min: -(2 ** 31), max: 2 ** 31 }),
    fc.integer({ min: -(2 ** 31), max: 2 ** 31 })
  )
  .map(([a, b]): [number, number] => (a <= b ? [a, b] : [b, a]));

const seedArb = fc.integer({ min: 0, max: 0xffffffff });

function stream(rng: SeededRNG, n: number): number[] {
  return Array.from({ length: n }, () => rng.next());
}

describe('SeededRNG properties', () => {
  it('next() always lands in [0, 1)', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 20; i++) {
          const v = rng.next();
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('roll(min, max) stays within [min, max] inclusive and returns integers', () => {
    fc.assert(
      fc.property(seedArb, rangeArb, (seed, [min, max]) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) {
          const v = rng.roll(min, max);
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(min);
          expect(v).toBeLessThanOrEqual(max);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('chance(0) is always false and chance(1) is always true', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) expect(rng.chance(0)).toBe(false);
        const rng2 = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) expect(rng2.chance(1)).toBe(true);
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('same seed produces identical streams across instances', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        expect(stream(new SeededRNG(seed), 20)).toEqual(stream(new SeededRNG(seed), 20));
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('clone() mid-stream produces an identical continuation', () => {
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 0, max: 15 }), (seed, consumed) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < consumed; i++) rng.next();
        const clone = rng.clone();
        expect(stream(clone, 15)).toEqual(stream(rng, 15));
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('pick returns a member of the array and throws on empty', () => {
    fc.assert(
      fc.property(seedArb, fc.array(fc.integer(), { minLength: 1, maxLength: 30 }), (seed, arr) => {
        const rng = new SeededRNG(seed);
        for (let i = 0; i < 10; i++) expect(arr).toContain(rng.pick(arr));
      }),
      { numRuns: NUM_RUNS }
    );
    expect(() => new SeededRNG(1).pick([])).toThrow();
  });

  it('shuffle preserves the multiset and does not mutate the input', () => {
    fc.assert(
      fc.property(seedArb, fc.array(fc.integer(), { maxLength: 50 }), (seed, arr) => {
        const rng = new SeededRNG(seed);
        const original = [...arr];
        const out = rng.shuffle(arr);
        expect(arr).toEqual(original); // input untouched — impl copies
        expect(out.length).toBe(arr.length);
        expect([...out].sort((x, y) => x - y)).toEqual([...arr].sort((x, y) => x - y));
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('uuid is hex-formatted and unique within a stream', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const rng = new SeededRNG(seed);
        const ids = new Set<string>();
        for (let i = 0; i < 30; i++) {
          const id = rng.uuid('w');
          expect(id).toMatch(/^w-[0-9a-f]{12}$/);
          expect(ids.has(id)).toBe(false);
          ids.add(id);
        }
      }),
      { numRuns: NUM_RUNS }
    );
  });
});

describe('rollWeighted properties', () => {
  const weightsArb = fc.dictionary(
    fc.string({ minLength: 1, maxLength: 8 }).filter((s) => s !== '__proto__'),
    fc.integer({ min: 0, max: 100 }),
    { minKeys: 1, maxKeys: 8 }
  );

  it('always returns a key of the weight map', () => {
    fc.assert(
      fc.property(seedArb, weightsArb, (seed, weights) => {
        const rng = new SeededRNG(seed);
        const key = rollWeighted(weights, rng);
        expect(Object.keys(weights)).toContain(key);
      }),
      { numRuns: NUM_RUNS }
    );
  });

  it('falls back to the first key when total weight is zero', () => {
    fc.assert(
      fc.property(
        seedArb,
        fc.array(fc.string({ minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 5 }),
        (seed, keys) => {
          const unique = [...new Set(keys)].filter((k) => k !== '__proto__');
          if (unique.length === 0) return;
          const weights = Object.fromEntries(unique.map((k) => [k, 0]));
          const rng = new SeededRNG(seed);
          expect(rollWeighted(weights, rng)).toBe(Object.keys(weights)[0]);
        }
      ),
      { numRuns: NUM_RUNS }
    );
  });

  it('throws on an empty weight map', () => {
    expect(() => rollWeighted({}, new SeededRNG(1))).toThrow();
  });
});

describe('hashStr properties', () => {
  it('is deterministic and returns a uint32', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (s) => {
        const a = hashStr(s);
        expect(a).toBe(hashStr(s));
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(0xffffffff);
        expect(Number.isInteger(a)).toBe(true);
      }),
      { numRuns: NUM_RUNS }
    );
  });
});
