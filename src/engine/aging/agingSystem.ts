/**
 * Aging System — warriors age each week and may face forced retirement at old age.
 *
 * - Warriors age +1 year every 52 weeks (1 game year)
 * - At age 26+, each SEASON boundary brings a growing chance of forced
 *   retirement (seasonal accrual — warriors always complete a season)
 * - At age 32, forced retirement is guaranteed
 * - Aging penalties apply to SP and DF after age 25
 */
import type { GameState, RivalStableData } from '@/types/state.types';
import type { Warrior, WarriorStatus } from '@/types/warrior.types';
import type { WarriorId, StableId } from '@/types/shared.types';
import { computeWarriorStats } from '../warrior/skillCalc';
import { type StateImpact } from '../impacts';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { updateEntityInList } from '@/utils/stateUtils';
import { AGING_PENALTY_START } from '@/constants/combat/combat';
import { WARRIOR_AGING } from '@/constants/aging';
import { WEEKS_PER_YEAR, WEEKS_PER_SEASON } from '@/constants/core/core';
import { retireWithHonors } from '@/engine/warrior/retirement';
import { isActive } from '@/engine/warrior/warriorStatus';
import { warriorDisplayName } from '@/utils/warriorDisplay';
import {
  isLegacyFounderCaliber,
  buildLegacyFounderQueueEntry,
  collectCrownedWarriorIds,
} from '@/engine/ai/legacyFounder';
import { LEGACY_FOUND_CHANCE } from '@/constants/world';
import { groupBy } from '@/utils/collections';

// Retirement window tuned 2026-04 against measured ~17 bouts/warrior/year and
// ~6% per-bout kill rate (lifespan ~0.7y in calendar terms even after lethality
// halving). Pulling MIN to 26 / MAX to 32 lets a 5-7 calendar-year career
// reach the retirement curve, restoring the generational turnover that the
// 25-year stress test was missing entirely.
const FORCED_RETIRE_MIN = WARRIOR_AGING.FORCED_RETIREMENT_MIN;
const FORCED_RETIRE_MAX = WARRIOR_AGING.FORCED_RETIREMENT_MAX;
const PENALTY_INTERVAL = WARRIOR_AGING.PENALTY_INTERVAL;

interface AgingResult {
  retired: boolean;
  retiredObj?: Warrior;
  update?: Partial<Warrior>;
  ageEvent?: string;
}

/**
 * Apply age tick and SP/DF penalty for a single warrior.
 */
export function applyAgePenalty(
  w: Warrior,
  isAgeTick: boolean,
  isPlayer: boolean
): { currentAge: number; update: Partial<Warrior>; ageEvent?: string } {
  let currentAge = w.age ?? 18;
  const update: Partial<Warrior> = {};
  let ageEvent: string | undefined;

  if (isAgeTick) {
    currentAge += 1;
    update.age = currentAge;

    if (currentAge > AGING_PENALTY_START) {
      const penalty = Math.floor((currentAge - AGING_PENALTY_START) / PENALTY_INTERVAL);
      if (penalty > 0) {
        const newAttrs = {
          ...w.attributes,
          SP: Math.max(3, w.attributes.SP - penalty),
          DF: Math.max(3, w.attributes.DF - penalty),
        };
        const { baseSkills, derivedStats } = computeWarriorStats(newAttrs, w.style);
        Object.assign(update, { attributes: newAttrs, baseSkills, derivedStats });
        if (isPlayer) {
          ageEvent = `${warriorDisplayName(w)} shows signs of aging (SP/DF declining).`;
        }
      }
    }
  }

  return { currentAge, update, ageEvent };
}

/**
 * Check whether a warrior should be forcibly retired based on age and RNG.
 *
 * Reigning champions defer the probabilistic window — the crown keeps them
 * fighting (mirroring the seasonal-churn deferral in
 * seasonalRetirementService). The hard cap at FORCED_RETIRE_MAX still
 * applies: the body gives out even under a crown.
 */
export function checkForcedRetirement(
  currentAge: number,
  isPlayer: boolean,
  rng: IRNGService,
  warriorName: string,
  {
    isChampion = false,
    isSeasonBoundary = false,
  }: { isChampion?: boolean; isSeasonBoundary?: boolean } = {}
): { retired: boolean; ageEvent?: string } {
  if (currentAge >= FORCED_RETIRE_MAX) {
    return {
      retired: true,
      ageEvent: isPlayer
        ? `${warriorName} (age ${currentAge}) has been forced to retire — too old to fight.`
        : undefined,
    };
  }

  // Seasonal accrual (item 10a): the probabilistic roll exists only at
  // season boundaries — warriors always complete a season once it starts,
  // careers end between seasons. The seasonal hazard preserves the tuned
  // annualized curve exactly: one roll at 1 − (1 − h_week)^13 reproduces
  // the survival the weekly compounding produced. Off-boundary the draw
  // is skipped entirely — zero RNG consumption, so non-boundary weeks are
  // determinism-neutral for aging.
  if (currentAge >= FORCED_RETIRE_MIN && !isChampion && isSeasonBoundary) {
    const weeklyHazard =
      ((currentAge - FORCED_RETIRE_MIN) / (FORCED_RETIRE_MAX - FORCED_RETIRE_MIN)) *
      WARRIOR_AGING.WEEKLY_HAZARD_MAX;
    const retireChance = 1 - Math.pow(1 - weeklyHazard, WEEKS_PER_SEASON);
    if (rng.next() < retireChance) {
      return {
        retired: true,
        ageEvent: isPlayer
          ? `${warriorName} (age ${currentAge}) has decided to hang up the blade.`
          : undefined,
      };
    }
  }

  return { retired: false };
}

