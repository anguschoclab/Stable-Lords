/**
 * Item 8 — reconcile canonTargeting against the measured matrix.
 *
 * The −3 threshold in boutAcceptance is a HARD AVOID: the AI refuses the
 * fight outright. Two canon-table cells hard-avoid in flat contradiction
 * of the measured fixture matrix (post-opposed-checks, 20k-fight lab):
 *
 *   LU→TP −3 "pure scum in Plate Armor!!! Avoid like the plague!" — but the
 *     canon quote is conditional on PLATE armor, and the measured generic
 *     cell has LU WINNING 54–45. The AI refuses fights it wins.
 *   AB→LU −3.5 "avoid like the plague" — but measured parity is 42%, a mild
 *     losing matchup, not a nemesis; the static matrix even rates it +2.
 *
 * Reconciliation principle (adjudicated divergence framing): the canon
 * caution is real but its severity belonged to equipment-conditioned
 * matchups the generic table can't express. Biases soften below the
 * hard-avoid threshold — caution without refusal — and the divergence is
 * registered in MEGAPLAN_BACKLOG §3.
 *
 * Negative space: TP→AB is a TRUE nemesis (measured AB wins 67%) — the
 * hard-avoid must survive there.
 */
import { describe, it, expect } from 'vitest';
import { canonTargetingBias } from '@/engine/ai/matchup/canonTargeting';
import { FightingStyle } from '@/types/shared.types';

const HARD_AVOID = -3;

describe('canonTargeting reconciliation (item 8)', () => {
  it('LU→TP does not hard-avoid — measured cell is LU-favored (54%)', () => {
    const bias = canonTargetingBias(FightingStyle.LungingAttack, FightingStyle.TotalParry, 20);
    expect(bias).toBeGreaterThan(HARD_AVOID);
    // Canon caution survives — the bias stays negative.
    expect(bias).toBeLessThan(0);
  });

  it('AB→LU does not hard-avoid — measured 42% is a mild loss, not a nemesis', () => {
    const bias = canonTargetingBias(FightingStyle.AimedBlow, FightingStyle.LungingAttack, 20);
    expect(bias).toBeGreaterThan(HARD_AVOID);
    expect(bias).toBeLessThan(0);
  });

  it('TP→AB keeps the hard-avoid — the true nemesis cell (measured AB 67%)', () => {
    const bias = canonTargetingBias(FightingStyle.TotalParry, FightingStyle.AimedBlow, 20);
    expect(bias).toBeLessThanOrEqual(HARD_AVOID);
  });
});
