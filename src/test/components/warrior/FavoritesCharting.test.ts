// @vitest-environment jsdom
import { createElement } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { FavoritesCharting } from '@/components/warrior/favorites/FavoritesCharting';
import { makeWarrior } from '@/test/_fixtures/factories';
import type { Warrior } from '@/types/game';

/** Pins weapon-name resolution (WEAPONS.find → getItemById) and counts through the rendered chart. */
describe('FavoritesCharting', () => {
  function withFavorites(id: string, weaponId: string, over: Partial<Warrior> = {}): Warrior {
    return makeWarrior({
      id,
      favorites: {
        weaponId,
        rhythm: { oe: 8, al: 7 },
        discovered: { weapon: true, rhythm: true },
      },
      ...over,
    } as Partial<Warrior>);
  }

  function renderChart(warriors: Warrior[]) {
    return render(createElement(FavoritesCharting, { warriors }));
  }

  function rowFor(label: string): HTMLElement {
    const labelEl = screen.getByText(label);
    const row = labelEl.parentElement;
    expect(row).not.toBeNull();
    return row as HTMLElement;
  }

  it('resolves display names for known weapons and counts duplicates', () => {
    renderChart([
      withFavorites('w1', 'broadsword'),
      withFavorites('w2', 'broadsword'),
      withFavorites('w3', 'epee'),
    ]);

    expect(screen.getByText(/weapon affinity distribution/i)).toBeInTheDocument();
    expect(within(rowFor('Broadsword')).getByText('2')).toBeInTheDocument();
    expect(within(rowFor('Epée')).getByText('1')).toBeInTheDocument();
  });

  it('falls back to the raw id for unknown weapons', () => {
    renderChart([withFavorites('w1', 'not_a_weapon')]);
    expect(screen.getByText('not_a_weapon')).toBeInTheDocument();
  });

  it('excludes inactive warriors and undiscovered favorites', () => {
    renderChart([
      withFavorites('w1', 'broadsword', { status: 'Dead' as any }),
      makeWarrior({
        id: 'w2',
        favorites: {
          weaponId: 'mace',
          rhythm: { oe: 2, al: 2 },
          discovered: { weapon: false, rhythm: true },
        },
      } as Partial<Warrior>),
    ]);

    expect(screen.queryByText(/weapon affinity distribution/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Mace')).not.toBeInTheDocument();
    expect(screen.getByText(/rhythm bands/i)).toBeInTheDocument();
    expect(within(rowFor('Conservative / Patient')).getByText('1')).toBeInTheDocument();
  });
});
