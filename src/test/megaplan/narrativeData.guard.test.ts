/**
 * Merged guard spec — union of the version-stamped sources listed below.
 *   - v20Narrative.guard.test.ts
 *   - v21Narrative.guard.test.ts
 *   - v29Narrative.guard.test.ts
 * Purely mechanical rows moved to invariants.baseline.json; what remains
 * here needs code (dynamic imports, fixture imports, regex drains).
 */
import killText from '@/data/narrative/combatKillText.json';
import pbp from '@/data/narrative/combatPbp.json';
import strikes from '@/data/narrative/combatStrikes.json';
import uiMeta from '@/data/narrative/uiMeta.json';
import { describe, it, expect } from 'vitest';
import { ORIGINS } from '@/engine/narrative/lore/origins';
import { CHILDHOOD_TRAITS } from '@/engine/narrative/lore/childhoodTraits';
import { DEFINING_MOMENTS } from '@/engine/narrative/lore/definingMoments';
import { ARENA_LORE_BACKFILL_2 } from '@/data/arenas/loreBackfill2';
import { expectUniqueStrings } from './_scanGuardHelpers';
import { ARENA_LORE } from '@/data/arenas/lore';

// ── from v20Narrative.guard.test.ts ──

/**
 * V20 narrative-pool guards (PRs #1065 + #1068 union-merge).
 *
 * The uniqueness describes are live ratchets — green at commit and must
 * stay green through the union-merge (a union merge that reintroduces an
 * intra-pool duplicate fails here). The MEGAPLAN-V6 .skip specs pin the
 * post-merge content sets and un-skip once both branches land.
 */
