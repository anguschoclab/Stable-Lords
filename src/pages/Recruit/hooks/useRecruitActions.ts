import { useState, useCallback } from 'react';
import { type GameStore } from '@/state/useGameStore';
// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import { type PoolWarrior } from '@/engine/recruitment/recruitment';
// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import {
  revealRecruitPotential,
  type PotentialScoutReport,
} from '@/engine/recruitment/recruitScouting';
// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import { getScoutCost } from '@/engine/scouting/scouting';
import type { FightingStyle, Attributes } from '@/types/game';
import type { ScoutQuality } from '@/types/shared.types';
import type { LedgerEntry } from '@/types/state.types';
import { toast } from 'sonner';
import { recruitFromPool } from './recruitActions/recruitSigning';
import { customCreate, refreshPool } from './recruitActions/recruitPoolOps';

/**
 * Player-supplied identity and build data for a custom-created recruit.
 */
export interface CustomCreateData {
  name: string;
  style: FightingStyle;
  attributes: Attributes;
  avatarSeed?: number;
  gender?: import('@/types/avatar.types').AvatarGender;
}

interface UseRecruitActionsParams {
  rosterFull: boolean;
  setState: (fn: (draft: GameStore) => void) => void;
  deductFunds: (amount: number, label: string, category: LedgerEntry['category']) => boolean;
  week: number;
  navigate: (opts: { to: string }) => void;
}

/** Charge `amount` through deductFunds, toasting `failMsg` when declined. */
function chargeOrToast(
  deductFunds: UseRecruitActionsParams['deductFunds'],
  amount: number,
  label: string,
  category: LedgerEntry['category'],
  failMsg: string
): boolean {
  if (deductFunds(amount, label, category)) return true;
  toast.error(failMsg);
  return false;
}

/** Recruit actions — sign, scout potential (Basic/Detailed/Expert), refresh pool, custom create — with scouting state. */
export function useRecruitActions({
  rosterFull,
  setState,
  deductFunds,
  week,
  navigate,
}: UseRecruitActionsParams) {
  const [scoutedIds, setScoutedIds] = useState<Set<string>>(new Set());
  const [scoutReports, setScoutReports] = useState<Record<string, PotentialScoutReport>>({});

  const handleRecruit = useCallback(
    (w: PoolWarrior, bonus: boolean = false) =>
      recruitFromPool({ rosterFull, setState, deductFunds }, w, bonus),
    [rosterFull, setState, deductFunds]
  );

  const handleScout = useCallback(
    (w: PoolWarrior, quality: ScoutQuality) => {
      const cost = getScoutCost(quality);
      if (
        !chargeOrToast(
          deductFunds,
          cost,
          `Scout Potential: ${w.name}`,
          'other',
          `Not enough gold to scout potential (need ${cost}g).`
        )
      )
        return;
      setScoutedIds((s) => new Set(s).add(w.id));
      const report = revealRecruitPotential(w.id, week, w.potential, quality, w.attributes);
      setScoutReports((prev) => ({ ...prev, [w.id]: report }));
      toast.success(`Scouted potential for ${w.name}! (-${cost}g)`);
    },
    [deductFunds, week]
  );

  const handleRefresh = useCallback(
    () => refreshPool({ setState, deductFunds }),
    [deductFunds, setState]
  );

  const handleCustomCreate = useCallback(
    (data: CustomCreateData) => customCreate({ rosterFull, setState, deductFunds, navigate }, data),
    [setState, navigate, rosterFull, deductFunds]
  );

  return {
    scoutedIds,
    scoutReports,
    handleRecruit,
    handleScout,
    handleRefresh,
    handleCustomCreate,
  };
}
