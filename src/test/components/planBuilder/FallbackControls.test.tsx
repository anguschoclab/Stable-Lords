// @vitest-environment jsdom
/**
 * Item 5 — nested fallback behaviors: desperatePlan + decoyAxes.
 *
 * desperatePlan is the losing-fight bailout (engine triggers at hp<30% or
 * end<20%); decoyAxes is the deceptive opening (real axes hide until the
 * declared phase, then snap — the Duelmasters rope-a-dope). Both are
 * single-object nested structures; undefined means the behavior is off.
 * The editor must never write a half-object the engine reads as enabled.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import '@/test/_setup/setup';
import FallbackControls from '@/components/planBuilder/FallbackControls';
import { FightingStyle } from '@/types/shared.types';
import type { FightPlan } from '@/types/shared.types';

const basePlan: FightPlan = {
  style: FightingStyle.StrikingAttack,
  OE: 5,
  AL: 5,
  killDesire: 5,
} as FightPlan;

describe('FallbackControls — desperatePlan', () => {
  it('renders the desperate-plan toggle off when undefined', () => {
    render(<FallbackControls plan={basePlan} onPlanChange={vi.fn()} />);
    const sw = screen.getByRole('switch', { name: /desperate plan/i });
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });

  it('enabling writes a complete desperatePlan object', () => {
    const onPlanChange = vi.fn();
    render(<FallbackControls plan={basePlan} onPlanChange={onPlanChange} />);
    fireEvent.click(screen.getByRole('switch', { name: /desperate plan/i }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        desperatePlan: expect.objectContaining({
          OE: expect.any(Number),
          AL: expect.any(Number),
        }),
      })
    );
  });

  it('disabling clears desperatePlan to undefined', () => {
    const onPlanChange = vi.fn();
    render(
      <FallbackControls
        plan={{ ...basePlan, desperatePlan: { OE: 9, AL: 2 } }}
        onPlanChange={onPlanChange}
      />
    );
    fireEvent.click(screen.getByRole('switch', { name: /desperate plan/i }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({ desperatePlan: undefined })
    );
  });
});

describe('FallbackControls — decoyAxes', () => {
  it('enabling writes a complete decoyAxes object with a phase', () => {
    const onPlanChange = vi.fn();
    render(<FallbackControls plan={basePlan} onPlanChange={onPlanChange} />);
    fireEvent.click(screen.getByRole('switch', { name: /decoy/i }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        decoyAxes: expect.objectContaining({
          untilPhase: expect.stringMatching(/^(mid|late)$/),
          OE: expect.any(Number),
          AL: expect.any(Number),
        }),
      })
    );
  });

  it('reflects an enabled decoy with its untilPhase selection', () => {
    render(
      <FallbackControls
        plan={{ ...basePlan, decoyAxes: { untilPhase: 'late', OE: 2, AL: 8 } }}
        onPlanChange={vi.fn()}
      />
    );
    const late = screen.getByRole('button', { name: 'late' });
    expect(late).toHaveAttribute('aria-pressed', 'true');
  });

  it('switching untilPhase preserves the axes', () => {
    const onPlanChange = vi.fn();
    render(
      <FallbackControls
        plan={{ ...basePlan, decoyAxes: { untilPhase: 'mid', OE: 2, AL: 8 } }}
        onPlanChange={onPlanChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'late' }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({
        decoyAxes: expect.objectContaining({ untilPhase: 'late', OE: 2, AL: 8 }),
      })
    );
  });
});
