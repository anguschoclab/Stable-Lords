/**
 * Aimed Blow parry bypass — precision finds the seam in the shell itself.
 *
 * Plan item 7a: the canon counters work at stat parity (fixture AB vs TP 62%)
 * but invert in the world, where shells specialize PAR far beyond what
 * attackers train in ATT. `aimedBlowShellGapBonus` caps at +2 and feeds only
 * AB's OWN attack gate — it never weakens the parry. Canon: an aimed strike
 * is placed where the guard isn't — accuracy must degrade the shell's
 * effectiveness, scaling with the defensive gap it faces.
 *
 * These specs pin that an AB attacker penetrates a high-PAR shell at a
 * meaningfully higher rate than an identical non-AB attacker, and that the
 * penetration scales with the shell gap.
 */
import { describe, it, expect } from 'vitest';
import { resolveExchange } from '@/engine/combat/resolution/resolution';
import { makeResolutionContext, makeFighterState } from '@/test/_fixtures/factories';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';

/** High-PAR shell — the world-TP profile (deeply specialized defense). */
function makeShellD() {
  const plan = {
    style: FightingStyle.TotalParry,
    OE: 2,
    AL: 5,
  } as import('@/engine/combat/resolution/types').FighterState['activePlan'];
  return makeFighterState({
    label: 'D',
    style: FightingStyle.TotalParry,
    skills: { ATT: 3, PAR: 16, DEF: 8, INI: 4, RIP: 6, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Attacker with controlled skills in the given style. DF 13 (world-typical AB). */
function makeAttackerA(style: FightingStyle, att = 8) {
  const plan = {
    style,
    OE: 8,
    AL: 8,
  } as import('@/engine/combat/resolution/types').FighterState['activePlan'];
  return makeFighterState({
    style,
    attributes: { ST: 12, CN: 12, SZ: 12, WT: 12, WL: 12, SP: 12, DF: 13 },
    skills: { ATT: att, PAR: 5, DEF: 5, INI: 12, RIP: 4, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Fraction of exchanges where the attacker lands at least one HIT on the shell. */
function hitRate(style: FightingStyle, att = 8, exchanges = 150): number {
  let hits = 0;
  for (let seed = 1; seed <= exchanges; seed++) {
    const rng = new SeededRNG(seed * 733);
    const ctx = makeResolutionContext({ rng: () => rng.next() });
    const fA = makeAttackerA(style, att);
    const fD = makeShellD();
    const events = resolveExchange(ctx, fA, fD);
    if (events.some((e) => e.type === 'HIT' && e.actor === 'A')) hits++;
  }
  return hits / exchanges;
}

describe('AB parry bypass', () => {
  it('AB penetrates a high-PAR shell at a higher rate than an identical non-AB attacker', () => {
    const ab = hitRate(FightingStyle.AimedBlow);
    const st = hitRate(FightingStyle.StrikingAttack);
    // Same skills, same plan posture — the only difference is the style's
    // precision identity. A non-zero gap is the bypass existing at all.
    expect(ab - st).toBeGreaterThanOrEqual(0.08);
  });

  it('the bypass scales with the shell gap — wider gaps yield more penetration', () => {
    // ATT 8 vs PAR 16 is gap 8; ATT 12 vs PAR 16 is gap 4. The wider-gap
    // attacker should gain MORE from the bypass than the narrower-gap one.
    const abWide = hitRate(FightingStyle.AimedBlow, 8);
    const stWide = hitRate(FightingStyle.StrikingAttack, 8);
    const abNarrow = hitRate(FightingStyle.AimedBlow, 12);
    const stNarrow = hitRate(FightingStyle.StrikingAttack, 12);
    const wideBonus = abWide - stWide;
    const narrowBonus = abNarrow - stNarrow;
    expect(wideBonus).toBeGreaterThan(narrowBonus);
  });

  it('the bypass constant exists and exceeds the legacy +2 attack-gate cap', async () => {
    const { AB_SHELL_GAP_PARRY_BYPASS_MAX } = await import('@/constants/combat');
    expect(AB_SHELL_GAP_PARRY_BYPASS_MAX).toBeGreaterThan(2);
  });
});
