/**
 * Intel dossier — what a rival stable believes about every other stable.
 *
 * Observed facts (recordVs, knownStyles, lastSeenWeek) are written from real
 * arena outcomes and never decay. Inferred beliefs (estimatedThreat) are
 * fame-based heuristics with deterministic jitter that regress toward an
 * uncertainty prior as the observation stales.
 */
import type {
  GameState,
  RivalStableData,
  OpponentDossier,
  FightSummary,
} from '@/types/state.types';
import type { FightingStyle, StableId, WarriorId } from '@/types/shared.types';
import { resolveWarriorOwner } from '@/engine/core/warriorOwnership';
import { hashStr } from '@/utils/random';
import { getFightsForWeek } from '@/engine/core/historyUtils';
import { findWarriorById } from '@/engine/core/warriorLookup';
import { clamp } from '@/utils/math';
import { getEncumbranceTier, getEncumbranceRatio } from '@/data/equipment/encumbrance';
import { computeEncumbranceCapacity } from '@/data/terrabloodCharts';
import { ATTRIBUTE_KEYS } from '@/types/shared/attributes';
import type { Attributes } from '@/types/shared/attributes';
import type { Warrior } from '@/types/warrior.types';

/** Max dossiers retained per stable — keeps memory bounded over long sims. */
export const DOSSIER_CAP = 12;
/** A committed plan counts as observable evidence this many weeks after the fight. */
const TELL_WINDOW_WEEKS = 8;
/** Running-mean cap — recent sightings keep weight as samples accumulate. */
const TELL_SAMPLE_CAP = 8;
/** Threat prior: what an unobserved stable is assumed to be. */
const THREAT_PRIOR = 0.5;
/** Weekly decay factor applied to (threat - prior) per stale week. */
const DECAY = 0.9;
const MAX_KNOWN_STYLES = 6;

/**
 * Current rival owner ids excluding self. Existing consumers (intentEngine)
 * index knownRivals by owner.id — keep that identifier stable.
 */
export function refreshKnownRivals(
  rival: RivalStableData,
  state: GameState,
  knownOwnerIds?: readonly StableId[]
): StableId[] {
  const all = knownOwnerIds ?? (state.rivals ?? []).map((r) => r.owner.id);
  return all.filter((id) => id !== rival.owner.id);
}

/**
 * Deterministic fame-based threat estimate with per-stable jitter so two
 * observers rate the same stable slightly differently (but reproducibly).
 */
export function estimateThreat(stableId: string, fame: number, week: number): number {
  const base = clamp(fame / 500, 0, 1);
  const jitter = ((hashStr(`${stableId}|threat|${week}`) % 1000) / 1000) * 0.2 - 0.1;
  return clamp(base + jitter, 0, 1);
}

const blankDossier = (week: number): OpponentDossier => ({
  lastSeenWeek: week,
  knownStyles: [],
  estimatedThreat: THREAT_PRIOR,
  recordVs: { w: 0, l: 0, k: 0 },
});

function observeStyle(dossier: OpponentDossier, style: string): void {
  if (
    style &&
    !dossier.knownStyles.includes(style as FightingStyle) &&
    dossier.knownStyles.length < MAX_KNOWN_STYLES
  ) {
    dossier.knownStyles.push(style as FightingStyle);
  }
}

/**
 * Regress inferred beliefs toward the uncertainty prior with staleness.
 * Observed facts (recordVs, knownStyles) are untouched.
 */
export function decayDossiers(
  dossiers: Record<string, OpponentDossier>,
  currentWeek: number
): Record<string, OpponentDossier> {
  const out: Record<string, OpponentDossier> = {};
  for (const [id, d] of Object.entries(dossiers)) {
    const stale = Math.max(0, currentWeek - d.lastSeenWeek);
    // Copy-on-write: updateDossiers mutates the returned dossiers in place
    // (lastSeenWeek / observeStyle pushes / recordVs tallies). Returning the
    // caller's objects — or shallow copies that share knownStyles/recordVs —
    // leaks those writes back into GameState.rivals mid-pass, which shard
    // workers cannot observe (they hold separate clones). Fresh objects keep
    // the mutation contained to the returned map, so sequential and
    // distributed execution produce identical state.
    const copy: OpponentDossier = {
      ...d,
      knownStyles: [...d.knownStyles],
      recordVs: { ...d.recordVs },
    };
    out[id] =
      stale === 0
        ? copy
        : {
            ...copy,
            estimatedThreat:
              THREAT_PRIOR + (d.estimatedThreat - THREAT_PRIOR) * Math.pow(DECAY, stale),
          };
  }
  return out;
}

/** Keep the top-K most threatening/recent dossiers. Deterministic ordering. */
function pruneDossiers(dossiers: Record<string, OpponentDossier>): Record<string, OpponentDossier> {
  const entries = Object.entries(dossiers);
  if (entries.length <= DOSSIER_CAP) return dossiers;
  entries.sort(
    (a, b) =>
      b[1].estimatedThreat - a[1].estimatedThreat ||
      b[1].lastSeenWeek - a[1].lastSeenWeek ||
      a[0].localeCompare(b[0])
  );
  return Object.fromEntries(entries.slice(0, DOSSIER_CAP));
}

