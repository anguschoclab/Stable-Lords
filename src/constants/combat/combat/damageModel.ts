// ─── Canon Damage Model (V22-D3 / finding C15) ──────────────────────────────
/**
 * Pagan-literal damage model — canon source: "Strength and Weapon Damage"
 * (Pagan, noblishisland.info/GameConcepts/Strength_and_Weapon_Damage.htm):
 *
 *   damage = ST + damage-class variable + weapon variable
 *   soak   = armor weight + 12 + armor's bonus vs the weapon's damage type
 *   damage ≤ 1 after soak → the blow bounces (minimum 1 on a landed hit)
 *
 * The exact numeric spreads were never published canon — they live in the
 * game binary. These tables are therefore CANON-STRUCTURED house values:
 * the shape is pinned by canon (ST additive base; class dice widen as the
 * class rises — the Terrablood chart carries ± variance per cell, e.g.
 * `-G+`; weapon dice scale with weapon weight; soak is flat-additive and
 * positive-only), the magnitudes are derived to preserve the current
 * fixture's mean damage at parity while restoring decisive spread for
 * heavy weapons. They are canon parameters, NOT balance levers — tune
 * fight shape via the balance surface (STYLE_PENALTIES / floors), never
 * by editing these to fix a matchup.
 */

/** Dice band — inclusive integer range rolled uniformly. */
export interface DiceBand {
  min: number;
  max: number;
}

/** Canon flat soak base — every defender soaks 12 before armor. */
export const SOAK_BASE = 12;

/**
 * Damage-class dice, keyed by class 1–9 (Little … Unearthly).
 * Canon structure: the ST×SZ chart's `±` notation means the rolled class
 * varies around the mode; higher classes are swingier. Widening spread,
 * rising mean — means sit near 0.6 × class so a mid warrior (class 3–4)
 * contributes ~2–3 damage from class.
 */
export const CLASS_VARIANCE: Record<number, DiceBand> = {
  1: { min: 0, max: 1 },
  2: { min: 0, max: 2 },
  3: { min: 1, max: 3 },
  4: { min: 1, max: 4 },
  5: { min: 2, max: 5 },
  6: { min: 2, max: 6 },
  7: { min: 3, max: 7 },
  8: { min: 3, max: 8 },
  9: { min: 4, max: 9 },
};

/**
 * Per-weapon dice, keyed by weapon item id. Canon structure: the weapon
 * contributes its own variable, and heavier weapons swing wider — this is
 * where decisiveness lives (a maul's spread dwarfs a dagger's). Anchors:
 * dagger {0,1} chips; broadsword {1,4} mid; greatsword {2,6} / maul {3,7}
 * decisive. Unarmed (fist) is {0,0} — all variance comes from class.
 * Shields used as weapons keep a small band keyed to their weight.
 */
export const WEAPON_VARIANCE: Record<string, DiceBand> = {
  fist: { min: 0, max: 0 },
  dagger: { min: 0, max: 1 },
  epee: { min: 0, max: 2 },
  hatchet: { min: 0, max: 2 },
  short_sword: { min: 0, max: 2 },
  scimitar: { min: 1, max: 3 },
  longsword: { min: 1, max: 3 },
  mace: { min: 1, max: 3 },
  short_spear: { min: 1, max: 3 },
  broadsword: { min: 1, max: 4 },
  long_spear: { min: 1, max: 4 },
  morning_star: { min: 1, max: 4 },
  war_flail: { min: 1, max: 4 },
  quarterstaff: { min: 1, max: 3 },
  battle_axe: { min: 1, max: 4 },
  war_hammer: { min: 2, max: 5 },
  great_axe: { min: 2, max: 5 },
  small_shield: { min: 0, max: 1 },
  medium_shield: { min: 1, max: 2 },
  large_shield: { min: 1, max: 3 },
  greatsword: { min: 2, max: 6 },
  halberd: { min: 2, max: 6 },
  maul: { min: 3, max: 7 },
};

type DamageType = 'slash' | 'bash' | 'pierce' | 'none';

/**
 * Armor's additive soak bonus vs each damage type — canon-positive only
 * (a type the armor is weak to simply gets no bonus, never a reduction).
 * Derived from the pre-D3 multiplicative ARMOR_TYPE_MULT, same canon
 * sources (reality.com armor texts + Assur): directionality preserved,
 * converted to additive points at ≈ 1 point per 10% multiplicative
 * deviation, weaknesses floored at 0 per Pagan's "any bonus it has".
 */
export const ARMOR_TYPE_BONUS: Record<string, Partial<Record<DamageType, number>>> = {
  none_armor: {},
  ALE: { slash: 1 }, // hide reduces rather than stops; thin blades still through
  APL: { bash: 1 }, // padding cushions smashing blows
  ARM: { bash: 2 }, // "absorbs most crushing blows very well"
  ASM: { slash: 2 }, // scales deflect slashes
  ACM: { bash: 2 }, // heavier well-designed ringmail — same profile amplified
  APM: { slash: 1, bash: 1, pierce: 1 }, // few unprotected spots — broad moderate resist
  APA: { slash: 2, bash: 1, pierce: 2 }, // strongest resist; shells still get smashed (bash lowest)
};

/**
 * Weapon-specific additive soak bonuses layered on the type baseline —
 * the additive conversion of the V24-F2 weapon × armor matrix (same canon
 * adjudication: light blades and the Mordant longspear bounce off plate;
 * dagger is poor at scale/chain but holds parity vs plate, which IS the
 * plate exception). Points ≈ 1 per 15% of former multiplicative penalty.
 */
export const WEAPON_ARMOR_SOAK_BONUS: Record<string, Partial<Record<string, number>>> = {
  dagger: { ASM: 2, ACM: 2 },
  epee: { APA: 1 },
  hatchet: { APA: 1 },
  short_sword: { APA: 1 },
  fist: { APA: 2 },
  long_spear: { APA: 2 },
  longsword: { APM: 1, APA: 1 },
};
