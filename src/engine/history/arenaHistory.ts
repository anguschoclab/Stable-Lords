/**
 * Arena history — persists fight summaries to localStorage.
 */
import type { FightSummary } from '@/types/combat.types';
import { FightSummarySchema } from '@/schemas/fightSchemas';
import { handleLocalStorageQuotaError } from '@/utils/storage';

import { logger } from '@/utils/logger';

const KEY = 'sl.arenaHistory';

function load(): FightSummary[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return FightSummarySchema.array().parse(parsed) as FightSummary[];
  } catch {
    return [];
  }
}

function save(arr: FightSummary[]) {
  if (typeof localStorage === 'undefined') return;
  try {
    handleLocalStorageQuotaError(KEY, arr);
  } catch (error) {
    logger.error('Failed to save arena history', error);
  }
}

/**
 * Arena history.
 */
export const ArenaHistory = {
  /**
   * Loads every persisted arena-history summary, returning an empty list when storage is unavailable or corrupt.
   */
  all(): FightSummary[] {
    return load();
  },

  /**
   * Appends a fight summary, caps the archive at 500 entries, and strips transcripts outside the newest 20.
   */
  append(summary: FightSummary) {
    const arr = load();
    arr.push(summary);
    while (arr.length > 500) arr.shift();

    const cleaned = arr.map((f, i, array) => {
      if (array.length - i > 20 && f.transcript) {
        const { transcript, ...rest } = f;
        return rest as FightSummary;
      }
      return f;
    });

    save(cleaned);
  },

  /**
   * Queries persisted summaries by week and/or exact warrior name parsed from the fight title.
   */
  query(opts: { week?: number; warriorName?: string } = {}): FightSummary[] {
    let arr = load();
    if (opts.week != null) arr = arr.filter((f) => f.week === opts.week);
    if (opts.warriorName) {
      arr = arr.filter((f) => {
        const base = f.title.split(' (')[0] ?? '';
        const names = base.split(' vs ');
        return names[0] === opts.warriorName || names[1] === opts.warriorName;
      });
    }
    return arr;
  },
};