/** Memory bound per dossier — oldest observations evicted first (3b). */
export const WARRIOR_INTEL_CAP = 8;

/** Declaration-order rank for deterministic attribute tie-breaks (hoisted — never scan-in-sort). */
const ATTR_RANK = new Map(ATTRIBUTE_KEYS.map((k, i) => [k, i] as const));

/**
 * The visible read a watching stable takes on an individual warrior: style,
 * the two dominant attributes in value order (the physical impression —
 * hulking strength, obvious quickness), and how heavily they're armored.
 * Deterministic tie-break by attribute declaration order.
 */
export function deriveWarriorIntel(w: Warrior, week: number) {
  const attrs = w.attributes ?? ({} as Attributes);
  const topAttrs = [...ATTRIBUTE_KEYS]
    .sort((a, b) => {
      const d = (attrs[b] ?? 0) - (attrs[a] ?? 0);
      return d !== 0 ? d : (ATTR_RANK.get(a) ?? 0) - (ATTR_RANK.get(b) ?? 0);
    })
    .slice(0, 2);
  let encumbranceTier: ReturnType<typeof getEncumbranceTier> = 'NONE';
  if (w.equipment) {
    const cap = computeEncumbranceCapacity(attrs.ST ?? 10, attrs.CN ?? 10);
    encumbranceTier = getEncumbranceTier(getEncumbranceRatio(w.equipment, cap));
  }
  return { style: w.style, topAttrs, encumbranceTier, lastSeenWeek: week };
}

/** Write one warrior-intel entry into a dossier, evicting stalest past cap. */
function writeWarriorIntel(
  d: OpponentDossier,
  warriorId: string,
  intel: ReturnType<typeof deriveWarriorIntel>
): void {
  const map = (d.warriorIntel ??= {});
  map[warriorId] = intel;
  const entries = Object.entries(map);
  if (entries.length <= WARRIOR_INTEL_CAP) return;
  // Evict the stalest observation; ties break on key for determinism.
  const sorted = [...entries].sort(([a, wa], [b, wb]) => {
    const delta = wa.lastSeenWeek - wb.lastSeenWeek;
    return delta !== 0 ? delta : a < b ? -1 : 1;
  });
  const staleKey = sorted[0]?.[0];
  if (staleKey !== undefined) {
    d.warriorIntel = Object.fromEntries(entries.filter(([key]) => key !== staleKey));
  }
}

interface FoldFightArgs {
  dossiers: Record<string, OpponentDossier>;
  fight: FightSummary;
  rival: RivalStableData;
  selfIds: Set<string>;
  stableOf: (wid: FightSummary['warriorIdA']) => string | undefined;
  warriorOf?: (wid: FightSummary['warriorIdA']) => Warrior | undefined;
  observeTells: (wid: FightSummary['warriorIdA'], stableId: string | undefined) => void;
  week: number;
}

/**
 * Fold one witnessed fight into the dossier map: observed styles + witnessed
 * tells for both sides, and recordVs when this stable fought.
 */
function foldFight(args: FoldFightArgs): void {
  const { dossiers, fight, rival, selfIds, stableOf } = args;
  const { observeTells, week } = args;
  const stableA = stableOf(fight.warriorIdA);
  const stableD = stableOf(fight.warriorIdD);
  if (stableA && stableA !== rival.id) {
    const d = dossiers[stableA] ?? (dossiers[stableA] = blankDossier(week));
    d.lastSeenWeek = week;
    observeStyle(d, fight.styleA);
  }
  if (stableD && stableD !== rival.id) {
    const d = dossiers[stableD] ?? (dossiers[stableD] = blankDossier(week));
    d.lastSeenWeek = week;
    observeStyle(d, fight.styleD);
  }
  observeTells(fight.warriorIdA, stableA);
  observeTells(fight.warriorIdD, stableD);

  // Per-warrior intel (3b): the watching stable takes the visible read on
  // each participant — filed under the warrior's own stable's dossier.
  if (args.warriorOf) {
    for (const [wid, sid] of [
      [fight.warriorIdA, stableA],
      [fight.warriorIdD, stableD],
    ] as const) {
      if (!sid || sid === rival.id) continue;
      const w = args.warriorOf(wid);
      if (!w) continue;
      const d = dossiers[sid] ?? (dossiers[sid] = blankDossier(week));
      writeWarriorIntel(d, wid as string, deriveWarriorIntel(w, week));
    }
  }

  // recordVs only moves when THIS stable fought.
  const selfSide = selfIds.has(fight.warriorIdA) ? 'A' : selfIds.has(fight.warriorIdD) ? 'D' : null;
  if (!selfSide || !fight.winner) return;
  const oppId = selfSide === 'A' ? stableD : stableA;
  if (!oppId || oppId === rival.id) return;
  const d = dossiers[oppId] ?? (dossiers[oppId] = blankDossier(week));
  d.lastSeenWeek = week;
  if (fight.winner === selfSide) {
    d.recordVs.w++;
    if (fight.by === 'Kill') d.recordVs.k++;
  } else {
    d.recordVs.l++;
  }
}

