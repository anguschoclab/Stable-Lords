/**
 * Per-event-type narrators for the combat event log. Each handler receives the
 * event plus a helpers bundle (name/weapon/style accessors resolved against
 * NarrationContext) and returns the MinuteEvent lines to append.
 */
import { type CombatEvent, type MinuteEvent } from '@/types/combat.types';
import {
  narrateAttack,
  narrateParry,
  narrateDodge,
  narrateCounterstrike,
  narrateHit,
  damageSeverityLine,
  stateChangeLine,
  fatigueLine,
  crowdReaction,
  narrateInitiative,
  narrateInsightHint,
  narratePassive,
  narrateRangeShift,
  narrateFeint,
  narrateZoneShift,
} from '../../../narrative';
import {
  narrateKnockdown,
  narrateRecovery,
  narrateDisarm,
  narrateBackupDraw,
  narrateRearm,
  narrateWeaponBreak,
  narrateFumble,
} from '../../../narrative/combatNarrators';
import { peekArchive, interpolateTemplate } from '@/engine/narrative/narrativePBPUtils';
import { CRIT_EXTRA_VALUE_MIN_DAMAGE } from '@/constants/combat';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import type { NarrationContext } from '../types';

type Actor = 'A' | 'D';

/** Accessor bundle resolved once per narrateEvents call. */
export interface NarrateHelpers {
  rng: IRNGService;
  ctx: NarrationContext;
  getName: (actor: Actor) => string;
  getOpponentName: (actor: Actor) => string;
  getWeapon: (actor: Actor) => string;
  getStyle: (actor: Actor) => NarrationContext['styleA'];
  getMaxHp: (actor: Actor) => number;
  getFame: (actor: Actor) => number;
  getIsFavorite: (actor: Actor) => boolean | undefined;
  getSpeed: (actor: Actor) => number | undefined;
  displayName: (actor: Actor) => string;
  getPostHitRatio: (target: Actor, event: CombatEvent) => number;
  /**
   * Victims that already got an hp-ratio state-change line this exchange —
   * a weapon hit plus a hazard/bleed hit in the same exchange both see the
   * same threshold crossing, and two "the injury looks severe" lines for
   * one fighter reads as a dupe. First emitted line wins.
   */
  stateChangesIssued: Set<Actor>;
}

/** One event-type narrator: event + helpers + minute -> lines to append. */
type EventNarrator = (
  event: CombatEvent,
  h: NarrateHelpers,
  minute: number,
  events: CombatEvent[]
) => MinuteEvent[];

/**
 * Echo lines for arena-event mod sources pending on an exchange — one
 * hazard-named beat per source plus a fighter-named atmosphere line.
 */
function arenaModEcho(
  sources: readonly string[],
  channel: 'initiative' | 'riposte',
  fighterName: string,
  h: NarrateHelpers,
  minute: number
): MinuteEvent[] {
  const namedPool = peekArchive(['pbp', 'arena_fx', 'echo', 'named']);
  const channelPool = peekArchive(['pbp', 'arena_fx', 'echo', channel]);
  const out: MinuteEvent[] = [];
  for (const src of sources) {
    if (!namedPool) break;
    out.push({ minute, text: interpolateTemplate(h.rng.pick(namedPool) ?? '', { name: src }) });
  }
  if (channelPool) {
    out.push({
      minute,
      text: interpolateTemplate(h.rng.pick(channelPool) ?? '', { name: fighterName }),
    });
  }
  return out;
}

/**
 * Narrates an initiative beat, always preserving arena-mod attribution before applying the flavor-line frequency gate.
 */
const narrateInitiativeEvent: EventNarrator = (event, h, minute) => {
  const out: MinuteEvent[] = [];
  // Attribution beats are emitted before the 30% flavor gate —
  // an unexplained mod swing reads as a bug, not flavor.
  const sources = event.metadata?.arenaModSources;
  if (Array.isArray(sources) && sources.length) {
    out.push(...arenaModEcho(sources, 'initiative', h.getName(event.actor), h, minute));
  }
  if (h.rng.next() >= 0.3) return out;
  out.push({
    minute,
    text: narrateInitiative(
      h.rng,
      h.getName(event.actor),
      h.rng.next() < 0.3,
      h.getOpponentName(event.actor)
    ),
  });
  return out;
};

