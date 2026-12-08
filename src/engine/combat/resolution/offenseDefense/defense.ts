/**
 * Offense/defense branch handlers — whiff riposte and contested defense.
 */
import {
  performRiposteCheck,
  performDefenseCheck,
  executeRiposte,
  executeHit,
} from '../exchangeHelpers';
import { enduranceCost } from '../../mechanics/combatFatigue';
import { getStyleAntiSynergy } from '../../../stylePassives';
import {
  TACTIC_OVERUSE_CAP,
  WHIFF_ENDURANCE_COST_MULT,
  WHIFF_RIPOSTE_DEF_PENALTY,
  BA_PARDEGRADE_ON_BLOCK,
  MOMENTUM_CAP,
  MOMENTUM_FLOOR,
  DODGE_RIPOSTE_MOD,
  PR_LOW_KD_THRESHOLD,
  PR_LOW_KD_RIPOSTE_PENALTY,
} from '@/constants/combat';
import { getZonePenalty } from '../../mechanics/distanceResolution';
import { accumulateGuardBreak } from '../guardBreak';
import { aimedBlowParryBypass } from '../aimedBlow';
import { slashingFlurryBypass } from '../slashingFlurry';
import { getStyleWeatherModifier } from '@/constants/arena';
import { FightingStyle } from '@/types/shared.types';
import { styleRiposteBonus } from '../styleRiposteBonus';
import { addCapped } from '@/utils/math';
import { PR_CHAIN_CAP, PR_CHAIN_STEP } from '@/constants/combat';
import type { OffenseDefenseCtx } from './types';

/**
 * riposteStreak saturates the PR chain-damage effect at
 * ceil(PR_CHAIN_CAP / PR_CHAIN_STEP); counting past that is pure state
 * bloat. Bounding at saturation is behavior-identical for the current
 * constants and stays correct if they move.
 */
const RIPOSTE_STREAK_MAX = Math.ceil(PR_CHAIN_CAP / PR_CHAIN_STEP);

/**
 * Stamp pending arena-event riposte-mod sources onto the riposte DEFENSE
 * event just emitted — the narrator echoes the hazard name.
 */
function stampRiposteSources(s: OffenseDefenseCtx): void {
  const sources = s.ctx.arenaEventModSources?.riposte;
  if (!sources?.length) return;
  for (let i = s.events.length - 1; i >= 0; i--) {
    const e = s.events[i];
    if (e?.type === 'DEFENSE' && e.result === 'RIPOSTE') {
      e.metadata = { ...e.metadata, arenaModSources: [...sources] };
      return;
    }
  }
}

/**
 * Canon (Blackhawk, Arena 93): a ripper run at low kill desire passes up
 * riposte opportunities — "more often than not made him pass up attack, via
 * riposte, opportunities" at KD 2 vs KD 5. Applies to both riposte checks
 * (whiff + post-parry); reads the phase-effective kill desire first.
 */
function prKillDesireRipostePenalty(s: OffenseDefenseCtx): number {
  const { def } = s;
  if (def.style !== FightingStyle.ParryRiposte) return 0;
  const kd = def.activePlan.phases?.[s.phaseKey]?.killDesire ?? def.activePlan.killDesire ?? 5;
  return kd <= PR_LOW_KD_THRESHOLD ? -PR_LOW_KD_RIPOSTE_PENALTY : 0;
}