/**
 * Construct a retired warrior object from an active warrior.
 */
export function buildRetiredWarrior(w: Warrior, currentAge: number, week: number): Warrior {
  return {
    ...w,
    age: currentAge,
    status: 'Retired' as WarriorStatus,
    retiredWeek: week,
  };
}

interface ProcessWarriorAgingArgs {
  w: Warrior;
  isPlayer: boolean;
  _rivalId: string | undefined;
  state: GameState;
  rng: IRNGService;
  isAgeTick: boolean;
  isChampion?: boolean;
  isSeasonBoundary?: boolean;
}

/**
 * Process aging and forced retirement check for a single warrior.
 */
function processWarriorAging(args: ProcessWarriorAgingArgs): AgingResult {
  const { w, isPlayer, state, rng } = args;
  const { isAgeTick, isChampion = false, isSeasonBoundary = false } = args;
  const { currentAge, update, ageEvent: penaltyEvent } = applyAgePenalty(w, isAgeTick, isPlayer);
  const { retired, ageEvent: retireEvent } = checkForcedRetirement(
    currentAge,
    isPlayer,
    rng,
    w.name,
    { isChampion, isSeasonBoundary }
  );

  if (retired) {
    const retiredObj = retireWithHonors(w, state.week, currentAge);
    return { retired: true, retiredObj, ageEvent: retireEvent ?? penaltyEvent };
  }

  // Twilight warning (item 10): the exact age-tick that carries a warrior
  // across FORCED_RETIREMENT_MIN fires once per lifetime — the exit stays
  // probabilistic, but it never again arrives unannounced. The hazard at
  // MIN itself is zero, so the warning always precedes any possible exit.
  const twilightEvent =
    isAgeTick && currentAge === FORCED_RETIRE_MIN && isPlayer
      ? `${warriorDisplayName(w)} (age ${currentAge}) enters the twilight of a career — retirement could come when the season turns.`
      : undefined;

  return {
    retired: false,
    update: Object.keys(update).length > 0 ? update : undefined,
    ageEvent: penaltyEvent ?? twilightEvent,
  };
}

/** Remove retired rival-owned warriors from their rosters via rivalsUpdates. */
function removeRetiredFromRivalRosters(
  state: GameState,
  retiredWarriors: Warrior[],
  rivalsUpdates: Map<StableId, Partial<RivalStableData>>
): void {
  // Group retirees by owning stable so each rival roster is filtered once.
  const retiredByStable = groupBy(
    retiredWarriors.filter((rw) => rw.stableId && rw.stableId !== state.player.id),
    (rw) => rw.stableId as string
  );
  for (const [stableId, retirees] of retiredByStable) {
    const rivalId = stableId as unknown as StableId;
    const currentRival = state.rivalMap?.get(rivalId);
    if (!currentRival) continue;
    const retiredIds = new Set(retirees.map((rw) => rw.id));
    const rUpdate = rivalsUpdates.get(rivalId) || { roster: [...currentRival.roster] };
    if (rUpdate.roster) {
      rUpdate.roster = rUpdate.roster.filter((w) => !retiredIds.has(w.id));
    }
    rivalsUpdates.set(rivalId, rUpdate);
  }
}

/** Route a per-warrior aging update onto its rival stable's roster delta. */
function routeRivalAgingUpdate(
  state: GameState,
  rivalId: StableId,
  warriorId: WarriorId,
  update: Partial<Warrior>,
  rivalsUpdates: Map<StableId, Partial<RivalStableData>>
): void {
  const rival = state.rivalMap?.get(rivalId);
  if (!rival) return;
  const rUpdate = rivalsUpdates.get(rivalId) || { roster: [...rival.roster] };
  if (rUpdate.roster) {
    rUpdate.roster = updateEntityInList(rUpdate.roster, warriorId, (rw) => ({ ...rw, ...update }));
  }
  rivalsUpdates.set(rivalId, rUpdate);
}

/**
 * Compute the aging impact of the current week.
 *
 * @param state - The current game state
 * @param rng - RNG service for retirement checks
 * @returns The state impact containing roster updates and retirement events
 */