/**
 * Narrates a whiffed attack as the attack/dodge pair; successful attacks are narrated by the hit path instead.
 */
const narrateAttackEvent: EventNarrator = (event, h, minute) => {
  if (event.result !== 'WHIFF') return [];
  return [
    {
      minute,
      text: narrateAttack({
        rng: h.rng,
        attackerName: h.displayName(event.actor),
        weaponId: h.getWeapon(event.actor),
        _isMastery: false,
        defenderName: h.getOpponentName(event.actor),
        style: h.getStyle(event.actor),
      }),
    },
    {
      minute,
      text: narrateDodge(
        h.rng,
        h.getOpponentName(event.actor),
        h.getSpeed(event.actor === 'A' ? 'D' : 'A'),
        h.displayName(event.actor)
      ),
    },
  ];
};

/**
 * Narrates a fighter being knocked down.
 */
const narrateKnockdownEvent: EventNarrator = (event, h, minute) => [
  { minute, text: narrateKnockdown(h.rng, h.getName(event.actor), h.getSpeed(event.actor)) },
];

/**
 * Narrates a fighter recovering their feet after a knockdown.
 */
const narrateRecoveryEvent: EventNarrator = (event, h, minute) => [
  {
    minute,
    text: narrateRecovery(
      h.rng,
      h.getName(event.actor),
      h.getSpeed(event.actor),
      h.getOpponentName(event.actor)
    ),
  },
];

/**
 * Narrates a disarm as an emphatic beat, adding a second line when the fighter immediately draws a backup weapon.
 */
const narrateDisarmEvent: EventNarrator = (event, h, minute) => {
  const name = h.getName(event.actor);
  const out: MinuteEvent[] = [
    {
      minute,
      text: narrateDisarm(h.rng, name, event.metadata?.weaponId as string | undefined),
      events: [event],
      emphasis: true,
    },
  ];
  // Backup draw is a second beat — the weapon goes down, a reserve comes out.
  if (event.metadata?.backup) {
    out.push({
      minute,
      text: narrateBackupDraw(h.rng, name, event.metadata?.toWeapon as string | undefined),
      events: [event],
    });
  }
  return out;
};

/**
 * Narrates a fighter recovering or re-equipping a weapon.
 */
const narrateRearmEvent: EventNarrator = (event, h, minute) => [
  {
    minute,
    text: narrateRearm(
      h.rng,
      h.getName(event.actor),
      event.metadata?.weaponId as string | undefined
    ),
    events: [event],
  },
];

/** Fumble — the backup draw went wrong and the weapon stays sheathed. */
const narrateFumbleEvent: EventNarrator = (event, h, minute) => [
  {
    minute,
    text: narrateFumble(
      h.rng,
      h.getName(event.actor),
      event.metadata?.weaponId as string | undefined
    ),
    events: [event],
  },
];

/** Weapon break — a shattered weapon is an emphatic beat; a backup draw follows. */
const narrateWeaponBreakEvent: EventNarrator = (event, h, minute) => {
  const name = h.getName(event.actor);
  const out: MinuteEvent[] = [
    {
      minute,
      text: narrateWeaponBreak(h.rng, name, event.metadata?.weaponId as string | undefined),
      events: [event],
      emphasis: true,
    },
  ];
  if (event.metadata?.backup) {
    out.push({
      minute,
      text: narrateBackupDraw(h.rng, name, event.metadata?.toWeapon as string | undefined),
      events: [event],
    });
  }
  return out;
};

/**
 * Narrates defensive outcomes — parry, dodge, riposte, or an arena-suppressed riposte — with attacker/defender perspective preserved.
 */
