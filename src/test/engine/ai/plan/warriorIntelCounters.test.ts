/**
 * Attribute/encumbrance counters (3c, adjudicated 2026-12-01): per-warrior
 * dossier intel feeds plan adaptation — a heavily-armored opponent invites
 * outlast tactics (their endurance bleeds at 1.6-2×), a visibly powerful
 * ST-dominant opponent commands defensive respect. Counter-intel only fires
 * on a correct warrior-key match — intel about someone else never applies.
 */
import { describe, it, expect } from 'vitest';
import { aiPlanForWarrior } from '@/engine/ai/plan/coreGenerator';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';
import type { OpponentDossier } from '@/types/state.types';

const dossierWith = (intel: Record<string, unknown>): OpponentDossier =>
  ({
    lastSeenWeek: 5,
    knownStyles: [],
    estimatedThreat: 0.5,
    recordVs: { w: 0, l: 0, k: 0 },
    warriorIntel: intel,
  }) as OpponentDossier;

const baseArgs = () => ({
  w: makeComputedWarrior({}, FightingStyle.StrikingAttack, {}),
  personality: 'Pragmatic' as const,
  philosophy: 'Balanced' as const,
  now: 10,
});

describe('warrior-intel counters', () => {
  it('heavy-armor intel elevates AL — the outlast counter', () => {
    const heavy = aiPlanForWarrior({
      ...baseArgs(),
      opponentId: 'opp-w1' as never,
      dossier: dossierWith({
        'opp-w1': {
          style: 'TotalParry',
          topAttrs: ['ST'],
          encumbranceTier: 'HEAVY',
          lastSeenWeek: 5,
        },
      }),
    });
    const blind = aiPlanForWarrior({ ...baseArgs(), opponentId: 'opp-w1' as never });
    expect(heavy.AL).toBeGreaterThan(blind.AL);
  });

  it('ST-dominant intel elevates AL — respect for visible power', () => {
    const power = aiPlanForWarrior({
      ...baseArgs(),
      opponentId: 'opp-w1' as never,
      dossier: dossierWith({
        'opp-w1': {
          style: 'BashingAttack',
          topAttrs: ['ST', 'CN'],
          encumbranceTier: 'NONE',
          lastSeenWeek: 5,
        },
      }),
    });
    const blind = aiPlanForWarrior({ ...baseArgs(), opponentId: 'opp-w1' as never });
    expect(power.AL).toBeGreaterThan(blind.AL);
  });

  it('intel keyed to a DIFFERENT warrior never applies', () => {
    const wrongKey = aiPlanForWarrior({
      ...baseArgs(),
      opponentId: 'opp-w1' as never,
      dossier: dossierWith({
        'somebody-else': {
          style: 'TotalParry',
          topAttrs: ['ST'],
          encumbranceTier: 'HEAVY',
          lastSeenWeek: 5,
        },
      }),
    });
    const blind = aiPlanForWarrior({ ...baseArgs(), opponentId: 'opp-w1' as never });
    expect(wrongKey.AL).toBe(blind.AL);
    expect(wrongKey.OE).toBe(blind.OE);
  });
});
