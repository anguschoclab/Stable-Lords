import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PatronTokenService } from '@/engine/tokens/patronTokenService';
import type { GameState, InsightTokenType } from '@/types/state.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { pickFirst } from '@/test/_fixtures/rngStub';

describe('PatronTokenService', () => {
  let mockState: GameState;
  let mockRng: IRNGService;

  beforeEach(() => {
    vi.restoreAllMocks();

    mockRng = {
      uuid: vi.fn().mockImplementation((prefix) => (prefix ? `${prefix}-uuid` : 'mock-uuid')),
      pick: vi.fn().mockImplementation(pickFirst),
    } as unknown as IRNGService;

    mockState = {
      week: 10,
      insightTokens: [],
      newsletter: [],
      roster: [],
    } as unknown as GameState;
  });

  describe('awardToken (fresh state)', () => {
    it('awards a token when insightTokens is undefined', () => {
      const state = createFreshState('test-seed');
      state.insightTokens = undefined as any;
      state.newsletter = undefined as any;

      const newState = PatronTokenService.awardToken(state, 'Weapon', 'Grand Tournament');

      expect(newState.insightTokens).toBeDefined();
      expect(newState.insightTokens!.length).toBe(1);
      expect(newState.insightTokens![0]!.type).toBe('Weapon');
      expect(newState.insightTokens![0]!.detail).toBe('Awarded from Grand Tournament');
      expect(newState.newsletter).toBeDefined();
      expect(newState.newsletter!.length).toBe(1);
      expect(newState.newsletter![0]!.title).toBe('Patronage Awarded');
    });

    it('awards a token when insightTokens is already populated', () => {
      const state = createFreshState('test-seed');
      state.insightTokens = [
        {
          id: 'existing-id' as any,
          type: 'Rhythm',
          warriorId: '' as any,
          warriorName: 'Unassigned',
          detail: 'Old Token',
          discoveredWeek: 1,
        },
      ];

      const newState = PatronTokenService.awardToken(state, 'Style', 'Arena');

      expect(newState.insightTokens!.length).toBe(2);
      expect(newState.insightTokens![1]!.type).toBe('Style');
      expect(newState.insightTokens![1]!.detail).toBe('Awarded from Arena');
    });

    it('uses provided RNG service for token ID generation', () => {
      const state = createFreshState('test-seed');
      const rng = {
        uuid: vi.fn().mockReturnValue('mock-uuid'),
      } as unknown as IRNGService;

      const newState = PatronTokenService.awardToken(state, 'Attribute', 'Source', rng);

      expect(newState.insightTokens![0]!.id).toBe('mock-uuid');
      expect(newState.newsletter![0]!.id).toBe('mock-uuid');
    });
  });

  describe('awardToken (mock state)', () => {
    it('awards a token correctly using RNG', () => {
      const state = PatronTokenService.awardToken(
        mockState,
        'Attribute' as InsightTokenType,
        'Tourney',
        mockRng
      );

      expect(state.insightTokens).toHaveLength(1);
      expect(state.insightTokens![0]).toEqual({
        id: 'mock-uuid',
        type: 'Attribute',
        warriorId: '',
        warriorName: 'Unassigned',
        detail: 'Awarded from Tourney',
        discoveredWeek: 10,
      });

      expect(state.newsletter).toHaveLength(1);
      expect(state.newsletter![0]).toEqual(
        expect.objectContaining({
          id: 'mock-uuid',
          week: 10,
          title: 'Patronage Awarded',
          items: expect.arrayContaining([expect.stringContaining('Attribute')]),
        })
      );
    });

    it('awards a token correctly using fallback ID generation', () => {
      const state = PatronTokenService.awardToken(mockState, 'Weapon' as InsightTokenType, 'Event');

      expect(state.insightTokens).toHaveLength(1);
      expect(state.insightTokens![0]!.type).toBe('Weapon');
      expect(state.newsletter).toHaveLength(1);
    });

    it('handles undefined insightTokens and newsletter arrays', () => {
      const stateWithoutArrays = { week: 5 } as unknown as GameState;
      const state = PatronTokenService.awardToken(
        stateWithoutArrays,
        'Rhythm' as InsightTokenType,
        'Event',
        mockRng
      );

      expect(state.insightTokens).toHaveLength(1);
      expect(state.newsletter).toHaveLength(1);
    });

    it('should award a new token to the state and add a newsletter item', () => {
      const result = PatronTokenService.awardToken(
        mockState,
        'Weapon',
        'Grand Tournament',
        mockRng
      );

      expect(result.insightTokens?.length).toBe(1);
      expect(result.insightTokens?.[0]).toEqual({
        id: 'mock-uuid',
        type: 'Weapon',
        warriorId: '',
        warriorName: 'Unassigned',
        detail: 'Awarded from Grand Tournament',
        discoveredWeek: 10,
      });

      expect(result.newsletter?.length).toBe(1);
      expect(result.newsletter?.[0]!.title).toBe('Patronage Awarded');
      expect(result.newsletter?.[0]!.items[0]).toContain('Weapon');
      expect(result.newsletter?.[0]!.items[0]).toContain('Grand Tournament');
      expect(mockRng.uuid).toHaveBeenCalledTimes(2); // Once for token, once for newsletter
    });

    it('should handle undefined insightTokens and newsletter arrays', () => {
      const emptyState = { week: 5 } as GameState;
      const result = PatronTokenService.awardToken(emptyState, 'Style', 'Local Arena');

      expect(result.insightTokens?.length).toBe(1);
      expect(result.insightTokens?.[0]!.type).toBe('Style');
      expect(result.newsletter?.length).toBe(1);
    });
  });
});