const narrateDefenseEvent: EventNarrator = (event, h, minute) => {
  const actorName = h.getName(event.actor);
  const opponentName = h.getOpponentName(event.actor);
  const weapon = h.getWeapon(event.actor);
  if (event.result === 'PARRY') {
    return [
      {
        minute,
        text: narrateAttack({
          rng: h.rng,
          attackerName: h.getOpponentName(event.actor),
          weaponId: h.getWeapon(event.actor === 'A' ? 'D' : 'A'),
          _isMastery: false,
          defenderName: actorName,
          style: h.getStyle(event.actor === 'A' ? 'D' : 'A'),
        }),
      },
      { minute, text: narrateParry(h.rng, actorName, weapon, opponentName) },
    ];
  }
  if (event.result === 'DODGE') {
    return [
      {
        minute,
        text: narrateDodge(h.rng, actorName, h.getSpeed(event.actor), opponentName),
      },
    ];
  }
  if (event.result === 'RIPOSTE') {
    const out: MinuteEvent[] = [
      { minute, text: narrateCounterstrike(h.rng, actorName, opponentName) },
    ];
    const sources = event.metadata?.arenaModSources;
    if (Array.isArray(sources) && sources.length) {
      out.push(...arenaModEcho(sources, 'riposte', actorName, h, minute));
    }
    return out;
  }
  if (event.result === 'RIPOSTE_FAILED') {
    // A counter suppressed under a pending arena riposte_mod — echo-only,
    // never counterstrike narration for a riposte that didn't happen.
    const sources = event.metadata?.arenaModSources;
    if (!Array.isArray(sources) || !sources.length) return [];
    return arenaModEcho(sources, 'riposte', actorName, h, minute);
  }
  return [];
};

interface HitAttackLeadArgs {
  event: Parameters<EventNarrator>[0];
  h: Parameters<EventNarrator>[1];
  minute: number;
  events: Parameters<EventNarrator>[3];
  isMastery: boolean;
  opponentName: string;
  weapon: string;
}

/** Lead-in attack line — emitted when the hit follows a riposte or an undefended blow. */
function hitAttackLead(args: HitAttackLeadArgs): MinuteEvent[] {
  const { event, h, minute, events, isMastery } = args;
  const { opponentName, weapon } = args;
  const showAttack =
    events.some((e) => e.type === 'DEFENSE' && e.result === 'RIPOSTE' && e.actor === event.actor) ||
    !events.some((e) => e.type === 'DEFENSE' && e.actor === event.target);
  if (!showAttack) return [];
  return [
    {
      minute,
      text: narrateAttack({
        rng: h.rng,
        attackerName: h.displayName(event.actor),
        weaponId: weapon,
        _isMastery: isMastery,
        defenderName: opponentName,
        style: h.getStyle(event.actor),
      }),
    },
  ];
}

/**
 * hp-ratio state-change line, deduped per victim per exchange: the first
 * emitted line marks the victim; later hits in the same exchange (weapon +
 * environmental seeing the same crossing) don't repeat it.
 */
function stateChangeOnce(event: CombatEvent, h: NarrateHelpers, victimName: string): string | null {
  const target = event.target as Actor;
  if (h.stateChangesIssued.has(target)) return null;
  const prevRatio = target === 'A' ? h.ctx.prevHpRatioA : h.ctx.prevHpRatioD;
  const line = stateChangeLine(h.rng, victimName, h.getPostHitRatio(target, event), prevRatio);
  if (line) h.stateChangesIssued.add(target);
  return line;
}

/** Post-hit reactions: severity line, hp-ratio state change, crowd response. */
function hitReactions(
  event: Parameters<EventNarrator>[0],
  h: Parameters<EventNarrator>[1],
  minute: number,
  actorName: string,
  opponentName: string
): MinuteEvent[] {
  const out: MinuteEvent[] = [];
  if (!event.value) return out;
  const { rng, ctx } = h;
  const target = event.target as 'A' | 'D';

  const sevLine = damageSeverityLine(rng, event.value, h.getMaxHp(target), opponentName);
  if (sevLine) out.push({ minute, text: sevLine });

  const newHpRatio = h.getPostHitRatio(target, event);
  const sLine = stateChangeOnce(event, h, opponentName);
  if (sLine) out.push({ minute, text: sLine });

  const crowd = crowdReaction(rng, opponentName, actorName, newHpRatio, ctx.crowdMood);
  if (crowd) out.push({ minute, text: crowd });
  return out;
}

/**
 * Environmental-damage hp-ratio check: state-change line when the hit
 * carries the victim across a severity threshold (desperate/severe/…).
 */
function hazardStateChange(event: CombatEvent, h: NarrateHelpers, minute: number): MinuteEvent[] {
  const line = stateChangeOnce(event, h, h.getName(event.target as Actor));
  return line ? [{ minute, text: line }] : [];
}

