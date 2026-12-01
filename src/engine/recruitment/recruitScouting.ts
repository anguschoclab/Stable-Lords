/**
 * Recruit-potential scouting — deterministic partial-reveal of a recruit's
 * attribute *ceilings* (potential), distinct from opponent intel (see
 * `scouting.ts` which reveals current attributes of existing warriors).
 *
 * The Recruit page sells the report at the shared ScoutQuality tiers
 * (Basic/Detailed/Expert via `getScoutCost`): higher tiers reveal more
 * ceilings and with tighter variance — Basic ±5, Detailed ±3, Expert ±1 —
 * mirroring the opponent-scouting precision ladder and the tier mapping
 * rival intel uses. A fuzzed ceiling never dips below the recruit's
 * current attribute.
 *
 * Determinism is non-negotiable — scouting the same recruit at the same
 * tier in the same week must always yield the same reveal so save/load
 * doesn't spring surprises on the player.
 */
import type { AttributePotential } from '@/types/warrior.types';
import { SeededRNG } from '@/utils/random';
import { hashStr } from '@/utils/random';
import { ATTRIBUTE_KEYS, ATTRIBUTE_MAX, type Attributes } from '@/types/shared.types';
import { clamp } from '@/utils/math';
import { getScoutAttributeVariance, type ScoutQuality } from '@/engine/scouting/scouting';

type AttrKey = (typeof ATTRIBUTE_KEYS)[number];

/**
 * Defines the shape of potential scout report.
 */
export interface PotentialScoutReport {
  recruitId: string;
  week: number;
  /** Scout tier the report was purchased at — drives reveal count and variance. */
  quality: ScoutQuality;
  /** Subset of potential attributes revealed — keys not present are still hidden. */
  revealed: Partial<Record<AttrKey, number>>;
  /** Plain-language summary derived from the reveal; safe to render directly. */
  summary: string;
}

/** Ceilings revealed per scout tier — Basic reads one attribute, Expert three. */
const REVEAL_COUNT: Record<ScoutQuality, number> = { Basic: 1, Detailed: 2, Expert: 3 };

/**
 * Reveal a tier-scaled number of attribute ceilings from the recruit's
 * AttributePotential, fuzzed by the tier's attribute variance. Seed is
 * (week, recruitId) so repeat scouts at the same tier in the same week
 * match exactly.
 */
export function revealRecruitPotential(
  recruitId: string,
  week: number,
  potential: AttributePotential | undefined,
  quality: ScoutQuality,
  currentAttributes?: Attributes
): PotentialScoutReport {
  if (!potential) {
    return {
      recruitId,
      week,
      quality,
      revealed: {},
      summary: "Scouts couldn't get close enough for specifics.",
    };
  }

  const rng = new SeededRNG(week * 7919 + hashStr(recruitId));
  const count = REVEAL_COUNT[quality];
  const keys: AttrKey[] = [...ATTRIBUTE_KEYS];
  // Deterministic Fisher-Yates shuffle via the seeded rng.
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const keyJ = keys[j];
    const keyI = keys[i];
    if (keyJ === undefined || keyI === undefined) {
      throw new Error('Shuffle index out of bounds');
    }
    [keys[i], keys[j]] = [keyJ, keyI];
  }

  const variance = getScoutAttributeVariance(quality);
  const revealed: Partial<Record<AttrKey, number>> = {};
  for (const k of keys.slice(0, count)) {
    const jitter = Math.round((rng.next() * 2 - 1) * variance);
    const floor = currentAttributes?.[k] ?? 1;
    revealed[k] = clamp(potential[k] + jitter, floor, ATTRIBUTE_MAX);
  }

  // Headline is the strongest revealed attribute — gives the player an
  // at-a-glance read without forcing them to parse all three numbers.
  const sorted = Object.entries(revealed).sort((a, b) => (b[1] as number) - (a[1] as number));
  const top = sorted[0];
  const summary = top
    ? `Scouts confirm a ${top[0]} ceiling of ${top[1]}${sorted.length > 1 ? ` (+${sorted.length - 1} more noted)` : ''}.`
    : 'Scouts returned empty-handed.';

  return { recruitId, week, quality, revealed, summary };
}
