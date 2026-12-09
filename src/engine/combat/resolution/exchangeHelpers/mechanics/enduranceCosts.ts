/**
 * Endurance Costs - Apply endurance costs and check for exhaustion
 */
import type { CombatEvent } from '@/types/combat.types';
import type { FighterState } from '../../types';
import { FightingStyle } from '@/types/shared.types';
import type { ResolutionContext } from '../../types';
import { enduranceCost, wornMassEnduranceDrain } from '../../../mechanics/combatFatigue';
import { twoHandedParryEnduranceMult } from '../../../mechanics/weaponStats';
import { PSYCH_STATE_MODS } from '../../../mechanics/conditionEngine';
import { getEnduranceMult } from '@/engine/stylePassives';
import {
  DEFENDER_ENDURANCE_DISCOUNT,
  EXHAUSTION_STOP_HP_RATIO,
  TP_ATTACKER_ENDURANCE_TAX,
} from '@/constants/combat';
import { getItemById } from '@/data/equipment/equipment.utils';
import { rollWillCheck } from '../../../mechanics/willChecks';
import { applyEnduranceRecovery } from './enduranceRecovery';

interface ApplyEnduranceCostsArgs {
  events: CombatEvent[];
  ctx: ResolutionContext;
  fA: FighterState;
  fD: FighterState;
  aGoesFirst: boolean;
  curAttOE: number;
  curAttAL: number;
  curAttWepReq: { endurancePenalty: number };
  curDefWepReq: { endurancePenalty: number };
  OE_D: number;
  AL_D: number;
  OE_A: number;
  AL_A: number;
}

/**
 * Apply endurance costs.
 */
export function applyEnduranceCosts(args: ApplyEnduranceCostsArgs) {
  const { events, ctx, fA, fD, aGoesFirst } = args;
  const { curAttOE, curAttAL, curAttWepReq, curDefWepReq, OE_D } = args;
  const { AL_D, OE_A, AL_A } = args;
  const att = aGoesFirst ? fA : fD;
  const def = aGoesFirst ? fD : fA;

  const {
    arenaEndMult,
    psychEndMultA,
    psychEndMultD,
    traitEndMultAtt,
    traitEndMultDef,
    attEquipEndMult,
    defEquipEndMult,
  } = enduranceMultipliers(ctx, fA, fD, att, def);

  // TP scumming tax (item 7): attacking into a Total Parry shell is
  // inherently exhausting — canon "scumming". The tax is defender-aware and
  // attacker-sided: it drains the attacker faster regardless of their tempo,
  // which is what lets TP's fatigue-exploit payoffs activate against patient
  // attackers (the WS-vs-TP structural void fix).
  const scumTax = def.style === FightingStyle.TotalParry ? TP_ATTACKER_ENDURANCE_TAX : 1;
  att.endurance -= Math.round(
    enduranceCost(curAttOE, curAttAL, ctx.weather) *
      getEnduranceMult(att.style) *
      scumTax *
      curAttWepReq.endurancePenalty *
      (att.encumbrancePenalty?.enduranceMult ?? 1) *
      attEquipEndMult *
      arenaEndMult *
      (aGoesFirst ? psychEndMultA : psychEndMultD) *
      traitEndMultAtt +
      wornMassEnduranceDrain(att.armorId, att.helmId, att.shieldId)
  );

  def.endurance -= Math.max(
    1,
    Math.round(
      enduranceCost(aGoesFirst ? OE_D : OE_A, aGoesFirst ? AL_D : AL_A, ctx.weather) *
        DEFENDER_ENDURANCE_DISCOUNT *
        getEnduranceMult(def.style) *
        curDefWepReq.endurancePenalty *
        (def.encumbrancePenalty?.enduranceMult ?? 1) *
        defEquipEndMult *
        arenaEndMult *
        (aGoesFirst ? psychEndMultD : psychEndMultA) *
        traitEndMultDef +
        wornMassEnduranceDrain(def.armorId, def.helmId, def.shieldId)
    )
  );

  // Canon in-bout recovery: each fighter recovers on a quiet beat of their
  // own — low OE+AL catches the breath (applied after this beat's costs).
  applyEnduranceRecovery(fA, OE_A, AL_A);
  applyEnduranceRecovery(fD, OE_D, AL_D);

  // Canon fatigue barks: crossing a tier surfaces one FATIGUE event per tier
  // per bout — the narrator turns it into "breathing heavily" / "barely able
  // to defend himself". Checked after recovery so the ratio is the true one.
  emitFatigueBark(events, fA);
  emitFatigueBark(events, fD);

  checkExhaustionStoppage(events, fA, fD, ctx.rng);
}

/**
 * Gather the multiplicative endurance-cost modifiers: arena surface, psych
 * state, trait statics, and armor/helm equipment mods for both fighters.
 */