/**
 * Bleed tick — cause-tagged HIT with location 'Bleed'. Narrates from the
 * pbp.bleed pool with the victim named; never produces weapon-flavored
 * "...'s BLEED" text.
 */
function narrateBleedTick(event: CombatEvent, h: NarrateHelpers, minute: number): MinuteEvent[] {
  const pool = peekArchive(['pbp', 'bleed']);
  const out: MinuteEvent[] = [];
  if (pool) {
    out.push({
      minute,
      text: interpolateTemplate(h.rng.pick(pool) ?? '', { name: h.getName(event.target as Actor) }),
      events: [event],
    });
  }
  out.push(...hazardStateChange(event, h, minute));
  return out;
}

/**
 * Arena-hazard damage — cause-tagged HIT carrying the firing event's id.
 * Narrates from the per-hazard damage pool (falling back to the generic
 * arena_fx pool) and carries both the hit and its source ARENA_EVENT so the
 * line classifies spatially in the bout log.
 */
function narrateHazardHit(
  event: CombatEvent,
  h: NarrateHelpers,
  minute: number,
  events: CombatEvent[]
): MinuteEvent[] {
  const id = String(event.metadata?.arenaEventId ?? '');
  const pool =
    peekArchive(['pbp', 'arena_events', id, 'damage']) ??
    peekArchive(['pbp', 'arena_fx', 'damage']);
  const source = events.find((e) => e.type === 'ARENA_EVENT' && e.metadata?.arenaEventId === id);
  const out: MinuteEvent[] = [];
  if (pool) {
    out.push({
      minute,
      text: interpolateTemplate(h.rng.pick(pool) ?? '', { name: h.getName(event.target as Actor) }),
      events: source ? [event, source] : [event],
    });
  }
  out.push(...hazardStateChange(event, h, minute));
  return out;
}

/**
 * Narrates weapon hits and delegates bleed or arena-hazard damage to their cause-specific narrators.
 */
const narrateHitEvent: EventNarrator = (event, h, minute, events) => {
  const cause = event.metadata?.cause;
  if (cause === 'BLEED') return narrateBleedTick(event, h, minute);
  if (cause === 'ARENA_EVENT') return narrateHazardHit(event, h, minute, events);
  if (!event.location) return [];
  const { rng } = h;
  const actorName = h.getName(event.actor);
  const opponentName = h.getOpponentName(event.actor);
  const weapon = h.getWeapon(event.actor);
  const isMastery = !!event.metadata?.isMastery;
  const isSuperFlashy =
    isMastery &&
    (!!event.metadata?.crit ||
      (event.value && event.value > 5) ||
      events.some((e) => e.type === 'BOUT_END'));

  const out: MinuteEvent[] = [
    ...hitAttackLead({
      event: event,
      h: h,
      minute: minute,
      events: events,
      isMastery: isMastery,
      opponentName: opponentName,
      weapon: weapon,
    }),
  ];

  const isFatal = !!event.metadata?.lethal;
  const isCrit = !!event.metadata?.crit;
  // Canon "extra value" crit — applied damage (what the victim felt) cleared
  // the EV line. Same predicate the weapon chart's fourth column uses.
  const isExtraValue =
    isCrit &&
    ((event.metadata?.appliedDamage as number | undefined) ?? event.value ?? 0) >=
      CRIT_EXTRA_VALUE_MIN_DAMAGE;
  const isHeavyHit =
    isCrit ||
    isFatal ||
    (!!event.value && event.value / h.getMaxHp(event.target as 'A' | 'D') >= 0.15);

  out.push({
    minute,
    text: narrateHit({
      rng: rng,
      defenderName: opponentName,
      location: event.location,
      _isMastery: isMastery,
      isSuperFlashy: isSuperFlashy,
      isExtraValue: isExtraValue,
      attackerName: actorName,
      weaponId: weapon,
      damage: event.value,
      maxHp: h.getMaxHp(event.target as 'A' | 'D'),
      isFatal: isFatal,
      attackerFame: h.getFame(event.actor as 'A' | 'D'),
      isFavorite: h.getIsFavorite(event.actor as 'A' | 'D'),
      style: h.getStyle(event.actor as 'A' | 'D'),
    }),
    emphasis: isHeavyHit,
  });

  if (isCrit) {
    out.push({
      minute,
      text: `💥 CRITICAL HIT! ${actorName} finds a vital weakness!`,
      emphasis: true,
    });
  }

  out.push(...hitReactions(event, h, minute, actorName, opponentName));
  return out;
};

