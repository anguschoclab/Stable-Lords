/**
 * Damage calculation and kill window computation.
 */

import {
  KILL_WINDOW,
  KILL_WINDOW_ENDURANCE,
  DEATH_ROLL,
  CLASS_VARIANCE,
  WEAPON_VARIANCE,
  type DiceBand,
} from '@/constants/combat';
import { LOCATION_DAMAGE_MULT, LOCATION_KILL_MULT, type HitLocation } from './hitLocation';
import { clamp } from '@/utils/math';

/** Args for the canon hit-damage roll — see computeHitDamage. */
export interface HitDamageArgs {
  /** Attacker strength — the canon additive damage base. */
  st: number;
  /** Effective damage class (1–9). Integer part selects the class dice band;
   *  fractional excess (house damage bonuses) adds as flat damage, so a +1
   *  bonus either bumps the band or lands as points — never vanishes. */
  damageClass: number;
  /** Weapon item id — selects the weapon dice band. Unarmed/unknown → 0. */
  weaponId?: string;
  location: HitLocation;
}

/** Uniform integer roll over an inclusive band — consumes one rng() call. */
function rollDiceBand(rng: () => number, band: DiceBand): number {
  const span = band.max - band.min + 1;
  return band.min + Math.min(Math.floor(rng() * span), span - 1);
}

/**
 * Rolled hit damage — Pagan literal canon model (V22-D3 / C15):
 * `damage = ST + class-variance + weapon-variance`, scaled by hit location,
 * bouncing at minimum 1. RNG consumption order is contractually fixed —
 * class-variance first, weapon-variance second, exactly two rolls per hit —
 * so seeded streams stay aligned whether or not the band is degenerate.
 */
export function computeHitDamage(rng: () => number, args: HitDamageArgs): number {
  const { st, damageClass, weaponId, location } = args;
  // Class is canon-capped 1–9; any excess over the cap (house damage bonuses
  // pushing past Unearthly) converts to flat points so bonuses never vanish.
  const vEff = Math.max(1, damageClass);
  const intClass = clamp(Math.floor(vEff), 1, 9);
  const flatBonus = vEff - intClass;
  const classRoll = rollDiceBand(rng, CLASS_VARIANCE[intClass] ?? { min: 0, max: 0 });
  const weaponBand = weaponId ? WEAPON_VARIANCE[weaponId] : undefined;
  const weaponRoll = rollDiceBand(rng, weaponBand ?? { min: 0, max: 0 });
  const locMult = LOCATION_DAMAGE_MULT[location] ?? 1.0;
  const raw = (st + classRoll + weaponRoll + flatBonus) * locMult;
  return Math.max(1, Math.round(raw));
}

interface CalculateKillWindowArgs {
  hpRatio: number;
  enduranceRatio: number;
  location: HitLocation;
  killDesire: number;
  phaseLevel: number;
  attOE?: number;
  attAL?: number;
  matchupBonus?: number;
  decSkill?: number;
  momentum?: number;
  specialtyBonus?: number;
  crowdKillBonus?: number;
  /** Attacker hidden bloodlust (−1..+1) — per-warrior lust for the kill. */
  bloodlust?: number;
  /** Attacker damage class (1–9). Canon: Good/Great (3–4) kill most reliably;
   *  Little/Normal can't wound to kill; Tremendous ends fights early (no add —
   *  its lower kill rate is emergent from KO'ing before intent procs). */
  damageClass?: number;
}

/** Kill-intent threshold for this hit — HP/endurance bands, KD, phase, momentum, bloodlust. Zero when momentum is negative. */
export function calculateKillWindow(args: CalculateKillWindowArgs): number {
  const { hpRatio, enduranceRatio, location, killDesire, phaseLevel } = args;
  const { attOE = 5, attAL = 5, matchupBonus = 0, decSkill = 10, momentum = 0 } = args;
  const { specialtyBonus = 0, crowdKillBonus = 0, bloodlust = 0, damageClass = 0 } = args;
  if (momentum < 0) return 0;
  const K = KILL_WINDOW;

  let threshold = K.BASE;

  if (hpRatio < K.HP_CRITICAL_RATIO) threshold += K.HP_CRITICAL_ADD;
  else if (hpRatio < K.HP_HURT_RATIO) threshold += K.HP_HURT_ADD;

  if (enduranceRatio < K.END_SPENT_RATIO) threshold += K.END_SPENT_ADD;
  else if (enduranceRatio < KILL_WINDOW_ENDURANCE) threshold += K.END_TIRED_ADD;
  else if (enduranceRatio < K.END_WINDED_RATIO) threshold += K.END_WINDED_ADD;

  const locMult = LOCATION_KILL_MULT[location] ?? 1.0;
  threshold *= locMult;

  threshold += (attOE + attAL - 10) * K.EFFORT_COEFF;
  threshold += matchupBonus * K.MATCHUP_COEFF;
  threshold += (killDesire - 5) * K.KILL_DESIRE_COEFF;
  threshold += (decSkill - 10) * K.DEC_COEFF;
  threshold += phaseLevel * K.PHASE_COEFF;

  if (momentum >= 3) threshold += K.MOMENTUM_FULL_ADD;
  else if (momentum >= 2) threshold += K.MOMENTUM_HIGH_ADD;

  threshold += specialtyBonus;
  threshold += crowdKillBonus;
  threshold += bloodlust * DEATH_ROLL.BLOODLUST_COEFF;
  if (damageClass === 3 || damageClass === 4) threshold += DEATH_ROLL.DAMAGE_SWEET_SPOT_ADD;
  else if (damageClass > 0 && damageClass <= 2) threshold += DEATH_ROLL.DAMAGE_LOW_PENALTY;

  return clamp(threshold, 0, K.CAP);
}
