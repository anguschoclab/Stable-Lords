import { FightingStyle, type Warrior, type FightPlan, type WarriorId } from '@/types/game';
import { makeComputedWarrior, makeFighterState } from '@/test/_fixtures/factories';
import { makeStatWarrior } from '@/test/_fixtures/statWarrior';

/** Build a computed-stats warrior for combat specs. */
export function makeWarrior(
  name: string,
  style: FightingStyle,
  attrs: Partial<Record<'ST' | 'CN' | 'SZ' | 'WT' | 'WL' | 'SP' | 'DF', number>> = {},
  overrides: Partial<Warrior> = {}
): Warrior {
  return makeComputedWarrior(attrs, style, {
    id: `test_${name}` as WarriorId,
    name,
    fame: 0,
    age: 20,
    ...overrides,
  });
}

/** Build a baseline fight plan (OE 7 / AL 6 / KD 5) for a style. */
export function makePlan(style: FightingStyle, overrides: Partial<FightPlan> = {}): FightPlan {
  return { style, OE: 7, AL: 6, killDesire: 5, target: 'Any', ...overrides };
}

/** Shorthand for a stat-table warrior of a style. */
export function mk(style: FightingStyle, id: string): Warrior {
  return makeStatWarrior(style, id);
}

/** PR defender who only dodges (AL 8, no defensive tactic) — riposte-window fixture. */
export function makeDodgerD(rip: number) {
  const plan = {
    style: FightingStyle.ParryRiposte,
    OE: 2,
    AL: 8,
  } as import('@/engine/combat/resolution/types').FighterState['activePlan'];
  return makeFighterState({
    label: 'D',
    style: FightingStyle.ParryRiposte,
    skills: { ATT: 5, PAR: 3, DEF: 18, INI: 3, RIP: rip, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Aggressive ST attacker for riposte-window fixtures. */
export function makeStrikerA() {
  const plan = {
    style: FightingStyle.StrikingAttack,
    OE: 8,
    AL: 8,
  } as import('@/engine/combat/resolution/types').FighterState['activePlan'];
  return makeFighterState({
    skills: { ATT: 12, PAR: 8, DEF: 8, INI: 14, RIP: 5, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Canonical passive-evaluation context factory — was copy-pasted across
 * mechanic specs (riposte/bypass/guard-break families); hoisted here so the
 * specs share one implementation. */
export function makePassiveCtx(opponentStyle: FightingStyle) {
  return {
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
  };
}
