/**
 * Merged guard spec — union of the version-stamped sources listed below.
 *   - v20Traits.guard.test.ts
 *   - v21Traits.guard.test.ts
 *   - v29Traits.guard.test.ts
 * Purely mechanical rows moved to invariants.baseline.json; what remains
 * here needs code (dynamic imports, fixture imports, regex drains).
 */
import { describe, it, expect } from 'vitest';
import { TRAITS } from '@/engine/traits';

// ── from v20Traits.guard.test.ts ──

/**
 * V20 trait-registry guards (PR #1068).
 *
 * Parked specs encode the post-merge end-state and un-skip when the
 * narrative-lore-traits branch lands. Each spec asserts the effect fields
 * exactly as shipped in the PR — a silent effect-key typo (which would
 * produce a dead trait, since unknown keys are ignored by mods.ts) fails
 * loudly here.
 */
describe('MEGAPLAN-V5: V20 narrative traits (PR #1068)', () => {
  it('dark_survivor is registered Notable/positive with its curated effect (MEGAPLAN-V5)', () => {
    const t = TRAITS['dark_survivor'];
    expect(t, 'dark_survivor missing from TRAITS').toBeDefined();
    expect(t!.tier).toBe('Notable');
    expect(t!.sign).toBe('positive');
    expect(t!.effect.defModEarly).toBe(2);
    expect(t!.effect.iniModEarly).toBe(1);
    expect(t!.effect.fightPlanMod).toEqual({ AL: 2 });
    expect(t!.weight).toBe(0.5);
  });

  it('gutter_brawler is registered Notable/positive with its curated effect (MEGAPLAN-V5)', () => {
    const t = TRAITS['gutter_brawler'];
    expect(t, 'gutter_brawler missing from TRAITS').toBeDefined();
    expect(t!.tier).toBe('Notable');
    expect(t!.sign).toBe('positive');
    expect(t!.effect.unarmedDmgBonus).toBe(2);
    expect(t!.effect.attModLowHp).toBe(1);
    expect(t!.effect.fightPlanMod).toEqual({ killDesire: 1 });
    expect(t!.weight).toBe(0.5);
  });

  it('street_specter is registered Notable/positive with its curated effect (MEGAPLAN-V5)', () => {
    const t = TRAITS['street_specter'];
    expect(t, 'street_specter missing from TRAITS').toBeDefined();
    expect(t!.tier).toBe('Notable');
    expect(t!.sign).toBe('positive');
    expect(t!.effect.killWindowBonus).toBe(0.01);
    expect(t!.effect.decMod).toBe(1);
    expect(t!.effect.fightPlanMod).toEqual({ feintTendency: 2 });
    expect(t!.weight).toBe(0.5);
  });

  it('the three V20 traits follow ash_choked_fury in registry order (MEGAPLAN-V5)', () => {
    // registry.ts derives TRAITS key order from LEGACY_TRAIT_ORDER and
    // throws at import on drift — ordering assertion guards the tail slot.
    const keys = Object.keys(TRAITS);
    const i = keys.indexOf('ash_choked_fury');
    expect(keys.slice(i + 1, i + 4)).toEqual(['dark_survivor', 'gutter_brawler', 'street_specter']);
  });
});

// ── from v21Traits.guard.test.ts ──

/**
 * V21 trait-registry guards (PRs #1070/#1071/#1073/#1075).
 *
 * Live ratchets pinning the post-merge end-state. Adjudication (FINDINGS
 * §1): six traits survive; three `_2`-suffixed defs were REJECTED as
 * dedup-collision workarounds (display-name collisions with existing
 * traits).
 *
 * Expected union: 178 + 6 = 184.
 */
const SURVIVING: { id: string; tier: string; effect: Record<string, unknown>; weight: number }[] = [
  // #1070
  { id: 'street_rat', tier: 'Common', effect: { iniMod: 1, defMod: -1 }, weight: 0.8 },
  // #1071
  { id: 'gut_survivor', tier: 'Common', effect: { enduranceMult: 0.98 }, weight: 0.6 },
  { id: 'ash_breather', tier: 'Common', effect: { enduranceMult: 0.97 }, weight: 0.6 },
  // #1075
  {
    id: 'orphan_iron_will',
    tier: 'Exceptional',
    effect: { defModEarly: 1, attModLate: 1 },
    weight: 0.3,
  },
  {
    id: 'gutter_shadow_striker',
    tier: 'Notable',
    effect: { iniModEarly: 1, attModEarly: 1 },
    weight: 0.4,
  },
  // #1073
  {
    id: 'orphan_shadow_fury',
    tier: 'Notable',
    effect: { attModLate: 1, dmgBonus: 1 },
    weight: 0.5,
  },
];