/** Per-style conditional riposte bonuses (TP fatigue-exploit, PL momentum pressure, PR riposte master). */
export function resolveWhiffRiposte(s: OffenseDefenseCtx): void {
  const { ctx, aGoesFirst, att, def, attLabel, defLabel, events } = s;
  const { rng } = ctx;

  events.push({ type: 'ATTACK', actor: attLabel, result: 'WHIFF' });
  att.consecutiveHits = 0;
  att.endurance -=
    Math.max(
      1,
      Math.floor(enduranceCost(s.curAttOE, s.curAttAL, ctx.weather) * WHIFF_ENDURANCE_COST_MULT)
    ) + s.curOffMods.endCost;

  const curAntiSynDef = getStyleAntiSynergy(
    def.style,
    (aGoesFirst ? s.tactD : s.tactA).offTactic,
    (aGoesFirst ? s.tactD : s.tactA).defTactic
  );
  const styleRip = styleRiposteBonus(def, att, {
    afterParry: false,
    attCommitLevel: s.attCommit.level,
    riposteStreak: def.riposteStreak ?? 0,
  });
  const styleWeatherRipMod = getStyleWeatherModifier(
    def.style,
    ctx.weather,
    ctx.arenaConfig.tags
  ).riposteMod;
  const ripCheck = performRiposteCheck({
    rng: rng,
    def: def,
    matchup: aGoesFirst ? ctx.matchupD : ctx.matchupA,
    fat: aGoesFirst ? s.fatD : s.fatA,
    penaltyOrBonus:
      s.curOffMods.defPenalty -
      WHIFF_RIPOSTE_DEF_PENALTY +
      styleRip.ripBonus +
      ctx.weatherEffect.riposteMod +
      (ctx.arenaEventMods?.riposteMod ?? 0) +
      styleWeatherRipMod +
      prKillDesireRipostePenalty(s),
    curPass: aGoesFirst ? s.passD : s.passA,
    curAntiSynDef: curAntiSynDef,
  });
  if (def.style === FightingStyle.ParryRiposte) {
    def.riposteStreak = ripCheck ? addCapped(def.riposteStreak ?? 0, 1, RIPOSTE_STREAK_MAX) : 0;
  }
  if (ripCheck) {
    executeRiposte({
      events: events,
      rng: rng,
      attacker: att,
      defender: def,
      defTactics: aGoesFirst ? s.tactD : s.tactA,
      defPassive: aGoesFirst ? s.passD : s.passA,
      attLabel: attLabel,
      defLabel: defLabel,
      specialtyRiposteMult: 1.0,
      extraDmg: styleRip.dmgBonus,
      weather: ctx.weather,
    });
    stampRiposteSources(s);
  } else {
    stampFailedRiposte(s, defLabel);
  }
}

/**
 * A suppressed counter under a pending arena riposte_mod: emit a lightweight
 * marker carrying the hazard sources so the narrator can attribute the
 * silence ("X's riposte labors against the venue's grip") instead of the
 * mod vanishing invisibly like an ordinary miss.
 */
function stampFailedRiposte(s: OffenseDefenseCtx, defLabel: 'A' | 'D'): void {
  const sources = s.ctx.arenaEventModSources?.riposte;
  if (!sources?.length) return;
  s.events.push({
    type: 'DEFENSE',
    actor: defLabel,
    result: 'RIPOSTE_FAILED',
    metadata: { arenaModSources: [...sources] },
  });
}

function computeExtraDefPenalty(s: OffenseDefenseCtx): number {
  const { ctx, def } = s;
  const zonePenalty =
    ctx.pushedFighter === def.label ? Math.abs(getZonePenalty(ctx.zone, ctx.arenaConfig)) : 0;
  const defRangePenalty = Math.max(0, -s.defWeaponRangeMod);
  // AB precision: the aimed strike is placed where the guard isn't — the
  // shell itself weakens, scaling with the defensive gap (plan item 7a).
  // Attacker is the fighter opposite the defender in this exchange.
  const att = def.label === 'A' ? s.fD : s.fA;
  return (
    zonePenalty -
    s.defCommit.defPenalty +
    s.feintDefBonus +
    defRangePenalty -
    s.defDynTraitPar -
    s.defDynTraitDef +
    (def.parDegrade ?? 0) +
    aimedBlowParryBypass(att, def) +
    slashingFlurryBypass(att, def)
  );
}

