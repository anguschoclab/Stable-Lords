// @vitest-environment jsdom
/**
 * Item 5 — phaseShiftOn, the last parity field and the only array-shaped
 * one. Each declaration: at a phase boundary, IF the momentum/HP read
 * holds, the axes shift for the rest of that phase — reactive adaptation,
 * the most distinctly Duelmasters lever of the six. Undefined/empty means
 * no shifts; the editor must support add, edit-in-place, and remove
 * without ever writing malformed rows.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import '@/test/_setup/setup';
import PhaseShiftEditor from '@/components/planBuilder/PhaseShiftEditor';
import { FightingStyle } from '@/types/shared.types';
import type { FightPlan } from '@/types/shared.types';

const basePlan: FightPlan = {
  style: FightingStyle.StrikingAttack,
  OE: 5,
  AL: 5,
  killDesire: 5,
} as FightPlan;

const oneShift = {
  at: 'late' as const,
  when: 'MOMENTUM_BEHIND' as const,
  OE: 8,
  AL: 3,
};

describe('PhaseShiftEditor (item 5 final field)', () => {
  it('renders an empty state with an add control when no shifts exist', () => {
    render(<PhaseShiftEditor plan={basePlan} onPlanChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /add shift/i })).toBeInTheDocument();
  });

  it('add appends a complete well-formed declaration', () => {
    const onPlanChange = vi.fn();
    render(<PhaseShiftEditor plan={basePlan} onPlanChange={onPlanChange} />);
    fireEvent.click(screen.getByRole('button', { name: /add shift/i }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        phaseShiftOn: [
          expect.objectContaining({
            at: expect.stringMatching(/^(mid|late)$/),
            when: expect.stringMatching(/^(MOMENTUM|HP)_(BEHIND|AHEAD)$/),
            OE: expect.any(Number),
            AL: expect.any(Number),
          }),
        ],
      })
    );
  });

  it('remove drops the row — and the last removal clears to undefined', () => {
    const onPlanChange = vi.fn();
    render(
      <PhaseShiftEditor
        plan={{ ...basePlan, phaseShiftOn: [oneShift] }}
        onPlanChange={onPlanChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /remove shift/i }));
    expect(onPlanChange).toHaveBeenCalledWith(expect.objectContaining({ phaseShiftOn: undefined }));
  });

  it('switching the when-read preserves the rest of the row', () => {
    const onPlanChange = vi.fn();
    render(
      <PhaseShiftEditor
        plan={{ ...basePlan, phaseShiftOn: [oneShift] }}
        onPlanChange={onPlanChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /hp behind/i }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        phaseShiftOn: [expect.objectContaining({ when: 'HP_BEHIND', OE: 8, AL: 3, at: 'late' })],
      })
    );
  });

  it('switching the phase boundary preserves the rest of the row', () => {
    const onPlanChange = vi.fn();
    render(
      <PhaseShiftEditor
        plan={{ ...basePlan, phaseShiftOn: [oneShift] }}
        onPlanChange={onPlanChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'mid' }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        phaseShiftOn: [expect.objectContaining({ at: 'mid', when: 'MOMENTUM_BEHIND' })],
      })
    );
  });

  it('multiple rows edit independently', () => {
    const two = [oneShift, { at: 'mid' as const, when: 'HP_AHEAD' as const, OE: 3, AL: 7 }];
    const onPlanChange = vi.fn();
    render(
      <PhaseShiftEditor plan={{ ...basePlan, phaseShiftOn: two }} onPlanChange={onPlanChange} />
    );
    const removeButtons = screen.getAllByRole('button', { name: /remove shift/i });
    expect(removeButtons).toHaveLength(2);
    fireEvent.click(removeButtons[0]!);
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        phaseShiftOn: [expect.objectContaining({ at: 'mid', when: 'HP_AHEAD' })],
      })
    );
  });
});