function enduranceMultipliers(
  ctx: ResolutionContext,
  fA: FighterState,
  fD: FighterState,
  att: FighterState,
  def: FighterState
) {
  const arenaEndMult = ctx.surfaceMod?.enduranceMult ?? 1;
  const psychEndMultA = PSYCH_STATE_MODS[fA.psychState]?.enduranceCostMult ?? 1;
  const psychEndMultD = PSYCH_STATE_MODS[fD.psychState]?.enduranceCostMult ?? 1;
  const traitEndMultAtt = att.staticEnduranceMult ?? 1;
  const traitEndMultDef = def.staticEnduranceMult ?? 1;

  // Equipment endurance cost modifiers (armor + helm)
  const attArmor = att.armorId ? getItemById(att.armorId) : undefined;
  const attHelm = att.helmId ? getItemById(att.helmId) : undefined;
  const attEquipEndMult = (attArmor?.enduranceCostMod ?? 1.0) * (attHelm?.enduranceCostMod ?? 1.0);
  const defArmor = def.armorId ? getItemById(def.armorId) : undefined;
  const defHelm = def.helmId ? getItemById(def.helmId) : undefined;
  const defEquipEndMult =
    (defArmor?.enduranceCostMod ?? 1.0) *
    (defHelm?.enduranceCostMod ?? 1.0) *
    // V24 canon (Assur): 2-handed weapons "break often when used to parry"
    // — defending with a two-hander costs extra endurance.
    twoHandedParryEnduranceMult(def.weaponId);

  return {
    arenaEndMult,
    psychEndMultA,
    psychEndMultD,
    traitEndMultAtt,
    traitEndMultDef,
    attEquipEndMult,
    defEquipEndMult,
  };
}

/** Endurance ratios at which the fatigue bark fires — mirrored by the
 *  narrator's fatigueLine thresholds (≤0.3 winded, ≤0.15 spent). */
const FATIGUE_TIER_MODERATE = 0.3;
const FATIGUE_TIER_SEVERE = 0.15;

function emitFatigueBark(events: CombatEvent[], f: FighterState) {
  const ratio = f.endurance / f.maxEndurance;
  const tier = ratio <= FATIGUE_TIER_SEVERE ? 2 : ratio <= FATIGUE_TIER_MODERATE ? 1 : 0;
  if (tier > (f.fatigueTierWarned ?? 0)) {
    f.fatigueTierWarned = tier as 0 | 1 | 2;
    events.push({ type: 'FATIGUE', actor: f.label, value: Math.max(0, ratio) });
  }
}

/**
 * Safety stoppage: a collapsed fighter only ends the bout when also hurt below
 * the defenselessness threshold. A fighter who merely gassed out keeps fighting
 * under fatigue penalties until hurt, KO'd, or decided by the judges.
 */
function checkExhaustionStoppage(
  events: CombatEvent[],
  fA: FighterState,
  fD: FighterState,
  rng: () => number
) {
  const collapsedA = fA.endurance <= 0;
  const collapsedD = fD.endurance <= 0;
  if (!(collapsedA || collapsedD) || events.some((e) => e.result === 'Kill' || e.result === 'KO')) {
    return;
  }
  // A downed fighter (hp ≤ 0) is a KO/Kill for emitDownedBoutEnd, not a
  // stoppage candidate — evaluating the collapse here would mask the down.
  if (fA.hp <= 0 || fD.hp <= 0) return;
  // Canon will check: a collapsed, hurt fighter rolls once per bout against
  // will + killDesire — passing grants the reprieve and they fight on.
  const willHolds = (f: FighterState) => {
    if (f.willChecked) return false;
    f.willChecked = true;
    return rollWillCheck(f.attributes.WL, f.activePlan?.killDesire ?? 5, rng);
  };
  const hurtA = collapsedA && fA.hp < fA.maxHp * EXHAUSTION_STOP_HP_RATIO && !willHolds(fA);
  const hurtD = collapsedD && fD.hp < fD.maxHp * EXHAUSTION_STOP_HP_RATIO && !willHolds(fD);
  if (hurtA && hurtD) {
    // Double collapse of two already-beaten fighters — the rare mutual draw.
    events.push({
      type: 'BOUT_END',
      actor: 'A',
      result: 'Exhaustion',
      metadata: { cause: 'FATIGUE_COLLAPSE' },
    });
  } else if (hurtA || hurtD) {
    const collapsed = hurtA ? fA : fD;
    const cause = collapsed.hp < collapsed.maxHp * 0.15 ? 'FATIGUE_COLLAPSE' : undefined;
    events.push({
      type: 'BOUT_END',
      actor: hurtA ? 'A' : 'D',
      result: 'Stoppage',
      metadata: cause ? { cause } : undefined,
    });
  }
}