/**
 * Narrates a meaningful fatigue threshold or accumulation beat when the event carries a fatigue value.
 */
const narrateFatigueEvent: EventNarrator = (event, h, minute) => {
  if (event.value === undefined) return [];
  const fLine = fatigueLine(h.rng, h.getName(event.actor), event.value);
  return fLine ? [{ minute, text: fLine }] : [];
};

/**
 * Narrates a fighting-style passive in the acting fighter's style voice.
 */
const narratePassiveEvent: EventNarrator = (event, h, minute) => {
  if (!event.result) return [];
  return [
    {
      minute,
      text: narratePassive(
        h.rng,
        event.actor === 'A' ? h.ctx.styleA : h.ctx.styleD,
        h.getName(event.actor)
      ),
    },
  ];
};

/**
 * Narrates an insight hint about the attribute read revealed by the event.
 */
const narrateInsightEvent: EventNarrator = (event, h, minute) => {
  const attribute = (event.metadata?.attribute as string) || 'ST';
  const hint = narrateInsightHint(
    h.rng,
    attribute,
    h.getName(event.actor),
    h.getOpponentName(event.actor)
  );
  return hint ? [{ minute, text: `🔍 ${hint}` }] : [];
};

/**
 * Narrates material momentum swings while suppressing small fluctuations that would read as noise.
 */
const narrateMomentumShiftEvent: EventNarrator = (event, h, minute) => {
  const actorName = h.getName(event.actor);
  const newMom = event.value ?? 0;
  const prevMom = (event.metadata?.prev as number) ?? 0;
  const swing = Math.abs(newMom - prevMom);
  if (swing < 2 && Math.abs(newMom) < 2) return [];
  let text: string | null = null;
  if (newMom >= 3) {
    text = `${actorName} is absolutely dominant — driving every exchange.`;
  } else if (newMom >= 2) {
    text = `${actorName} seizes the upper hand, dictating the tempo.`;
  } else if (newMom <= -2) {
    text = `${actorName} is on the back foot, struggling to find a rhythm.`;
  } else if (swing >= 2) {
    const reason = event.metadata?.reason as string;
    if (reason === 'PARRY') {
      text = `${actorName} turns the tide with a iron-solid block.`;
    } else {
      text = `${actorName} turns the tide — a sharp counter reverses the momentum.`;
    }
  }
  return text ? [{ minute, text }] : [];
};

/**
 * Narrates commitment, desperation, death-intent, doomed, and psychological state transitions.
 */
const narrateStateChangeEvent: EventNarrator = (event, h, minute) => {
  const actorName = h.getName(event.actor);
  const result = event.result as string;
  if (result === 'COMMIT') {
    return [
      {
        minute,
        text: `${actorName} throws aside all caution — a desperate, all-or-nothing assault!`,
      },
    ];
  }
  if (result === 'SURVIVAL_STRIKE') {
    return [
      {
        minute,
        text: `${actorName} barely survives the onslaught — and answers with fury!`,
      },
    ];
  }
  if (result === 'DESPERATE') {
    return [{ minute, text: `${actorName} is in dire straits — switching to survival mode.` }];
  }
  if (result === 'DEATH_INTENT') {
    const pool = peekArchive(['kill_text', 'death_intent']);
    const template =
      (pool && h.rng.pick(pool)) || `${actorName} is trying to make this a death match!`;
    return [
      {
        minute,
        text: interpolateTemplate(template, {
          attacker: actorName,
          defender: h.getOpponentName(event.actor),
          name: h.getOpponentName(event.actor),
        }),
        emphasis: true,
      },
    ];
  }
  if (result === 'DOOMED') {
    const pool = peekArchive(['kill_text', 'doomed']);
    const template =
      (pool && h.rng.pick(pool)) || `${actorName} is mortally wounded — hanging on by a thread!`;
    return [{ minute, text: interpolateTemplate(template, { name: actorName }), emphasis: true }];
  }
  if (result?.startsWith('PSYCH_')) {
    const state = result.replace('PSYCH_', '');
    const psychLines: Record<string, string> = {
      INTHEZONE: `${actorName}'s movements become fluid and precise — completely locked in.`,
      RATTLED: `${actorName} can't find the rhythm. Something has broken their composure.`,
      DESPERATE: `${actorName} fights on pure instinct now, their mind fracturing under the pressure.`,
      CRUISING: `${actorName} looks almost comfortable — controlling this fight with ease.`,
    };
    const line = psychLines[state];
    return line && h.rng.next() < 0.5 ? [{ minute, text: line }] : [];
  }
  return [];
};

