/**
 * Hygiene — attribute total cap parity. The UI gated player training at
 * ATTRIBUTE_TOTAL_CAP = 80 while the engine trained everyone to TOTAL_CAP
 * = 120: the training card lied 40 points early, and measured world warriors
 * (AI-developed) reach 82–94 — a real player-vs-AI development handicap
 * hiding behind a duplicated constant. Both surfaces must read one source.
 */
import { describe, it, expect } from 'vitest';
import { ATTRIBUTE_TOTAL_CAP } from '@/constants/training/training';
import { TOTAL_CAP } from '@/engine/training/trainingGains';

describe('attribute total cap parity', () => {
  it('the UI cap and the engine cap are the same value from one source', () => {
    expect(ATTRIBUTE_TOTAL_CAP).toBe(TOTAL_CAP);
  });

  it('the cap is the engine truth (120), not the historical UI understatement', () => {
    expect(TOTAL_CAP).toBe(120);
  });
});