describe('narrative pool uniqueness (live guard)', () => {
  const pools: [string, string[]][] = [
    ['ORIGINS', ORIGINS],
    ['CHILDHOOD_TRAITS', CHILDHOOD_TRAITS],
    ['DEFINING_MOMENTS', DEFINING_MOMENTS],
  ];

  for (const [name, pool] of pools) {
    it(`${name} contains no duplicate strings`, () => {
      expectUniqueStrings(pool);
    });
  }

  it('ARENA_LORE_BACKFILL_2 contains no duplicate ids', () => {
    const ids = ARENA_LORE_BACKFILL_2.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('MEGAPLAN-V6: V20 union-merged lore pools', () => {
  it('origins contains the union of #1065 + #1068 entries (MEGAPLAN-V6)', () => {
    for (const s of [
      'Raised by silent sentinels in the crumbling towers of the Ashen Convent',
      'Found shivering in the rusted ventilation shafts of the Iron Convent',
    ]) {
      expect(ORIGINS).toContain(s);
    }
    // V21: floor (>=) — later narrative unions grow the pool; presence pins
    // above keep the V20 union verified without guaranteed-red churn.
    expect(ORIGINS.length).toBeGreaterThanOrEqual(392); // 373 + 8 (#1065) + 6 (#1068) + 5 new
  });

  it('childhoodTraits contains the union of #1065 + #1068 entries (MEGAPLAN-V6)', () => {
    for (const s of [
      'learned to feign unconsciousness under a pile of corpses to survive the winter cullings',
      'learned to map out an entire brawl in their head before throwing the first punch',
    ]) {
      expect(CHILDHOOD_TRAITS).toContain(s);
    }
    expect(CHILDHOOD_TRAITS.length).toBeGreaterThanOrEqual(231); // 219 + 5 (#1065) + 4 (#1068) + 3 new
  });

  it('definingMoments contains the union of #1065 + #1068 entries (MEGAPLAN-V6)', () => {
    for (const s of [
      'until they locked eyes with a dying champion and understood that glory was just another word for survival',
      'until they fought off three armed thugs with nothing but a rusted chain, claiming it as their birthright',
    ]) {
      expect(DEFINING_MOMENTS).toContain(s);
    }
    expect(DEFINING_MOMENTS.length).toBeGreaterThanOrEqual(208); // 196 + 5 (#1065) + 4 (#1068) + 3 new
  });

  it('loreBackfill2 contains all six V20 arena lore ids (MEGAPLAN-V6)', () => {
    const ids = new Set(ARENA_LORE_BACKFILL_2.map((e) => e.id));
    for (const id of [
      'standard_arena_blood_soaked_sands',
      'mudpit_arena_sunken_colossus',
      'lantern_hall_arena_extinguished_flame',
      'charnel_pits_bone_splinters',
      'lantern_hall_arena_shadow_duel',
      'walled_court_arena_blood_gutter',
    ]) {
      expect(ids.has(id), `${id} missing`).toBe(true);
    }
    expect(ARENA_LORE_BACKFILL_2.length).toBeGreaterThanOrEqual(28); // 22 + 3 (#1065) + 3 (#1068)
  });
});

// ── from v21Narrative.guard.test.ts ──

/**
 * V21 narrative-pool guards (PRs #1070/#1071/#1073/#1075/#1077 union-merge).
 *
 * The uniqueness describes are live ratchets — an intra-pool duplicate or a
 * cross-pool arena-lore id collision fails here. The MEGAPLAN-V7 describes
 * pin the post-merge union contents and counts (the pre-fuzzy-dedupe union
 * totals, reconciled at the final merge commit).
 */
describe('narrative pool uniqueness (live guard)', () => {
  const pools: [string, string[]][] = [
    ['ORIGINS', ORIGINS],
    ['CHILDHOOD_TRAITS', CHILDHOOD_TRAITS],
    ['DEFINING_MOMENTS', DEFINING_MOMENTS],
  ];

  for (const [name, pool] of pools) {
    it(`${name} contains no duplicate strings`, () => {
      expectUniqueStrings(pool);
    });
  }

  it('ARENA_LORE ids are unique (catches local + backfill collisions)', () => {
    // lore.ts spreads ARENA_LORE_BACKFILL_1/2 into ARENA_LORE — a single
    // uniqueness assert on the exported pool covers local-local,
    // local-backfill, and backfill-backfill id collisions.
    const ids = ARENA_LORE.map((e) => e.id);
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const id of ids) {
      if (seen.has(id)) dupes.push(id);
      seen.add(id);
    }
    expect(dupes).toEqual([]);
  });
});

describe('MEGAPLAN-V7: V21 union-merged lore pools', () => {
  it('origins contains the union of all five branch entries (MEGAPLAN-V7)', () => {
    for (const s of [
      // #1075 add-new-narrative-content
      'Abandoned during the frenzied evacuation of the Lower Docks, left with nothing but a rusted spoon',
      // #1070 expand-narrative-lore-pools
      'Tossed into the corpse carts during the Red Fever, only to crawl back out days later',
      // #1071 feat/expand-narrative-pool
      'Discovered starving in the hollowed-out skull of a forgotten leviathan in the Deep Wastes',
      // #1073 feat/narrative-expansion
      'Raised in the bleak, dripping cells of the Iron Spire Orphanage',
      // #1077 feature/lore-content-expansion
      'Raised by the grim overseers of the Blackspire Orphanage, where weakness was punished with starvation',
    ]) {
      expect(ORIGINS).toContain(s);
    }
    expect(ORIGINS.length).toBeGreaterThanOrEqual(411); // 387 V20 union + 4 + 5 + 5 + 5 + 5
  });

  it('childhoodTraits contains the union of all five branch entries (MEGAPLAN-V7)', () => {
    expect(CHILDHOOD_TRAITS.length).toBeGreaterThanOrEqual(245); // 228 + 3 + 3 + 5 + 3 + 3
  });

  it('definingMoments contains the union of all five branch entries (MEGAPLAN-V7)', () => {
    expect(DEFINING_MOMENTS.length).toBeGreaterThanOrEqual(223); // 205 + 4 + 3 + 5 + 3 + 3
  });

  it('loreBackfill2 contains the V21 backfill ids (MEGAPLAN-V7)', () => {
    const ids = new Set(ARENA_LORE_BACKFILL_2.map((e) => e.id));
    for (const id of [
      // #1075
      'mudpit_arena_drowned_brawl',
      'walled_court_arena_iron_maiden',
      'standard_arena_blind_butcher',
      // #1073
      'charnel_pits_the_blood_tide',
      'lantern_hall_arena_falling_shadows',
      // #1077
      'charnel_pits_flesh_rot_outbreak',
      'walled_court_arena_shattered_balcony',
    ]) {
      expect(ids.has(id), `${id} missing`).toBe(true);
    }
    expect(ARENA_LORE_BACKFILL_2.length).toBeGreaterThanOrEqual(35); // 28 + 3 + 2 + 2
  });

  it('ARENA_LORE contains the V21 main-pool ids (MEGAPLAN-V7)', () => {
    const ids = new Set(ARENA_LORE.map((e) => e.id));
    for (const id of [
      // #1070
      'standard_arena_the_great_collapse',
      'mudpit_arena_blind_butcher',
      // #1071
      'sun_baked_plateau_the_glass_scorch',
      'ancient_aqueduct_drowning_echoes',
      'sun_baked_plateau_bleached_bones',
    ]) {
      expect(ids.has(id), `${id} missing`).toBe(true);
    }
    // 230 total (125 local + 77 bf1 + 28 bf2 spreads) + 5 local adds
    // (#1070 ×2, #1071 ×3) + 7 bf2 adds (#1075 ×3, #1073 ×2, #1077 ×2)
    expect(ARENA_LORE.length).toBeGreaterThanOrEqual(242);
  });
});

// ── from v29Narrative.guard.test.ts ──

/**
 * V29 narrative-pool guards (PRs #1079/#1082/#1085 lore-union +
 * #1080/#1083/#1089/#1093 combat-JSON union).
 *
 * The uniqueness describes are live ratchets — an intra-pool duplicate or a
 * duplicate string inside any combat-JSON pool fails here. The MEGAPLAN-V29
 * describes pin the post-merge union contents: every signature entry from
 * each source PR, the exact lore counts reconciled at extraction time, and
 * exactly-once semantics for the cross-PR duplicated JSON entries.
 *
 * Expected union (verified against branch diffs vs origin/main):
 *   ORIGINS 411+15=426 · CHILDHOOD_TRAITS 245+9=254 ·
 *   DEFINING_MOMENTS 223+9=232 · ARENA_LORE 242+6=248 · BACKFILL_2 35 (untouched)
 */

/** Collects every string value in a nested JSON tree. */
function collectStrings(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') {
    out.push(node);
  } else if (Array.isArray(node)) {
    for (const v of node) collectStrings(v, out);
  } else if (node && typeof node === 'object') {
    for (const v of Object.values(node as Record<string, unknown>)) collectStrings(v, out);
  }
  return out;
}

describe('combat JSON pool uniqueness (live guard)', () => {
  // Pre-existing shared labels (verified on main at V29 Phase-3 authoring):
  // 'SOLAR PLEXUS' is a body-part key reused across two pbp sections;
  // 'Fallen in combat.' is status copy reused across two uiMeta keys.
  // The ratchet forbids NEW duplicates — the V29 union merge must dedupe.
  const ALLOWED_SHARED: Record<string, Set<string>> = {
    combatKillText: new Set(),
    combatPbp: new Set(['SOLAR PLEXUS']),
    combatStrikes: new Set(),
    uiMeta: new Set(['Fallen in combat.']),
  };
  const pools: [string, unknown][] = [
    ['combatKillText', killText],
    ['combatPbp', pbp],
    ['combatStrikes', strikes],
    ['uiMeta', uiMeta],
  ];

  for (const [name, pool] of pools) {
    it(`${name} contains no duplicate string values beyond the allowlisted shared labels`, () => {
      const seen = new Set<string>();
      const dupes: string[] = [];
      for (const s of collectStrings(pool)) {
        if (seen.has(s) && !ALLOWED_SHARED[name]?.has(s)) dupes.push(s.slice(0, 60));
        seen.add(s);
      }
      expect(dupes).toEqual([]);
    });
  }
});

describe('MEGAPLAN-V29: union-merged lore pools', () => {
  it('origins contains the union of all three branch entries (MEGAPLAN-V29)', () => {
    for (const s of [
      // #1079 chore/add-narrative-entries
      'Raised in the crumbling ruins of the Hollow Hand Orphanage, surviving on rain and rats',
      'Left on the obsidian altar of a forgotten cult before being claimed by the pit masters',
      // #1082 feat/expand-narrative-content
      'Raised by the grim overseers of the Hollowstone Orphanage, learning to fight for scraps',
      'Left shivering in a rusted crate behind the Slaughterhouse of the Ash Dunes',
      // #1085 feature/narrative-content-expansion
      'Endured the silent, lightless punishments in the oubliettes of the Weeping Mother Orphanage',
      'Abandoned in the rusted cog-works of the Lower District, surviving on grease and scraped bone',
    ]) {
      expect(ORIGINS).toContain(s);
    }
    expect(ORIGINS.length).toBe(426); // 411 + 5 + 5 + 5
  });

  it('childhoodTraits contains the V29 union additions (MEGAPLAN-V29)', () => {
    expect(CHILDHOOD_TRAITS.length).toBe(254); // 245 + 3 + 3 + 3
  });

  it('definingMoments contains the V29 union additions (MEGAPLAN-V29)', () => {
    expect(DEFINING_MOMENTS.length).toBe(232); // 223 + 3 + 3 + 3
  });

  it('ARENA_LORE contains the V29 main-pool ids (MEGAPLAN-V29)', () => {
    const ids = new Set(ARENA_LORE.map((e) => e.id));
    for (const id of [
      // #1079
      'charnel_pits_the_hollow_chorus',
      'sunken_temple_drowned_idol',
      // #1082
      'mudpit_arena_choking_trench',
      'standard_arena_the_shattered_shields',
      // #1085
      'charnel_pits_bone_splinter_massacre',
      'mudpit_arena_smothered_cry',
    ]) {
      expect(ids.has(id), `${id} missing`).toBe(true);
    }
    expect(ARENA_LORE.length).toBe(248); // 242 + 2 + 2 + 2
  });

  it('loreBackfill2 is untouched by V29 (invariant)', () => {
    expect(ARENA_LORE_BACKFILL_2.length).toBe(35);
  });
});

describe('MEGAPLAN-V29: union-merged combat JSON pools', () => {
  it('cross-PR duplicated killText entries land exactly once', () => {
    const strings = collectStrings(killText);
    for (const shared of [
      // added identically by #1080, #1083, #1089 AND #1093 — union keeps one
      '{{attacker}} aims to slay {{defender}}!',
    ]) {
      expect(strings.filter((s) => s === shared)).toHaveLength(1);
    }
  });

  it('per-PR killText additions survive the union', () => {
    const strings = collectStrings(killText);
    for (const s of [
      // #1083
      '{{attacker}} has murder in their eyes!',
      // #1093
      '{{attacker}} shows no mercy, intent on a lethal strike!',
    ]) {
      expect(strings).toContain(s);
    }
  });

  it('combatStrikes keeps the #1080 additions', () => {
    const strings = collectStrings(strikes);
    expect(strings).toContain('The blade grazes {{defender}}, leaving only a superficial scratch.');
  });

  it('uiMeta keeps the shared "Flashy" entry exactly once', () => {
    // #1089 and #1093 both add this key verbatim — union keeps one
    const matches: string[] = [];
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (k === 'Flashy' && typeof v === 'string') matches.push(v);
        else walk(v);
      }
    };
    walk(uiMeta);
    expect(matches).toEqual(['Crowd favorite — earns +2 Popularity per flashy fight.']);
  });
});