function handleSuccessfulDefense(s: OffenseDefenseCtx): void {
  const { ctx, aGoesFirst, att, def, attLabel, defLabel, events } = s;
  const { rng } = ctx;

  const prevDefMomParry = def.momentum;
  const prevAttMomParry = att.momentum;
  def.momentum = addCapped(def.momentum, 1, MOMENTUM_CAP);
  att.momentum = Math.max(MOMENTUM_FLOOR, att.momentum - 1);
  if (def.momentum !== prevDefMomParry || att.momentum !== prevAttMomParry) {
    events.push({
      type: 'MOMENTUM_SHIFT',
      actor: defLabel,
      value: def.momentum,
      metadata: {
        prev: prevDefMomParry,
        reason: 'PARRY',
        attPrev: prevAttMomParry,
        attNew: att.momentum,
      },
    });
  }
  // PS win condition: a successful parry primes a counterstrike on PS's next attack.
  if (def.style === FightingStyle.ParryStrike) {
    def.counterstrikePrimed = true;
  }
  // BA guard break on the block: a parried bash still batters the guard —
  // the shell absorbs the blow's force. User canon (plan item 7a): bashers
  // with heavy frames wail on turtled-up competition; before this, degrade
  // accrued only on penetrating hits, a chicken-and-egg against shells.
  if (att.style === FightingStyle.BashingAttack) {
    def.parDegrade = accumulateGuardBreak(def.parDegrade ?? 0, BA_PARDEGRADE_ON_BLOCK);
  }
  const styleRip = styleRiposteBonus(def, att, {
    afterParry: true,
    attCommitLevel: s.attCommit.level,
    riposteStreak: def.riposteStreak ?? 0,
  });
  const styleWeatherRipMod = getStyleWeatherModifier(
    def.style,
    ctx.weather,
    ctx.arenaConfig.tags
  ).riposteMod;
  const ripPostParry = performRiposteCheck({
    rng: rng,
    def: def,
    matchup: aGoesFirst ? ctx.matchupD : ctx.matchupA,
    fat: aGoesFirst ? s.fatD : s.fatA,
    penaltyOrBonus:
      (aGoesFirst ? s.defModsD : s.defModsA).ripBonus +
      ctx.weatherEffect.riposteMod +
      (ctx.arenaEventMods?.riposteMod ?? 0) +
      styleRip.ripBonus +
      styleWeatherRipMod +
      prKillDesireRipostePenalty(s),
    curPass: aGoesFirst ? s.passD : s.passA,
    curAntiSynDef: undefined,
  });
  const specRiposteMult = aGoesFirst
    ? (ctx.trainerModsD.riposteDamageMult ?? 1.0)
    : (ctx.trainerModsA.riposteDamageMult ?? 1.0);
  if (def.style === FightingStyle.ParryRiposte) {
    def.riposteStreak = ripPostParry ? addCapped(def.riposteStreak ?? 0, 1, RIPOSTE_STREAK_MAX) : 0;
  }
  if (ripPostParry) {
    executeRiposte({
      events: events,
      rng: rng,
      attacker: att,
      defender: def,
      defTactics: aGoesFirst ? s.tactD : s.tactA,
      defPassive: aGoesFirst ? s.passD : s.passA,
      attLabel: attLabel,
      defLabel: defLabel,
      specialtyRiposteMult: specRiposteMult,
      extraDmg: styleRip.dmgBonus,
      weather: ctx.weather,
    });
    stampRiposteSources(s);
  } else {
    stampFailedRiposte(s, defLabel);
  }
}

/**
 * Canon: a successful dodge opens a counter window — the defender checks
 * riposte at a small penalty vs a parry-triggered counter (a parry positions
 * better). Shares the post-parry mod bag minus parry-specific bonuses.
 */
function handleSuccessfulDodge(s: OffenseDefenseCtx): void {
  const { ctx, aGoesFirst, att, def, attLabel, defLabel, events } = s;
  const { rng } = ctx;

  const styleRip = styleRiposteBonus(def, att, {
    afterParry: false,
    attCommitLevel: s.attCommit.level,
    riposteStreak: def.riposteStreak ?? 0,
  });
  const styleWeatherRipMod = getStyleWeatherModifier(
    def.style,
    ctx.weather,
    ctx.arenaConfig.tags
  ).riposteMod;
  const ripPostDodge = performRiposteCheck({
    rng: rng,
    def: def,
    matchup: aGoesFirst ? ctx.matchupD : ctx.matchupA,
    fat: aGoesFirst ? s.fatD : s.fatA,
    penaltyOrBonus:
      (aGoesFirst ? s.defModsD : s.defModsA).ripBonus +
      DODGE_RIPOSTE_MOD +
      ctx.weatherEffect.riposteMod +
      (ctx.arenaEventMods?.riposteMod ?? 0) +
      styleRip.ripBonus +
      styleWeatherRipMod +
      prKillDesireRipostePenalty(s),
    curPass: aGoesFirst ? s.passD : s.passA,
    curAntiSynDef: undefined,
  });
  if (def.style === FightingStyle.ParryRiposte) {
    def.riposteStreak = ripPostDodge ? (def.riposteStreak ?? 0) + 1 : 0;
  }
  if (ripPostDodge) {
    const specRiposteMult = aGoesFirst
      ? (ctx.trainerModsD.riposteDamageMult ?? 1.0)
      : (ctx.trainerModsA.riposteDamageMult ?? 1.0);
    executeRiposte({
      events: events,
      rng: rng,
      attacker: att,
      defender: def,
      defTactics: aGoesFirst ? s.tactD : s.tactA,
      defPassive: aGoesFirst ? s.passD : s.passA,
      attLabel: attLabel,
      defLabel: defLabel,
      specialtyRiposteMult: specRiposteMult,
      extraDmg: styleRip.dmgBonus,
      weather: ctx.weather,
    });
    stampRiposteSources(s);
  } else {
    stampFailedRiposte(s, defLabel);
  }
}

