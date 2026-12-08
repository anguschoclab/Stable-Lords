// @vitest-environment jsdom
/**
 * Multi-week meta window — plan item 6c-window.
 *
 * The 20-bout tail is a fraction of one week's arena action, so the meta
 * the AI perceives is noise-dominated: a pair of upsets swings drift by
 * points, and the adaptation/draft/plan layers (items 6a/6b) react to
 * noise as if it were signal. The validated plan calls for a rolling
 * N-week window: week-bounded accumulation, so the sample scales with
 * actual arena volume and transients smooth out.
 *
 * These specs pin that the week-windowed computation (a) includes fights
 * from the last N weeks regardless of bout count, (b) excludes older
 * fights, and (c) is noise-smoother than the 20-bout tail on the same
 * history.
 */
import { describe, it, expect } from 'vitest';
import { computeMetaDrift, computeMetaDriftByWeeks } from '@/engine/analytics/metaDrift';
import { FightingStyle, type FightSummary, type FightId, type WarriorId } from '@/types/game';

let seq = 0;
function makeFight(
  week: number,
  winnerStyle: FightingStyle,
  loserStyle: FightingStyle
): FightSummary {
  seq++;
  return {
    id: `f${seq}` as FightId,
    week,
    title: 'Test Fight',
    winner: 'A',
    by: 'KO',
    warriorIdA: 'w1' as WarriorId,
    warriorIdD: 'w2' as WarriorId,
    styleA: winnerStyle,
    styleD: loserStyle,
    createdAt: new Date().toISOString(),
  };
}

describe('computeMetaDriftByWeeks (item 6c-window)', () => {
  it('includes all fights inside the N-week window regardless of bout count', () => {
    // 30 ST wins in week 9 — more than the old 20-bout tail would hold.
    const history: FightSummary[] = [];
    for (let i = 0; i < 30; i++)
      history.push(makeFight(9, FightingStyle.StrikingAttack, FightingStyle.AimedBlow));
    const meta = computeMetaDriftByWeeks(history, 10, 2);
    expect(meta[FightingStyle.StrikingAttack]).toBe(10);
    expect(meta[FightingStyle.AimedBlow]).toBe(-10);
  });

  it('excludes fights older than the window', () => {
    const history: FightSummary[] = [];
    // Ancient history: SL dominant in weeks 1-3.
    for (let i = 0; i < 10; i++)
      history.push(makeFight(1, FightingStyle.SlashingAttack, FightingStyle.AimedBlow));
    // Recent: ST dominant in week 9.
    for (let i = 0; i < 10; i++)
      history.push(makeFight(9, FightingStyle.StrikingAttack, FightingStyle.AimedBlow));
    const meta = computeMetaDriftByWeeks(history, 10, 2);
    // SL's ancient dominance must not appear in a 2-week window.
    expect(meta[FightingStyle.SlashingAttack]).toBe(0);
    expect(meta[FightingStyle.StrikingAttack]).toBeGreaterThan(0);
  });

  it('smooths transient noise relative to the 20-bout tail', () => {
    // A long steady diet of ST parity, then a burst of 6 fluke ST wins.
    const history: FightSummary[] = [];
    // Parity trades inside the window (weeks 8-9), then the fluke burst.
    for (let i = 0; i < 40; i++) {
      history.push(makeFight(8, FightingStyle.StrikingAttack, FightingStyle.AimedBlow));
      history.push(makeFight(8, FightingStyle.AimedBlow, FightingStyle.StrikingAttack));
    }
    for (let i = 0; i < 6; i++)
      history.push(makeFight(9, FightingStyle.StrikingAttack, FightingStyle.AimedBlow));
    const tail = computeMetaDrift(history, 20);
    const weeks = computeMetaDriftByWeeks(history, 10, 3);
    // The tail overweights the fluke burst; the week window keeps the
    // larger parity sample in view, so its ST drift is smaller in magnitude.
    expect(Math.abs(weeks[FightingStyle.StrikingAttack])).toBeLessThan(
      Math.abs(tail[FightingStyle.StrikingAttack])
    );
  });
});
