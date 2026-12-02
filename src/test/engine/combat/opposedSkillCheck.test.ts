/**
 * Opposed skill checks — the root structural fix for shell impenetrability.
 *
 * The architectural flaw (documented in the plan): a normal attack must pass
 * two independent d20 gates — attacker's ATT check, then defender's PAR/DEF
 * check — and the two never oppose each other. Attacker skill never subtracts
 * from defender skill anywhere. Combined with deep shell development, the
 * defense gate saturates and no attacker investment can ever crack it.
 *
 * Canon: parrying an attack IS a contest of skills — the defender's craft
 * opposed against the attacker's. A master attacker finds gaps a novice
 * cannot, even against the same shield.
 *
 * Surface: developed-gap builds (pass-3 naming rule) — a world-realistic
 * BA-profile attacker (eATT ~18) against a world-realistic compressed shell
 * (ePAR ~18). Before the fix, penetration is single-digit; after, the
 * attacker's craft must measurably open the shell.
 */
import { describe, it, expect } from 'vitest';
import { resolveExchange } from '@/engine/combat/resolution/resolution';
import { makeResolutionContext, makeFighterState } from '@/test/_fixtures/factories';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';

function makeShellD(par = 18) {
  const plan = { style: FightingStyle.TotalParry, OE: 2, AL: 5 } as never;
  return makeFighterState({
    label: 'D',
    style: FightingStyle.TotalParry,
    skills: { ATT: 6, PAR: par, DEF: 14, INI: 4, RIP: 10, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

function makeAttackerA(att: number) {
  const plan = { style: FightingStyle.BashingAttack, OE: 8, AL: 7 } as never;
  return makeFighterState({
    style: FightingStyle.BashingAttack,
    attributes: { ST: 16, CN: 12, SZ: 14, WT: 10, WL: 12, SP: 10, DF: 10 },
    skills: { ATT: att, PAR: 5, DEF: 8, INI: 12, RIP: 4, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Fraction of exchanges where the attacker lands a HIT on the shell. */
function hitRate(att: number, exchanges = 200): number {
  let hits = 0;
  for (let seed = 1; seed <= exchanges; seed++) {
    const rng = new SeededRNG(seed * 919);
    const ctx = makeResolutionContext({ rng: () => rng.next() });
    const fA = makeAttackerA(att);
    const fD = makeShellD();
    const events = resolveExchange(ctx, fA, fD);
    if (events.some((e) => e.type === 'HIT' && e.actor === 'A')) hits++;
  }
  return hits / exchanges;
}

describe('opposed skill checks', () => {
  it('a developed attacker penetrates the compressed shell at a meaningful rate', () => {
    // Developed-gap surface: eATT 18 vs ePAR 18. Pre-fix this read ~7-10%
    // (double-gate multiplication); post-fix the attacker's craft opposes
    // the shell directly. Floor chosen as crackable-but-hard: 20%.
    expect(hitRate(18)).toBeGreaterThanOrEqual(0.2);
  });

  it('penetration scales with attacker craft — masters open shells novices cannot', () => {
    // The opposition itself: the gap between master and novice penetration
    // must EXCEED what their own attack-gate difference alone produces.
    // (Both gates multiply; opposition adds a second skill-dependent term.)
    const master = hitRate(18);
    const novice = hitRate(8);
    // Floor calibrated to the landed coefficient (0.25): measured gap 11pp.
    // The regression this pins — opposition removed — collapses the gap to
    // ~1.5pp (measured pre-fix), so 0.08 catches it decisively while
    // tolerating seed noise at this sample size.
    expect(master - novice).toBeGreaterThanOrEqual(0.08);
  });
});
