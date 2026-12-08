import { FightingStyle } from '@/types/shared.types';
import { SL_FLURRY_BYPASS_MAX, SL_FLURRY_BYPASS_INI_DIVISOR } from '@/constants/combat/combat';
import type { FighterState } from './types';

/**
 * Slashing flurry parry-bypass — canon conditional penetration channel.
 *
 * The slasher's multi-angle sequence cannot be tracked by even a master
 * guard: canon flavor is that the flurry OVERWHELMS the shield, distinct
 * from AB's precision (which finds the seam). Mechanism evidence (plan,
 * duopoly investigation): shells parry/dodge 45-55% of world attacks and
 * SL lands 1.45 hits/fight — the conversion bottleneck breaks the entire
 * flurry chain (streak payoffs can't activate without hits). AB is the
 * control case: the one intrinsic-bypass style is the one aggressive
 * style that beats shells in the world.
 *
 * Same surgical shape as the AB channel: conditional on the shell gap
 * (defender PAR exceeding attacker ATT) so parity defenses are untouched,
 * scaled by attacker craft, capped. Here the scaling stat is INI — the
 * flurry's overwhelming quality is tempo, and SL's INI floor guarantees
 * the channel is live in the world. Returns 0 for non-SL attackers.
 */
export function slashingFlurryBypass(att: FighterState, def: FighterState): number {
  if (att.style !== FightingStyle.SlashingAttack) return 0;
  const gap = def.skills.PAR - att.skills.ATT;
  if (gap <= 0) return 0;
  return Math.min(
    SL_FLURRY_BYPASS_MAX,
    Math.ceil((gap * att.skills.INI) / SL_FLURRY_BYPASS_INI_DIVISOR) // DOSE-PROBE doubled
  );
}