/**
 * Refresh a stable's opponent dossiers from current world state:
 * 1. stale-week decay on prior beliefs,
 * 2. observe every extant stable (incl. the player) — decayed fame estimate,
 * 3. fold this week's fights into recordVs / knownStyles / lastSeenWeek,
 * 4. prune to DOSSIER_CAP.
 */
/**
 * Once-per-tick shared lookups carried on the perception snapshot — the
 * dossier loop consults these instead of recomputing threat/ownership per
 * observing rival. Each consumer keeps an inline fallback so call sites
 * without a snapshot behave exactly as before.
 */
export interface DossierSharedContext {
  threatByStableId?: Map<StableId, number>;
  weekFightStableOf?: Map<WarriorId, StableId | undefined>;
}

/**
 * Fold public fame/threat inference and this week's fight observations into
 * the stable's dossier map. `shared` carries the snapshot-hoisted lookups.
 */
export function updateDossiers(
  rival: RivalStableData,
  state: GameState,
  weekFights?: FightSummary[],
  shared?: DossierSharedContext
): Record<string, OpponentDossier> {
  const week = state.absoluteWeek ?? state.week;
  const dossiers: Record<string, OpponentDossier> = decayDossiers(
    rival.agentMemory?.opponentDossiers ?? {},
    week
  );

  // Observe every extant stable — fame is public information, threat is inferred.
  for (const other of state.rivals ?? []) {
    if (other.id === rival.id) continue;
    const d = dossiers[other.id] ?? (dossiers[other.id] = blankDossier(week));
    d.lastSeenWeek = week;
    d.estimatedThreat =
      shared?.threatByStableId?.get(other.id) ??
      estimateThreat(other.id, other.fame ?? other.owner.fame ?? 0, week);
  }
  const playerId = state.player.id;
  if (playerId !== rival.id) {
    const d = dossiers[playerId] ?? (dossiers[playerId] = blankDossier(week));
    d.lastSeenWeek = week;
    d.estimatedThreat =
      shared?.threatByStableId?.get(playerId) ?? estimateThreat(playerId, state.fame ?? 0, week);
  }

  // Fold this week's fights into observed facts (snapshot-precomputed when
  // available so all rivals share one arenaHistory scan per tick).
  const fights = weekFights ?? getFightsForWeek(state.arenaHistory ?? [], week);
  const selfIds = new Set(rival.roster.map((w) => w.id));
  // Memoized per invocation: fights repeat warriors, and a resolve miss falls
  // back to a full roster scan — state doesn't mutate inside the fold. The
  // shared map already covers every fight participant (misses included).
  const sharedStableOf = shared?.weekFightStableOf;
  const stableMemo = new Map<string, string | undefined>();
  const stableOf = (wid: FightSummary['warriorIdA']): string | undefined => {
    if (selfIds.has(wid)) return rival.id;
    if (sharedStableOf?.has(wid)) return sharedStableOf.get(wid);
    if (!stableMemo.has(wid)) {
      stableMemo.set(wid, resolveWarriorOwner(state, wid)?.stableId);
    }
    return stableMemo.get(wid);
  };

  const observeTells = makeObserveTells(state, rival.id, dossiers, week);

  for (const fight of fights) {
    foldFight({
      dossiers: dossiers,
      fight: fight,
      rival: rival,
      selfIds: selfIds,
      stableOf: stableOf,
      warriorOf: (wid) => findWarriorById(state, wid) ?? undefined,
      observeTells: observeTells,
      week: week,
    });
  }

  return pruneDossiers(dossiers);
}

/**
 * Witnessed-tells observer factory: a stable that watched this fight reads
 * the participants' committed plans — persisted as a capped running mean.
 * Masked stables leak their decoy here, which is exactly the counter-intel
 * trade-off.
 */
function makeObserveTells(
  state: GameState,
  observerStableId: StableId,
  dossiers: Record<string, OpponentDossier>,
  week: number
): (wid: FightSummary['warriorIdA'], stableId: string | undefined) => void {
  return (wid, stableId) => {
    if (!stableId || stableId === observerStableId) return;
    const fighter = findWarriorById(state, wid);
    if (!fighter) return;
    const oe = fighter.plan?.OE;
    const al = fighter.plan?.AL;
    if (oe == null || al == null) return;
    if (fighter.lastBoutWeek == null || week - fighter.lastBoutWeek > TELL_WINDOW_WEEKS) {
      return;
    }
    const d = dossiers[stableId] ?? (dossiers[stableId] = blankDossier(week));
    // Copy-on-write like decayDossiers: never mutate a prior observedTells
    // object in place — it may be shared with live GameState.rivals.
    const prev = d.observedTells ?? { oe: 0, al: 0, samples: 0, lastSeenWeek: week };
    const n = Math.min(prev.samples + 1, TELL_SAMPLE_CAP);
    d.observedTells = {
      oe: prev.oe + (oe / 10 - prev.oe) / n,
      al: prev.al + (al / 10 - prev.al) / n,
      samples: n,
      lastSeenWeek: week,
    };
  };
}