/** Enumerates every agable warrior plus the retirement-context id sets. */
function collectAgingCandidates(state: GameState): {
  allWarriors: { w: Warrior; isPlayer: boolean; rivalId?: string }[];
  isAgeTick: boolean;
  championIds: Set<WarriorId>;
  crownedIds: ReturnType<typeof collectCrownedWarriorIds>;
} {
  const allWarriors: { w: Warrior; isPlayer: boolean; rivalId?: string }[] = [];
  state.roster.forEach((w) => allWarriors.push({ w, isPlayer: true }));
  state.rivals.forEach((r) =>
    r.roster.forEach((w) => allWarriors.push({ w, isPlayer: false, rivalId: r.id }))
  );

  const isAgeTick = state.week % WEEKS_PER_YEAR === 0;

  // Reigning champions defer the probabilistic retirement window — the same
  // rule the seasonal retirement service applies to its own churn path.
  const championIds = new Set(
    Object.values(state.arenaChampions ?? {})
      .map((t) => t.champion?.warriorId)
      .filter((id): id is NonNullable<typeof id> => id != null)
  );
  // Past or present crown-holders are founder caliber when they retire.
  const crownedIds = collectCrownedWarriorIds(state);

  return { allWarriors, isAgeTick, championIds, crownedIds };
}

interface AgingAccumulators {
  ageEvents: string[];
  rosterUpdates: Map<WarriorId, Partial<Warrior>>;
  rivalsUpdates: Map<StableId, Partial<RivalStableData>>;
  toRetire: WarriorId[];
  retiredWarriors: Warrior[];
  founderEnqueued: Warrior[];
}

/** Routes one warrior's aging outcome onto the impact accumulators. */
function routeAgingOutcome(
  acc: AgingAccumulators,
  result: AgingResult,
  w: Warrior,
  ctx: {
    isPlayer: boolean;
    rivalId: string | undefined;
    crownedIds: ReturnType<typeof collectCrownedWarriorIds>;
    state: GameState;
    rng: IRNGService;
  }
): void {
  const { isPlayer, rivalId, crownedIds, state, rng } = ctx;
  if (result.ageEvent) {
    acc.ageEvents.push(result.ageEvent);
  }

  if (result.retired && result.retiredObj) {
    acc.retiredWarriors.push(result.retiredObj);
    if (isLegacyFounderCaliber(result.retiredObj, crownedIds) && rng.next() < LEGACY_FOUND_CHANCE) {
      acc.founderEnqueued.push(buildLegacyFounderQueueEntry(result.retiredObj));
    }
    if (isPlayer) {
      acc.toRetire.push(w.id);
    }
  } else if (result.update) {
    if (isPlayer) {
      acc.rosterUpdates.set(w.id, result.update);
    } else if (rivalId) {
      routeRivalAgingUpdate(state, rivalId as StableId, w.id, result.update, acc.rivalsUpdates);
    }
  }
}

/**
 * Weekly aging pass: ticks ages at the year boundary, applies SP/DF penalties,
 * rolls forced retirements, and routes founder-caliber retirees onto the
 * legacy-found queue. Player-roster deaths land as retire ids; rival-roster
 * updates are merged into per-stable impact maps.
 */
export function computeAgingImpact(state: GameState, rng: IRNGService): StateImpact {
  const acc: AgingAccumulators = {
    ageEvents: [],
    rosterUpdates: new Map<WarriorId, Partial<Warrior>>(),
    rivalsUpdates: new Map<StableId, Partial<RivalStableData>>(),
    toRetire: [],
    retiredWarriors: [],
    // Founder-caliber retirees enqueue onto the persisted queue — the seasonal
    // expansion pass mints their stables. WarriorPass excludes these ids from
    // trainer conversion so one retiree is never claimed twice.
    founderEnqueued: [],
  };

  const { allWarriors, isAgeTick, championIds, crownedIds } = collectAgingCandidates(state);
  // Seasonal accrual: processing week 13/26/39/52 closes a season — the
  // probabilistic retirement roll exists only in these runs. Age ticks
  // (week % 52) always coincide with a season boundary (52 = 4×13), so a
  // warrior's first exposure and the hard cap stay exactly on schedule.
  const isSeasonBoundary = state.week % WEEKS_PER_SEASON === 0;

  for (const { w, isPlayer, rivalId } of allWarriors) {
    // Dead warriors do not age and are never "retired" posthumously — a
    // lingering dead entry would otherwise land in `retired` on top of its
    // graveyard record (the graveyard∩retired overlap the invariants flag).
    if (!isActive(w)) continue;
    const result = processWarriorAging({
      w,
      isPlayer,
      _rivalId: rivalId,
      state,
      rng,
      isAgeTick,
      isChampion: championIds.has(w.id),
      isSeasonBoundary,
    });
    routeAgingOutcome(acc, result, w, { isPlayer, rivalId, crownedIds, state, rng });
  }

  const { ageEvents, rosterUpdates, rivalsUpdates, toRetire, retiredWarriors, founderEnqueued } =
    acc;
  removeRetiredFromRivalRosters(state, retiredWarriors, rivalsUpdates);

  return {
    rosterUpdates,
    rosterRemovals: toRetire,
    rivalsUpdates,
    retired: retiredWarriors,
    legacyFounderEnqueue: founderEnqueued.length > 0 ? founderEnqueued : undefined,
    newsletterItems:
      ageEvents.length > 0
        ? [{ id: rng.uuid(), week: state.week, title: 'Aging Report', items: ageEvents }]
        : [],
  };
}
