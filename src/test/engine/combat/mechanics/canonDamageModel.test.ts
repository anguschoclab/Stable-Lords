/**
 * V22-D3 RED battery — Pagan literal damage model (finding C15).
 *
 * Canon: damage = ST + class-variance + weapon-variance;
 *        armor soak = weight + 12 + type-bonus; damage ≤1 → bounce (min 1).
 *
 * Pins the *shape* of the rework, not exact constant values — Phase 1 authors
 * the tables; these specs go green as the literal model lands.
 *
 * `it.fails` marks the 10 contract specs that are RED under the current model —
 * the suite stays green meanwhile, and each one flips to a hard failure the
 * moment the literal model lands (the signal to drop `.fails`). The 3 plain
 * `it` pins already hold today and must keep holding after the rework.
 * Plan: .devin/plans/plan-v22d3-v31-campaign.md
 */
import { describe, it, expect, vi } from 'vitest';
import { computeHitDamage as computeHitDamageImpl } from '@/engine/combat/mechanics/damageCalc';
import { applyFlatMitigation as applyFlatMitigationImpl } from '@/engine/combat/mechanics/weaponArmor';
import * as combatConstants from '@/constants/combat';
import type { HitLocation } from '@/engine/combat/mechanics/hitLocation';

// ─── Forward-declared canon contract (Phase 1 makes these real) ──────────────
// The spec is written against the literal-model signatures so the contract is
// explicit; casts bridge to the current impl until Phase 1 lands the rework.

interface DiceBand {
  min: number;
  max: number;
}

interface CanonHitArgs {
  st: number;
  damageClass: number;
  weaponId?: string;
  location: HitLocation;
}

const computeHitDamage = computeHitDamageImpl as unknown as (
  rng: () => number,
  args: CanonHitArgs
) => number;

const applyFlatMitigation = applyFlatMitigationImpl as unknown as (
  damage: number,
  armorId?: string,
  helmId?: string,
  damageType?: string
) => number;

const { SOAK_BASE, CLASS_VARIANCE, WEAPON_VARIANCE, ARMOR_TYPE_BONUS } =
  combatConstants as unknown as {
    SOAK_BASE: number;
    CLASS_VARIANCE: Record<number, DiceBand>;
    WEAPON_VARIANCE: Record<string, DiceBand>;
    ARMOR_TYPE_BONUS: Record<string, Record<string, number>>;
  };

const minRng = () => vi.fn().mockReturnValue(0);
const maxRng = () => vi.fn().mockReturnValue(0.999999);

describe('Pagan literal damage model (V22-D3 / C15)', () => {
  describe('canon parameter tables', () => {
    it.fails('SOAK_BASE is the canon flat 12', () => {
      expect(SOAK_BASE).toBe(12);
    });

    it.fails('CLASS_VARIANCE is keyed by damage class 1-9 with a widening spread', () => {
      for (let cls = 1; cls <= 9; cls++) {
        const band = CLASS_VARIANCE[cls] ?? { min: NaN, max: NaN };
        expect(CLASS_VARIANCE[cls], `class ${cls}`).toBeDefined();
        expect(band.min).toBeGreaterThanOrEqual(0);
        expect(band.max).toBeGreaterThanOrEqual(band.min);
        if (cls > 1) {
          const prev = CLASS_VARIANCE[cls - 1];
          expect(band.max - band.min).toBeGreaterThanOrEqual((prev?.max ?? 0) - (prev?.min ?? 0));
        }
      }
    });

    it.fails('WEAPON_VARIANCE has per-weapon non-negative dice bands', () => {
      const entries = Object.values(WEAPON_VARIANCE);
      expect(entries.length).toBeGreaterThan(0);
      for (const band of entries) {
        expect(band.min).toBeGreaterThanOrEqual(0);
        expect(band.max).toBeGreaterThanOrEqual(band.min);
      }
    });

    it.fails('ARMOR_TYPE_BONUS carries at least one positive type bonus', () => {
      const positives = Object.values(ARMOR_TYPE_BONUS).flatMap((row) =>
        Object.values(row).filter((v) => v > 0)
      );
      expect(positives.length).toBeGreaterThan(0);
    });
  });

  describe('computeHitDamage — ST + class-variance + weapon-variance', () => {
    it.fails('scales the base with warrior ST at fixed class/location', () => {
      const weak = computeHitDamage(minRng(), {
        st: 6,
        damageClass: 3,
        location: 'chest',
      });
      const strong = computeHitDamage(minRng(), {
        st: 20,
        damageClass: 3,
        location: 'chest',
      });
      // Canon: ST is the additive base — stronger warrior hits harder.
      expect(strong).toBeGreaterThan(weak);
    });

    it.fails('widens the rolled spread as damage class rises', () => {
      const spread = (damageClass: number) =>
        computeHitDamage(maxRng(), { st: 12, damageClass, location: 'chest' }) -
        computeHitDamage(minRng(), { st: 12, damageClass, location: 'chest' });
      expect(spread(8)).toBeGreaterThan(spread(1));
    });

    it.fails('adds weapon variance on top of unarmed rolls', () => {
      const unarmed = computeHitDamage(maxRng(), {
        st: 12,
        damageClass: 3,
        location: 'chest',
      });
      const armed = computeHitDamage(maxRng(), {
        st: 12,
        damageClass: 3,
        weaponId: 'BS',
        location: 'chest',
      });
      expect(armed).toBeGreaterThanOrEqual(unarmed);
    });

    it.fails('still bounces at min 1 (canon ≤1 → bounce)', () => {
      expect(
        computeHitDamage(minRng(), {
          st: 0,
          damageClass: 0,
          location: 'chest',
        })
      ).toBe(1);
    });
  });

  describe('armor soak — weight + 12 + type-bonus', () => {
    it.fails('applies the flat base soak even when unarmored', () => {
      // Canon: soak = weight(0) + 12 → 30 damage lands 18.
      expect(applyFlatMitigation(30, 'none_armor', 'none_helm')).toBe(18);
    });

    it.fails('soaks armor weight on top of the base', () => {
      // APA weight 8 → soak 8 + 12 = 20; 30 damage lands 10.
      expect(applyFlatMitigation(30, 'APA', 'none_helm')).toBe(10);
    });

    it('counts worn helm weight toward soak', () => {
      const bare = applyFlatMitigation(40, 'ALE', 'none_helm');
      const helmed = applyFlatMitigation(40, 'ALE', 'full_helm');
      expect(helmed).toBeLessThan(bare);
    });

    it('treats type-bonus as additional soak — never reduces it', () => {
      const base = applyFlatMitigation(40, 'APA', 'none_helm');
      const typed = applyFlatMitigation(40, 'APA', 'none_helm', 'crush');
      expect(typed).toBeLessThanOrEqual(base);
    });

    it('still bounces post-soak hits at min 1', () => {
      expect(applyFlatMitigation(5, 'APA', 'full_helm')).toBe(1);
    });
  });
});
