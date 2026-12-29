/**
 * Owner competence changes what the AI does — asserted at the decision sites.
 *
 * These replace the world-sim "Masters out-earn Novices" treasury ratio, which
 * did not measure competence (see worldCompetence.integration.slow.test.ts).
 */
import { describe, it, expect } from 'vitest';
import { checkBudget } from '@/engine/ai/workers/budgetWorker';
import { evaluateBoutOffer } from '@/engine/ai/workers/competitionWorker/boutAcceptance';
import { aiPlanForWarrior } from '@/engine/ai/plan/coreGenerator';
import { buildFightForecast } from '@/engine/narrative/fightForecast';
import { makeWarrior, makeBoutOffer, makePragmaticRival } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';
import type { RivalStableData } from '@/types/state.types';
import type { OwnerCompetence } from '@/types/state/owner';

function rival(
  competence: OwnerCompetence,
  overrides: Partial<RivalStableData> = {},
  personality: RivalStableData['owner']['personality'] = 'Pragmatic'
): RivalStableData {
  const base = makePragmaticRival(overrides);
  return { ...base, owner: { ...base.owner, personality, competence } };
}

const fighter = (style: FightingStyle) =>
  makeWarrior({
    style,
    attributes: { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 },
  });

describe('competence changes AI behaviour', () => {
  it('a Novice spends into a cash buffer that a Master protects', () => {
    const buy = (tier: OwnerCompetence) =>
      checkBudget(rival(tier, { treasury: 1000, roster: [] }), 720, 'ROSTER').isAffordable;

    expect(buy('Novice')).toBe(true);
    expect(buy('Master')).toBe(false);
  });

  it('a Novice books a bad style matchup that a Master ducks', () => {
    // A matchup the forecast rates as clearly, but not hopelessly, bad.
    const pairs = Object.values(FightingStyle).flatMap((a) =>
      Object.values(FightingStyle).map((b) => [fighter(a), fighter(b)] as const)
    );
    const pair = pairs.find(([a, b]) =>
      [-2, -3].includes(buildFightForecast(a, b).styleMatchup.edge)
    );
    expect(pair).toBeDefined();
    const [mine, opponent] = pair!;

    const answer = (tier: OwnerCompetence) => {
      const explain: { reason?: string } = {};
      const verdict = evaluateBoutOffer({
        offer: makeBoutOffer({ purse: 400 }),
        rival: rival(tier, { treasury: 2000 }, 'Methodical'),
        warrior: mine,
        opponent,
        currentWeek: 3,
        explain,
      });
      return { verdict, reason: explain.reason };
    };

    const master = answer('Master');
    const novice = answer('Novice');
    expect(master.verdict).toBe('Declined');
    expect(novice.verdict).not.toBe('Declined');
  });

  it('a Master authors a denser adaptive plan than a Novice for the same fighter', () => {
    const conditions = (competence: OwnerCompetence) =>
      aiPlanForWarrior({
        w: fighter(FightingStyle.LungingAttack),
        personality: 'Aggressive',
        philosophy: 'Expansionist',
        intent: 'VENDETTA',
        competence,
      }).conditions?.length ?? 0;

    expect(conditions('Master')).toBeGreaterThan(conditions('Novice'));
  });
});