/** Handles a landed attack: defender's defense check, then parry/riposte or hit. */
export function resolveContestedDefense(s: OffenseDefenseCtx): void {
  const { ctx, aGoesFirst, att, def, attLabel, defLabel, events } = s;
  const { rng, phase } = ctx;

  const curDefOE = aGoesFirst ? s.OE_D : s.OE_A;
  const curDefMods = aGoesFirst ? s.defModsD : s.defModsA;
  const curPassD = aGoesFirst ? s.passD : s.passA;
  const curBiasDef = aGoesFirst ? s.biasDefD : s.biasDefA;
  const curDefAL = aGoesFirst ? s.AL_D : s.AL_A;
  const defTacticType = (aGoesFirst ? s.tactD : s.tactA).defTactic;
  const isDodge =
    curDefAL <= 3
      ? false
      : curDefAL >= 7 && defTacticType === 'none'
        ? true
        : defTacticType === 'Dodge';
  const overDef = aGoesFirst
    ? Math.min(TACTIC_OVERUSE_CAP, ctx.tacticStreakD)
    : Math.min(TACTIC_OVERUSE_CAP, ctx.tacticStreakA);
  const curAntiSynDef = getStyleAntiSynergy(
    def.style,
    (aGoesFirst ? s.tactD : s.tactA).offTactic,
    (aGoesFirst ? s.tactD : s.tactA).defTactic
  );

  const extraDefPenalty = computeExtraDefPenalty(s);

  const killDesire = aGoesFirst
    ? (s.fA.activePlan.phases?.[s.phaseKey]?.killDesire ?? s.fA.activePlan.killDesire ?? 5)
    : (s.fD.activePlan.phases?.[s.phaseKey]?.killDesire ?? s.fD.activePlan.killDesire ?? 5);

  // Canon death spiral: a doomed defender cannot defend — attacks land as
  // normal hits to the vitals until their hit points run out.
  const defCheck = def.doomed
    ? { success: false, type: 'PARRY' as const }
    : performDefenseCheck({
        rng: rng,
        def: def,
        curDefOE: curDefOE,
        matchup: aGoesFirst ? ctx.matchupD : ctx.matchupA,
        fat: aGoesFirst ? s.fatD : s.fatA,
        curDefMods: curDefMods,
        curPassD: curPassD,
        curBiasDef: curBiasDef,
        overDef: overDef,
        isDodge: isDodge,
        curAntiSynDef: curAntiSynDef,
        curOffMods: s.curOffMods,
        ctx: ctx,
        attacker: att,
        attKD: killDesire,
        extraDefPenalty: extraDefPenalty,
      });

  if (defCheck.success) {
    events.push({ type: 'DEFENSE', actor: defLabel, result: defCheck.type });
    if (isDodge) {
      handleSuccessfulDodge(s);
    } else {
      handleSuccessfulDefense(s);
    }
    att.consecutiveHits = 0;
  } else {
    executeHit({
      events: events,
      rng: rng,
      attacker: att,
      defender: def,
      attTactics: aGoesFirst ? s.tactA : s.tactD,
      attOffMods: s.curOffMods,
      attPassive: s.curPassA,
      attLabel: attLabel,
      defLabel: defLabel,
      stylePhase: s.stylePhase,
      phase: phase,
      attKD: killDesire,
      attOE: s.curAttOE,
      attAL: s.curAttAL,
      attMatchup: aGoesFirst ? ctx.matchupA : ctx.matchupD,
      ctx: ctx,
      defPassive: curPassD,
    });
  }
}
