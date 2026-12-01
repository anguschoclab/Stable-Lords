import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processTierProgression } from '@/engine/pipeline/core/tierProgression';
import type { GameState, RivalStableData } from '@/types/state.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import type { StableId } from '@/types/shared.types';
import { makeRival as fixtureRival } from '@/test/_fixtures/factories';

describe('TierProgression', () => {
  let mockState: GameState;
  let mockRng: IRNGService;

  beforeEach(() => {
    mockState = {
      season: 'Spring',
      week: 1,
      meta: { createdAt: new Date(0).toISOString() },
      rivals: [],
    } as unknown as GameState;

    mockRng = {
      uuid: vi.fn(() => 'mock-uuid'),
    } as unknown as IRNGService;
  });

  const createRival = (id: string, tier: RivalStableData['tier'], roster: any[]): RivalStableData =>
    fixtureRival({
      id: id as StableId,
      owner: { stableName: `Stable ${id}` },
      tier,
      roster: roster.map((w) => ({
        ...w,
        status: w.status || 'Active',
        career: w.career || { wins: 0, losses: 0, kills: 0, highestRank: 0 },
      })) as any[],
    } as any);

  it('should not process progression if season has not changed', () => {
    const impact = processTierProgression(mockState, 'Spring', 1, mockRng);
    expect(impact).toEqual({});
  });

  describe('Minor Tier Rules', () => {
    it('should promote to Established if wins >= 15, kills >= 2, and activeCount >= 5', () => {
      mockState.rivals = [
        createRival('r1', 'Minor', [
          { status: 'Active', career: { wins: 15, kills: 2, losses: 0, highestRank: 0 } },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r1' as StableId)?.tier).toBe('Established');
      expect(impact.newsletterItems?.[0]!.items[0]).toContain('risen to Established status');
    });

    it('should not promote if conditions are not met', () => {
      mockState.rivals = [
        createRival('r1', 'Minor', [
          { status: 'Active', career: { wins: 14, kills: 2, losses: 0, highestRank: 0 } }, // Insufficient wins
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
      expect(impact.newsletterItems).toBeUndefined();
    });
  });

  describe('Established Tier Rules', () => {
    it('should promote to Major if wins >= 30, kills >= 5, activeCount >= 7, fights > 0, and winRate >= 0.6', () => {
      mockState.rivals = [
        createRival('r2', 'Established', [
          { status: 'Active', career: { wins: 30, kills: 5, losses: 20, highestRank: 0 } }, // winRate = 30/50 = 0.6
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r2' as StableId)?.tier).toBe('Major');
      expect(impact.newsletterItems?.[0]!.items[0]).toContain('ascends to Major stable status');
    });

    it('should demote to Minor if activeCount < 3', () => {
      mockState.rivals = [
        createRival('r2', 'Established', [
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Retired' }, // Only 2 active
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r2' as StableId)?.tier).toBe('Minor');
      expect(impact.newsletterItems?.[0]!.items[0]).toContain('falls to Minor status');
    });

    it('should not change tier if neither condition is met', () => {
      mockState.rivals = [
        createRival('r2', 'Established', [
          { status: 'Active', career: { wins: 29, kills: 5, losses: 0, highestRank: 0 } }, // Almost promote
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });
  });

  describe('Major Tier Rules', () => {
    it('should demote to Established if activeCount < 4', () => {
      mockState.rivals = [
        createRival('r3', 'Major', [
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Dead' }, // Only 3 active
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r3' as StableId)?.tier).toBe('Established');
      expect(impact.newsletterItems?.[0]!.items[0]).toContain('downgraded to Established');
    });

    it('should stay Major if activeCount >= 4', () => {
      mockState.rivals = [
        createRival('r3', 'Major', [
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });
  });

  describe('Legendary Tier Rules', () => {
    it('should demote to Major when the active roster collapses below 5', () => {
      mockState.rivals = [
        createRival('r4', 'Legendary', [
          { status: 'Retired' }, // No active warriors left
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r4' as StableId)?.tier).toBe('Major');
      expect(impact.newsletterItems?.[0]!.items[0]).toContain('downgraded to Major');
    });

    it('should stay Legendary with a healthy active roster', () => {
      mockState.rivals = [
        createRival('r4', 'Legendary', [
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });
  });

  describe('Major → Legendary promotion', () => {
    const legendaryRoster = (over: Record<string, unknown> = {}) =>
      Array.from({ length: 10 }, () => ({
        status: 'Active',
        career: { wins: 8, kills: 1, losses: 3, highestRank: 0 }, // 80w/10k/10a, 8/11 ≈ 0.73 winrate
        ...over,
      }));

    it('should promote to Legendary when all thresholds are met', () => {
      mockState.rivals = [createRival('r5', 'Major', legendaryRoster())];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r5' as StableId)?.tier).toBe('Legendary');
      expect(impact.newsletterItems?.[0]!.items[0]).toContain('Legendary');
    });

    it('should not promote with fewer than 60 total wins', () => {
      mockState.rivals = [
        createRival(
          'r5',
          'Major',
          Array.from({ length: 10 }, () => ({
            status: 'Active',
            career: { wins: 5, kills: 1, losses: 2, highestRank: 0 }, // 50 wins total
          }))
        ),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });

    it('should not promote with fewer than 10 active warriors', () => {
      mockState.rivals = [
        createRival(
          'r5',
          'Major',
          Array.from({ length: 9 }, () => ({
            status: 'Active',
            career: { wins: 8, kills: 2, losses: 2, highestRank: 0 }, // 72w/18k but only 9 active
          }))
        ),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });

    it('should not promote when win rate falls below 0.65', () => {
      mockState.rivals = [
        createRival(
          'r5',
          'Major',
          Array.from({ length: 10 }, () => ({
            status: 'Active',
            career: { wins: 6, kills: 1, losses: 5, highestRank: 0 }, // 60w/10k/10a, 6/11 ≈ 0.55
          }))
        ),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });

    it('should not promote with fewer than 10 total kills', () => {
      mockState.rivals = [
        createRival(
          'r5',
          'Major',
          Array.from({ length: 10 }, () => ({
            status: 'Active',
            career: { wins: 8, kills: 0, losses: 3, highestRank: 0 }, // 80w/0k
          }))
        ),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.size).toBe(0);
    });
  });

  describe('Player tier evaluation', () => {
    const playerRoster = (count: number, career: Record<string, number>) =>
      Array.from({ length: count }, () => ({
        status: 'Active',
        career: { wins: 0, kills: 0, losses: 0, highestRank: 0, ...career },
      }));

    it('emits playerUpdate when the player roster meets Minor→Established', () => {
      mockState.player = { id: 'p1', stableName: 'Home Stable', tier: 'Minor' } as any;
      mockState.roster = playerRoster(5, { wins: 3, kills: 1 }) as any; // 15w/5k/5 active

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.playerUpdate?.tier).toBe('Established');
      expect(impact.newsletterItems?.[0]!.items.some((i) => i.includes('Home Stable'))).toBe(true);
    });

    it('demotes the player tier on roster collapse', () => {
      mockState.player = { id: 'p1', stableName: 'Home Stable', tier: 'Established' } as any;
      mockState.roster = playerRoster(2, { wins: 30, kills: 5 }) as any; // active 2 < 3

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.playerUpdate?.tier).toBe('Minor');
    });

    it('emits no playerUpdate when the player tier is unchanged', () => {
      mockState.player = { id: 'p1', stableName: 'Home Stable', tier: 'Minor' } as any;
      mockState.roster = playerRoster(5, { wins: 1, kills: 0 }) as any;

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.playerUpdate).toBeUndefined();
    });

    it('evaluates the player as Minor when tier is unset', () => {
      mockState.player = { id: 'p1', stableName: 'Home Stable' } as any;
      mockState.roster = playerRoster(5, { wins: 3, kills: 1 }) as any;

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.playerUpdate?.tier).toBe('Established');
    });

    it('skips player evaluation when no player exists', () => {
      mockState.player = undefined as any;
      mockState.roster = [] as any;

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.playerUpdate).toBeUndefined();
    });
  });

  describe('season wipe removal', () => {
    it('never emits a recruitPool write', () => {
      mockState.rivals = [
        createRival('r1', 'Minor', [
          { status: 'Active', career: { wins: 15, kills: 2, losses: 0, highestRank: 0 } },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect('recruitPool' in impact).toBe(false);
    });
  });

  describe('Edge Cases', () => {
    it('should default to Minor tier if rival has no tier', () => {
      mockState.rivals = [
        createRival('r_none', undefined as any, [
          { status: 'Active', career: { wins: 15, kills: 2, losses: 0, highestRank: 0 } },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
          { status: 'Active' },
        ]),
      ];

      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);
      expect(impact.rivalsUpdates?.get('r_none' as StableId)?.tier).toBe('Established');
    });

    it('should create an internal RNG service if none provided', () => {
      mockState.rivals = [createRival('r1', 'Established', [{ status: 'Active' }])];

      // No mock RNG provided
      const impact = processTierProgression(mockState, 'Summer', 1);

      expect(impact.rivalsUpdates?.get('r1' as StableId)?.tier).toBe('Minor');
      expect(impact.newsletterItems?.[0]!.id).toBeDefined();
    });

    it('should handle undefined rivals list safely', () => {
      mockState.rivals = undefined as any;
      const impact = processTierProgression(mockState, 'Summer', 1, mockRng);

      expect(impact.rivalsUpdates?.size).toBe(0);
      expect(impact.newsletterItems).toBeUndefined();
    });
  });
});
