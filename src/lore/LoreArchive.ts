/**
 * Lore Archive — persists fight summaries and Hall of Fights entries.
 */
import type { FightSummary, HallEntry } from '@/types/game';
import { handleLocalStorageQuotaError } from '@/utils/storage';

import { logger } from '@/utils/logger';

const KEY_FIGHTS = 'sl.lore.fights';
const KEY_HALL = 'sl.lore.hall';

function loadArray<T>(key: string): T[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveArray<T>(key: string, arr: T[]) {
  if (typeof localStorage === 'undefined') return;
  try {
    handleLocalStorageQuotaError(key, arr);
  } catch (error) {
    logger.error(`Failed to save ${key}`, error);
  }
}

/**
 * Lore archive.
 */
export const LoreArchive = {
  /**
   * Loads every persisted lore fight summary, returning an empty list when storage is unavailable or corrupt.
   */
  allFights(): FightSummary[] {
    return loadArray<FightSummary>(KEY_FIGHTS);
  },

  /**
   * Loads every Hall of Fights entry, returning an empty list when storage is unavailable or corrupt.
   */
  allHall(): HallEntry[] {
    return loadArray<HallEntry>(KEY_HALL);
  },

  /**
   * Records a significant fight, caps the archive at 500 entries, and strips transcripts outside the newest 20.
   */
  signalFight(f: FightSummary) {
    const fights = LoreArchive.allFights();
    fights.push(f);
    while (fights.length > 500) fights.shift();

    // Strip transcripts from older entries to save localstorage
    const cleaned = fights.map((fight, i, arr) => {
      if (arr.length - i > 20 && fight.transcript) {
        const { transcript: _transcript, ...rest } = fight;
        return rest as FightSummary;
      }
      return fight;
    });

    saveArray(KEY_FIGHTS, cleaned);
  },

  /**
   * Records or replaces the Fight of the Week hall entry for the given week.
   */
  markFightOfWeek(week: number, fightId: string) {
    const label = 'Fight of the Week';
    const hall = LoreArchive.allHall().filter((h) => !(h.label === label && h.week === week));
    hall.push({
      id: `hall-${week}-${label.replace(/ /g, '-')}` as import('@/types/shared.types').HallEntryId,
      week,
      label,
      fightId: fightId as import('@/types/shared.types').FightId,
    });
    saveArray(KEY_HALL, hall);
  },

  /**
   * Records or replaces the Fight of the Tournament hall entry for the given week.
   */
  markFightOfTournament(week: number, fightId: string) {
    const label = 'Fight of the Tournament';
    const hall = LoreArchive.allHall().filter((h) => !(h.label === label && h.week === week));
    hall.push({
      id: `hall-${week}-${label.replace(/ /g, '-')}` as import('@/types/shared.types').HallEntryId,
      week,
      label,
      fightId: fightId as import('@/types/shared.types').FightId,
    });
    saveArray(KEY_HALL, hall);
  },
};
