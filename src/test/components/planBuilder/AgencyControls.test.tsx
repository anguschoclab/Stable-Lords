// @vitest-environment jsdom
/**
 * Item 5 — player plan-field parity, flat-field surface.
 *
 * The engine consumes aggressionBias / openingMove / protect on every plan
 * (AI-authored plans carry them; the serialization ratchet proves they
 * persist) but the player editor exposed none of them — tactical levers
 * the AI holds and the player cannot touch. These specs pin the player-side
 * editing surface: render, reflect, and write.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import '@/test/_setup/setup';
import AgencyControls from '@/components/planBuilder/AgencyControls';
import { FightingStyle } from '@/types/shared.types';
import type { FightPlan } from '@/types/shared.types';

const basePlan: FightPlan = {
  style: FightingStyle.StrikingAttack,
  OE: 5,
  AL: 5,
  killDesire: 5,
} as FightPlan;

describe('AgencyControls (item 5 flat fields)', () => {
  it('renders the three control groups', () => {
    render(<AgencyControls plan={basePlan} onPlanChange={vi.fn()} />);
    expect(screen.getByText(/aggression bias/i)).toBeInTheDocument();
    expect(screen.getByText(/opening move/i)).toBeInTheDocument();
    expect(screen.getByText('Protect', { exact: true })).toBeInTheDocument();
  });

  it('reflects the current openingMove selection', () => {
    render(
      <AgencyControls plan={{ ...basePlan, openingMove: 'Aggressive' }} onPlanChange={vi.fn()} />
    );
    const btn = screen.getByRole('button', { name: 'Aggressive' });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  it('writes openingMove on click', () => {
    const onPlanChange = vi.fn();
    render(<AgencyControls plan={basePlan} onPlanChange={onPlanChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Safe' }));
    expect(onPlanChange).toHaveBeenCalledWith(expect.objectContaining({ openingMove: 'Safe' }));
  });

  it('writes protect on click', () => {
    const onPlanChange = vi.fn();
    render(<AgencyControls plan={basePlan} onPlanChange={onPlanChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Head' }));
    expect(onPlanChange).toHaveBeenCalledWith(expect.objectContaining({ protect: 'Head' }));
  });

  it('clearing protect returns the plan to undefined (engine default)', () => {
    const onPlanChange = vi.fn();
    render(<AgencyControls plan={{ ...basePlan, protect: 'Head' }} onPlanChange={onPlanChange} />);
    fireEvent.click(screen.getByRole('button', { name: /no protect/i }));
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({ protect: undefined })
    );
  });

  it('writes aggressionBias through the slider keyboard interaction', () => {
    const onPlanChange = vi.fn();
    render(<AgencyControls plan={basePlan} onPlanChange={onPlanChange} />);
    const thumb = screen.getByRole('slider', { name: /aggression bias/i });
    fireEvent.keyDown(thumb, { key: 'ArrowRight' });
    expect(onPlanChange).toHaveBeenCalledWith(
      expect.objectContaining({ aggressionBias: expect.any(Number) })
    );
  });

  it('reflects the current aggressionBias value', () => {
    render(<AgencyControls plan={{ ...basePlan, aggressionBias: 8 }} onPlanChange={vi.fn()} />);
    const thumb = screen.getByRole('slider', { name: /aggression bias/i });
    expect(thumb).toHaveAttribute('aria-valuenow', '8');
  });
});
