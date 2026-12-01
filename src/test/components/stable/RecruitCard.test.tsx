// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { PoolWarrior } from '@/engine/recruitment/recruitment';
import type { PotentialScoutReport } from '@/engine/recruitment/recruitScouting';
import { getScoutCost } from '@/engine/scouting/scouting';
import { makePoolWarrior as fixturePoolWarrior } from '@/test/_fixtures/factories';

vi.mock('@/components/ui/Surface', () => ({ ...__SHARED_MOCKS.uiSurface }));

vi.mock('@/components/ui/ImperialRing', () => ({ ...__SHARED_MOCKS.uiImperialRing }));

vi.mock('@/components/ui/WarriorBadges', () => ({
  StatBadge: ({ styleName }: { styleName: string }) => (
    <span data-testid="stat-badge">{styleName}</span>
  ),
}));

vi.mock('@/components/ui/badge', () => __SHARED_MOCKS.uiBadge);

vi.mock('@/components/ui/tooltip', () => ({ ...__SHARED_MOCKS.tooltip }));
vi.mock('@/components/avatar', () => ({
  AvatarForEntity: () => <div data-testid="recruit-avatar" />,
}));

import { RecruitCard } from '@/components/stable/RecruitCard';

function makePoolWarrior(overrides: Partial<PoolWarrior> = {}): PoolWarrior {
  return fixturePoolWarrior({
    id: 'pw1',
    name: 'TestRecruit',
    potential: { ST: 20, CN: 20, SZ: 10, WT: 20, WL: 20, SP: 20, DF: 20 },
    ...overrides,
  });
}

const baseProps = {
  canAfford: true,
  rosterFull: false,
  onRecruit: vi.fn(),
  onScout: vi.fn(),
  treasury: 1000,
  canAffordBonus: true,
};

describe('RecruitCard', () => {
  it('renders a small avatar for the recruit', () => {
    const { getByTestId } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted={false} />
    );
    expect(getByTestId('recruit-avatar')).toBeInTheDocument();
  });

  it('renders a priced scout button per quality tier when unscouted', () => {
    const { container } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted={false} />
    );
    for (const q of ['Basic', 'Detailed', 'Expert'] as const) {
      const btn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(q)
      );
      expect(btn, `${q} scout button`).toBeTruthy();
      expect(btn!.textContent).toContain(`${getScoutCost(q)}G`);
    }
  });

  it('disables all scout tier buttons when treasury cannot cover any tier', () => {
    const { container } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted={false} treasury={0} />
    );
    for (const q of ['Basic', 'Detailed', 'Expert'] as const) {
      const btn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(q)
      );
      expect(btn, `${q} scout button`).toBeDisabled();
    }
  });

  it('disables only the scout tiers the treasury cannot afford', () => {
    const affordable = getScoutCost('Basic');
    const { container } = render(
      <RecruitCard
        {...baseProps}
        warrior={makePoolWarrior()}
        isScouted={false}
        treasury={affordable}
      />
    );
    const basicBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Basic')
    );
    const expertBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Expert')
    );
    expect(basicBtn).not.toBeDisabled();
    expect(expertBtn).toBeDisabled();
  });

  it('does not render any potential grade letter (S/A/B/C/D) or POTENTIAL: label when unscouted', () => {
    const { container } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted={false} />
    );
    expect(container.textContent).not.toMatch(/POTENTIAL:\s*[SABCDE]/i);
  });

  it('does not render any potential grade letter or POTENTIAL: label when scouted', () => {
    const scoutReport: PotentialScoutReport = {
      recruitId: 'pw1',
      week: 1,
      quality: 'Detailed',
      revealed: { ST: 20, CN: 20 },
      summary: 'Scouts confirm a ST ceiling of 20 (+1 more noted).',
    };
    const { container } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted scoutReport={scoutReport} />
    );
    expect(container.textContent).not.toMatch(/POTENTIAL:\s*[SABCDE]/i);
  });

  it('renders scout report summary when scouted', () => {
    const scoutReport: PotentialScoutReport = {
      recruitId: 'pw1',
      week: 1,
      quality: 'Detailed',
      revealed: { ST: 20, CN: 20 },
      summary: 'Scouts confirm a ST ceiling of 20 (+1 more noted).',
    };
    const { container } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted scoutReport={scoutReport} />
    );
    expect(container.textContent).toContain('Scouts confirm a ST ceiling of 20');
  });

  it('renders revealed attribute ceilings when scouted', () => {
    const scoutReport: PotentialScoutReport = {
      recruitId: 'pw1',
      week: 1,
      quality: 'Expert',
      revealed: { ST: 22, WL: 18 },
      summary: 'Scouts confirm a ST ceiling of 22 (+1 more noted).',
    };
    const { container } = render(
      <RecruitCard {...baseProps} warrior={makePoolWarrior()} isScouted scoutReport={scoutReport} />
    );
    expect(container.textContent).toContain('ST');
    expect(container.textContent).toContain('22');
    expect(container.textContent).toContain('WL');
    expect(container.textContent).toContain('18');
  });

  it('renders Sign button and calls onRecruit with bonus=false', () => {
    const onRecruit = vi.fn();
    const { container } = render(
      <RecruitCard
        {...baseProps}
        onRecruit={onRecruit}
        warrior={makePoolWarrior()}
        isScouted={false}
      />
    );
    const signBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sign')
    );
    expect(signBtn).toBeTruthy();
    fireEvent.click(signBtn!);
    expect(onRecruit).toHaveBeenCalledWith(expect.any(Object), false);
  });

  it('renders + Bonus [50G] button and calls onRecruit with bonus=true', () => {
    const onRecruit = vi.fn();
    const { container } = render(
      <RecruitCard
        {...baseProps}
        onRecruit={onRecruit}
        warrior={makePoolWarrior()}
        isScouted={false}
      />
    );
    const bonusBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Bonus')
    );
    expect(bonusBtn).toBeTruthy();
    fireEvent.click(bonusBtn!);
    expect(onRecruit).toHaveBeenCalledWith(expect.any(Object), true);
  });

  it('calls onScout with the clicked tier quality', () => {
    const onScout = vi.fn();
    const { container } = render(
      <RecruitCard {...baseProps} onScout={onScout} warrior={makePoolWarrior()} isScouted={false} />
    );
    const expertBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Expert')
    );
    fireEvent.click(expertBtn!);
    expect(onScout).toHaveBeenCalledWith(expect.any(Object), 'Expert');
  });
});