const REJECTED = ['orphan_survivor_guilt_2', 'shadow_fighter_2', 'gutter_phantom_two'] as const;

const TRAIT_EFFECT_KEYS = new Set([
  'attMod',
  'parMod',
  'defMod',
  'iniMod',
  'ripMod',
  'decMod',
  'dmgBonus',
  'enduranceMult',
  'attModLowHp',
  'defModLowHp',
  'parModHighHp',
  'defModEarly',
  'iniModEarly',
  'attModEarly',
  'defModLate',
  'attModLate',
  'parModLate',
  'iniModFresh',
  'killWindowBonus',
  'attModConsecutiveHits',
  'disarmResist',
  'unarmedDmgBonus',
  'fightPlanMod',
  'attrBonus',
]);

describe('MEGAPLAN-V7: V21 narrative traits', () => {
  for (const spec of SURVIVING) {
    it(`${spec.id} is registered ${spec.tier}/positive with its curated effect (MEGAPLAN-V7)`, () => {
      const t = TRAITS[spec.id];
      expect(t, `${spec.id} missing from TRAITS`).toBeDefined();
      expect(t!.tier).toBe(spec.tier);
      expect(t!.sign).toBe('positive');
      expect(t!.effect).toEqual(spec.effect);
      expect(t!.weight).toBe(spec.weight);
    });
  }

  it('rejected _2-suffixed collision traits are absent (MEGAPLAN-V7)', () => {
    for (const id of REJECTED) {
      expect(TRAITS[id], `${id} should have been rejected at merge`).toBeUndefined();
    }
  });

  it('post-merge trait count is at least 184 (MEGAPLAN-V7)', () => {
    expect(Object.keys(TRAITS).length).toBeGreaterThanOrEqual(184);
  });
});

describe('trait effect-key whitelist (live guard)', () => {
  it('every registered trait effect uses only TraitEffect keys', () => {
    const violations: string[] = [];
    for (const [id, def] of Object.entries(TRAITS)) {
      for (const key of Object.keys(def.effect ?? {})) {
        if (!TRAIT_EFFECT_KEYS.has(key)) violations.push(`${id}.${key}`);
      }
    }
    expect(violations).toEqual([]);
  });
});

// ── from v29Traits.guard.test.ts ──

/**
 * V29 trait-registry guards (PR #1079 flaw-trait additions).
 *
 * Pins the post-merge union end-state: #1079 adds two new Flaw traits
 * (orphan_despair, orphan_paranoia) whose effect keys are all inside the
 * TraitEffect whitelist. The registry's import-time drift assert already
 * enforces LEGACY_TRAIT_ORDER membership — this guard pins the defs and
 * the post-union count.
 *
 * Expected union: 184 + 2 = 186.
 */
const V29_ADDED: { id: string; tier: string; effect: Record<string, unknown> }[] = [
  { id: 'orphan_despair', tier: 'Flaw', effect: { defModLowHp: -1, parModLate: -1 } },
  { id: 'orphan_paranoia', tier: 'Flaw', effect: { attMod: -1, fightPlanMod: { OE: -2 } } },
];

describe('MEGAPLAN-V29: #1079 flaw traits', () => {
  for (const spec of V29_ADDED) {
    it(`${spec.id} is registered ${spec.tier}/negative with its curated effect (MEGAPLAN-V29)`, () => {
      const t = TRAITS[spec.id];
      expect(t, `${spec.id} missing from TRAITS`).toBeDefined();
      expect(t!.tier).toBe(spec.tier);
      expect(t!.sign).toBe('negative');
      expect(t!.effect).toEqual(spec.effect);
    });
  }

  it('post-merge trait count is 186 (MEGAPLAN-V29)', () => {
    expect(Object.keys(TRAITS).length).toBe(186);
  });
});