/**
 * Narrates a change in combat range for the acting fighter.
 */
const narrateRangeShiftEvent: EventNarrator = (event, h, minute) => {
  if (!event.result) return [];
  return [
    { minute, text: narrateRangeShift(h.rng, h.getName(event.actor), event.result as string) },
  ];
};

/**
 * Narrates a successful feint against the defender.
 */
const narrateFeintSuccessEvent: EventNarrator = (event, h, minute) => [
  {
    minute,
    text: narrateFeint(h.rng, h.getName(event.actor), true, h.getOpponentName(event.actor)),
  },
];

/**
 * Narrates a triggered arena hazard from its registered pool, with any endurance-drain follow-up beat.
 */
const narrateArenaEvent: EventNarrator = (event, h, minute) => {
  const id = String(event.metadata?.arenaEventId ?? '');
  // Registered hazards announce from their pbp.arena_events.<id>.lines pool;
  // the registry narrativeText remains the fallback for unregistered ids.
  const pool = peekArchive(['pbp', 'arena_events', id, 'lines']);
  const fallback = event.metadata?.narrativeText;
  const text = pool
    ? interpolateTemplate(h.rng.pick(pool) ?? '', {})
    : typeof fallback === 'string'
      ? fallback
      : '';
  if (!text) return [];
  const out: MinuteEvent[] = [{ minute, text, events: [event] }];
  // Endurance drains get a follow-up beat describing the fatigue.
  if (event.metadata?.effect === 'endurance_drain') {
    const drainPool =
      peekArchive(['pbp', 'arena_events', id, 'drain']) ??
      peekArchive(['pbp', 'arena_fx', 'drain']);
    if (drainPool) {
      out.push({
        minute,
        text: interpolateTemplate(h.rng.pick(drainPool) ?? '', {}),
        events: [event],
      });
    }
  }
  return out;
};

/**
 * Narrates a failed feint that the defender reads correctly.
 */
const narrateFeintFailEvent: EventNarrator = (event, h, minute) => [
  {
    minute,
    text: narrateFeint(h.rng, h.getName(event.actor), false, h.getOpponentName(event.actor)),
  },
];

/**
 * Narrates a fighter being pushed into a new spatial zone.
 */
const narrateZoneShiftEvent: EventNarrator = (event, h, minute) => {
  if (!event.result || !event.target) return [];
  const pushedName = h.getName(event.target as 'A' | 'D');
  return [{ minute, text: narrateZoneShift(h.rng, pushedName, event.result as string) }];
};

/** Dispatch table: CombatEvent.type -> narrator. Absent keys produce no lines. */
export const EVENT_NARRATORS: Partial<Record<CombatEvent['type'], EventNarrator>> = {
  INITIATIVE: narrateInitiativeEvent,
  ATTACK: narrateAttackEvent,
  KNOCKDOWN: narrateKnockdownEvent,
  RECOVERY: narrateRecoveryEvent,
  DISARM: narrateDisarmEvent,
  REARM: narrateRearmEvent,
  WEAPON_BREAK: narrateWeaponBreakEvent,
  FUMBLE: narrateFumbleEvent,
  DEFENSE: narrateDefenseEvent,
  HIT: narrateHitEvent,
  FATIGUE: narrateFatigueEvent,
  PASSIVE: narratePassiveEvent,
  INSIGHT: narrateInsightEvent,
  MOMENTUM_SHIFT: narrateMomentumShiftEvent,
  STATE_CHANGE: narrateStateChangeEvent,
  RANGE_SHIFT: narrateRangeShiftEvent,
  FEINT_SUCCESS: narrateFeintSuccessEvent,
  FEINT_FAIL: narrateFeintFailEvent,
  ZONE_SHIFT: narrateZoneShiftEvent,
  ARENA_EVENT: narrateArenaEvent,
};
