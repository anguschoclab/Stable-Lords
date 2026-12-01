/**
 * Riposte attack check — a counter is still an attack, not an auto-hit.
 *
 * Plan item 7a (plan-9d365900c712131b): normal attacks pass two gates
 * (attacker ATT check, then defender PAR/DEF check), but ripostes skip the
 * first gate entirely — `executeRiposte` never invokes `performAttackCheck`.
 * The turtle's offense is guaranteed while the attacker's aimed shots are
 * doubly gated — the asymmetric core of the canon-counter inversion
 * (AB/BA vs TP inverted in the world). Canon: a counter is still an attack
 * and can miss; the riposter's RIP skill is the counter-attack craft.
 *
 * These specs pin that riposte hits are gated by the riposter's RIP skill:
 * high-RIP counters connect often, low-RIP counters frequently miss.
 */
import { describe, it, expect } from 'vitest';
import { executeRiposte } from '@/engine/combat/resolution/exchangeHelpers';
import { resolveEffectiveTactics } from '@/engine/combat/resolution/tactics';
import { getStylePassive } from '@/engine/stylePassives';
import { makeDodgerD, makeStrikerA } from './_helpers';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';
import type { CombatEvent } from '@/types/combat.types';

const passiveCtx = (opponentStyle: FightingStyle) => ({
  phase: 'OPENING' as const,
  exchange: 0,
  hitsLanded: 0,
  hitsTaken: 0,
  ripostes: 0,
  consecutiveHits: 0,
  hpRatio: 1,
  endRatio: 1,
  opponentStyle,
  totalFights: 0,
});

/** Run 200 seeded riposte executions; return the fraction that land a HIT. */
function hitRate(rip: number): number {
  let hits = 0;
  const N = 200;
  for (let seed = 1; seed <= N; seed++) {
    const rng = new SeededRNG(seed * 131);
    const fA = makeStrikerA();
    const fD = makeDodgerD(rip);
    const events: CombatEvent[] = [];
    executeRiposte({
      events,
      rng: () => rng.next(),
      attacker: fA,
      defender: fD,
      defTactics: resolveEffectiveTactics(fD.activePlan, 'opening'),
      defPassive: getStylePassive(fD.style, passiveCtx(fA.style)),
      attLabel: 'A',
      defLabel: 'D',
      weather: 'Clear',
    });
    if (events.some((e) => e.type === 'HIT')) hits++;
  }
  return hits / N;
}

describe('riposte attack check', () => {
  it('high-RIP counters connect at a high rate', () => {
    // RIP 15 with the d20 skillCheck model should connect the large majority
    // of the time (skill+mods vs d20).
    expect(hitRate(15)).toBeGreaterThan(0.55);
  });

  it('low-RIP counters miss far more often than high-RIP counters', () => {
    const low = hitRate(2);
    const high = hitRate(15);
    // The skill gate must separate the populations decisively — an auto-hit
    // riposte (rate 1.0 for both) fails this outright.
    expect(high - low).toBeGreaterThanOrEqual(0.3);
    expect(low).toBeLessThan(0.5);
  });

  it('a missed counter deals no damage and grants no momentum swing', () => {
    // Find a seed where RIP 2 misses, then assert no HIT/MOMENTUM events.
    let checked = 0;
    for (let seed = 1; seed <= 200 && checked < 3; seed++) {
      const rng = new SeededRNG(seed * 131);
      const fA = makeStrikerA();
      const fD = makeDodgerD(2);
      const events: CombatEvent[] = [];
      const hpBefore = fA.hp;
      executeRiposte({
        events,
        rng: () => rng.next(),
        attacker: fA,
        defender: fD,
        defTactics: resolveEffectiveTactics(fD.activePlan, 'opening'),
        defPassive: getStylePassive(fD.style, passiveCtx(fA.style)),
        attLabel: 'A',
        defLabel: 'D',
        weather: 'Clear',
      });
      const hit = events.some((e) => e.type === 'HIT');
      if (hit) continue;
      checked++;
      expect(fA.hp).toBe(hpBefore);
      expect(events.some((e) => e.type === 'MOMENTUM_SHIFT')).toBe(false);
    }
    // Sanity: the miss population must exist at RIP 2.
    expect(checked).toBeGreaterThan(0);
  });
});
