/**
 * Fame-60 squeeze + player↔AI economy parity — plan items 3+4.
 *
 * Item 3: `computeFightEconomics` caps fame at FAME_PURSE_CAP=60 — fame past
 * 60 adds zero purse income while upkeep keeps growing linearly. The mid-game
 * squeeze: veteran warriors cost more every week but earn not one copper more.
 * Canon-economics fix: marginal purse per fame point must stay positive
 * through fame 100 (the veteran band where the squeeze bites).
 *
 * Item 4: prestige upkeep — the wealth-scaling equilibrating sink — exempts
 * the player (`isPlayer` early-return). AI treasuries equilibrate; the
 * player's compounds without bound, trivializing the late-game economy. The
 * validated plan mandates parity: same threshold, same rates. This spec
 * replaces the older exemption pin in `aiEconomySinks.test.ts` — the override
 * is deliberate plan-mandated design, not drift.
 *
 * Subsidy adjudication (item 4b): the league subsidy stays AI-only BY DESIGN —
 * the declared no-player-bailout non-goal. Pinned here as a deliberate
 * asymmetry so the adjudication is explicit rather than accidental.
 */
import { describe, it, expect } from 'vitest';
import { computeFightEconomics } from '@/constants/economy/economy';
import { computeWeeklyBreakdown } from '@/engine/economy';
import { AI_PRESTIGE_FREE_TREASURY } from '@/constants/ai';
import { makeWarrior } from '@/test/_fixtures/factories';

describe('fame-60 squeeze (item 3)', () => {
  it('marginal purse per fame point stays positive through fame 100', () => {
    for (let fame = 60; fame < 100; fame++) {
      const lo = computeFightEconomics({ fame, arenaTier: 1, won: true });
      const hi = computeFightEconomics({ fame: fame + 1, arenaTier: 1, won: true });
      expect(
        hi.purse + hi.winBonus - (lo.purse + lo.winBonus),
        `fame ${fame}→${fame + 1} marginal payout`
      ).toBeGreaterThan(0);
    }
  });
});

describe('player↔AI economy parity (item 4)', () => {
  const baseInput = {
    week: 10,
    roster: [makeWarrior()],
    fame: 0,
    weather: 'Clear' as const,
    arenaHistory: [],
    trainers: [],
    trainingAssignments: [],
  };
  const prestigeOf = (b: ReturnType<typeof computeWeeklyBreakdown>) =>
    b.expenses.find((e) => e.label.toLowerCase().includes('prestige'))?.amount ?? 0;

  it('player stable pays prestige upkeep above the same treasury threshold as AI', () => {
    const playerRich = computeWeeklyBreakdown({
      ...baseInput,
      isPlayer: true,
      treasury: AI_PRESTIGE_FREE_TREASURY * 5,
    });
    const aiRich = computeWeeklyBreakdown({
      ...baseInput,
      isPlayer: false,
      treasury: AI_PRESTIGE_FREE_TREASURY * 5,
    });
    expect(prestigeOf(playerRich)).toBeGreaterThan(0);
    expect(prestigeOf(playerRich)).toBe(prestigeOf(aiRich));
  });

  it('player below the free-treasury threshold pays no prestige upkeep', () => {
    const playerPoor = computeWeeklyBreakdown({
      ...baseInput,
      isPlayer: true,
      treasury: AI_PRESTIGE_FREE_TREASURY - 1,
    });
    expect(prestigeOf(playerPoor)).toBe(0);
  });

  it('league subsidy stays AI-only — adjudicated no-player-bailout design', () => {
    // Deliberate asymmetry per the declared non-goal: the player is never
    // bailed out. This pin makes the adjudication explicit — if parity is
    // ever extended here, it must be a conscious design reversal.
    const input = {
      ...baseInput,
      stipendScale: 1,
      roster: [makeWarrior(), makeWarrior(), makeWarrior()],
    };
    const ai = computeWeeklyBreakdown({ ...input, isPlayer: false });
    const player = computeWeeklyBreakdown({ ...input, isPlayer: true });
    const subsidyOf = (b: ReturnType<typeof computeWeeklyBreakdown>) =>
      b.income.find((i) => i.label === 'League subsidy')?.amount ?? 0;
    expect(subsidyOf(player)).toBe(0);
    expect(subsidyOf(ai)).toBeGreaterThanOrEqual(0);
  });
});
