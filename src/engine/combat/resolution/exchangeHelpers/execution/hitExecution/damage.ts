/**
 * Hit damage pipeline — pre-armor roll, armor/multiplier chain, and the
 * shield/protect landing-damage application with its event emit.
 */
import type { CombatEvent } from '@/types/combat.types';
import type { FighterState } from '../../../types';
import type { ResolutionContext } from '../../../types';
import { resolveEffectiveTactics } from '../../../tactics';
import { getOffensiveTacticMods } from '../../../../mechanics/tacticResolution';
import { getStylePassive } from '@/engine/stylePassives';
import {
  computeHitDamage,
  rollHitLocation,
  applyProtectMod,
  applyFlatMitigation,
  applyShieldZoneMod,
  HIT_LOCATIONS,
  VITAL_LOCATIONS,
} from '../../../../mechanics/combatDamage';
import type { HitLocation } from '../../../../mechanics/combatDamage';
import { FightingStyle } from '@/types/shared.types';
import { SHIELD_COVERAGE } from '@/data/equipment';
import { weaponDamageBonus } from '../../../../mechanics/weaponStats';
import {
  ATT_CRIT_COEFF,
  CRIT_DAMAGE_MULT,
  CRIT_EXTRA_VALUE_MIN_DAMAGE,
  AB_ARMOR_BYPASS_MAX,
  AB_ARMOR_BYPASS_DF_DIVISOR,
  COMMIT_DAMAGE_MULT,
  DISARM_UNARMED_WEAPON_ID,
  FAVORITE_WEAPON_CRIT_CHANCE,
  DAMAGE_MODEL,
} from '@/constants/combat';
import { isWieldingFavoriteWeapon } from '@/engine/favorites/favorites';
import { recordWeaponCrit, recordWeaponExtraValueHit } from '../../../weaponChart';
import { getStyleWeatherModifier } from '@/constants/arena';
import { accumulateGuardBreak } from '../../../guardBreak';
import { accumulateBleed } from '../../../bleed';
import { tryDisarm, tryWeaponBreak } from '../../../disarm';
import { getMomentumDamageBonus, getWsAttritionBonus } from '../../../tempoMechanics';
import {
  getFrontloadMult,
  getStCritChanceBonus,
  getStCritDamageBonus,
  getExecuteBonus,
} from '../../../strikingAttack';

interface ComputePreArmorDamageArgs {
  rng: () => number;
  attacker: FighterState;
  defender: FighterState;
  attTactics: ReturnType<typeof resolveEffectiveTactics>;
  attOffMods: ReturnType<typeof getOffensiveTacticMods>;
  attPassive: ReturnType<typeof getStylePassive>;
}

/** Location roll + raw pre-mitigation damage with tactic/passive/momentum bonuses; also ticks doomed-vitals, guard-break, and bleed state. */
export function computePreArmorDamage(args: ComputePreArmorDamageArgs): {
  hitLoc: HitLocation;
  preArmor: number;
} {
  const { rng, attacker, defender, attTactics, attOffMods } = args;
  const { attPassive } = args;
  let hitLoc: HitLocation = rollHitLocation(rng, attTactics.target, defender.activePlan.protect);

  // Death spiral (canon): the doomed fighter's hit points are run down by
  // normal attacks to the vital areas — every landed blow strikes a vital.
  if (defender.doomed) {
    const vital = VITAL_LOCATIONS[Math.floor(rng() * VITAL_LOCATIONS.length)];
    if (vital) hitLoc = vital;
  }

  if (attacker.style === FightingStyle.AimedBlow) {
    const locIdx = HIT_LOCATIONS.indexOf(hitLoc);
    if (locIdx > 0) hitLoc = HIT_LOCATIONS[locIdx - 1] as HitLocation;
  }

  let preArmor = computeHitDamage(rng, {
    st: attacker.attributes.ST,
    damageClass:
      attacker.derived.damage +
      attOffMods.dmgBonus +
      attPassive.dmgBonus +
      weaponDamageBonus(attacker.weaponId, attacker.style) +
      (attacker.weaponId === DISARM_UNARMED_WEAPON_ID ? (attacker.unarmedDmgBonus ?? 0) : 0),
    weaponId: attacker.weaponId,
    location: hitLoc,
  });

  preArmor += getMomentumDamageBonus(attacker.style, attacker.momentum, defender.style);
  preArmor += getWsAttritionBonus(attacker.style);

  if (attacker.style === FightingStyle.BashingAttack) {
    defender.parDegrade = accumulateGuardBreak(defender.parDegrade ?? 0);
  }

  if (attacker.style === FightingStyle.SlashingAttack) {
    defender.bleedStacks = accumulateBleed(defender.bleedStacks ?? 0);
  }

  return { hitLoc, preArmor };
}

/** Apply canon additive armor+helm soak to rolled damage (AB bypasses a DF-scaled fraction). */
export function applyDamageMultipliers(
  preArmor: number,
  attacker: FighterState,
  defender: FighterState,
  ctx: ResolutionContext | undefined,
  hitLoc?: HitLocation
): number {
  const postFlat = applyFlatMitigation({
    damage: preArmor,
    armorId: defender.armorId,
    helmId: defender.helmId,
    weaponId: attacker.weaponId,
    location: hitLoc,
  });

  let rawDamage: number;
  if (attacker.style === FightingStyle.AimedBlow) {
    const bypass = Math.max(
      0,
      Math.min(AB_ARMOR_BYPASS_MAX, attacker.attributes.DF / AB_ARMOR_BYPASS_DF_DIVISOR)
    );
    rawDamage = Math.round(postFlat + bypass * (preArmor - postFlat));
  } else {
    rawDamage = postFlat;
  }

  const weatherDamageMult = ctx?.weatherEffect?.damageMult ?? 1.0;
  const styleWeatherMod = ctx?.arenaConfig
    ? getStyleWeatherModifier(attacker.style, ctx.weather, ctx.arenaConfig.tags)
    : { damageMult: 1.0 };

  const totalDamageMult = weatherDamageMult * styleWeatherMod.damageMult;
  rawDamage = Math.round(rawDamage * totalDamageMult);

  if (attacker.committed) {
    rawDamage = Math.round(rawDamage * COMMIT_DAMAGE_MULT);
  }

  const defSpecDamageMult = ctx
    ? defender.label === 'A'
      ? (ctx.trainerModsA.damageReceivedMult ?? 1.0)
      : (ctx.trainerModsD.damageReceivedMult ?? 1.0)
    : 1.0;
  rawDamage = Math.round(rawDamage * defSpecDamageMult);

  rawDamage = Math.round(rawDamage * getFrontloadMult(attacker.style, ctx?.exchange ?? 0));
  rawDamage += getExecuteBonus(attacker.style, defender.hp, defender.maxHp);

  return rawDamage;
}

interface MaybeBreakWeaponArgs {
  events: CombatEvent[];
  rng: () => number;
  attacker: FighterState;
  attLabel: 'A' | 'D';
  defender: FighterState;
  ctx?: ResolutionContext;
}

/** V31 canon (DN-C8): a fragile weapon can snap when the blow clangs off
 *  the defender's armor — the destroyed id is gone for the bout. */
function maybeBreakWeapon(args: MaybeBreakWeaponArgs): void {
  tryWeaponBreak({
    events: args.events,
    rng: args.rng,
    attacker: args.attacker,
    attLabel: args.attLabel,
    defArmorId: args.defender.armorId,
    ctx: args.ctx,
  });
}

interface ApplyHitAndCountersArgs {
  events: CombatEvent[];
  rng: () => number;
  /** Isolated disarm-roll stream (ctx.disarmRng); falls back to rng. */
  disarmRng?: () => number;
  /** Resolution context — the disarm swap refreshes ctx.weaponReq*. */
  ctx?: ResolutionContext;
  rawDamage: number;
  hitLoc: HitLocation;
  attacker: FighterState;
  defender: FighterState;
  attPassive: ReturnType<typeof getStylePassive>;
  attLabel: 'A' | 'D';
  defLabel: 'A' | 'D';
}

/** Roll crit (suppressed on doomed victims), apply shield/protect mitigation, and emit the hit/counter events. */
export function applyHitAndCounters(args: ApplyHitAndCountersArgs): {
  damage: number;
  isCrit: boolean;
  rawDamage: number;
} {
  const { events, rng, hitLoc, attacker } = args;
  let { rawDamage } = args;
  const { defender, attPassive, attLabel, defLabel } = args;
  // Canon: a doomed victim is run down by *normal, non-critical* attacks —
  // crits are suppressed while running out the doomed fighter's hp.
  const effectiveCritChance = defender.doomed
    ? 0
    : attPassive.critChance +
      getStCritChanceBonus(attacker.style) +
      attacker.skills.ATT * ATT_CRIT_COEFF +
      (isWieldingFavoriteWeapon(attacker.favorites, attacker.weaponId)
        ? FAVORITE_WEAPON_CRIT_CHANCE
        : 0);
  const isCrit = effectiveCritChance > 0 && rng() < effectiveCritChance;
  if (isCrit) {
    recordWeaponCrit(attacker);
    rawDamage = Math.round(rawDamage * (CRIT_DAMAGE_MULT + getStCritDamageBonus(attacker.style)));
  }

  const defShieldCov =
    SHIELD_COVERAGE[defender.shieldId ?? ''] ?? SHIELD_COVERAGE[defender.weaponId ?? ''];
  const postShieldDamage = applyShieldZoneMod(rawDamage, hitLoc, defShieldCov);
  const preScaleDamage = applyProtectMod(postShieldDamage, hitLoc, defender.activePlan.protect);
  // Master damage scale — measurement knob (DAMAGE_MODEL.SCALE, default 1).
  // Post-mitigation so flat armor soak doesn't distort the dose-response:
  // the experiment is "fights last proportionally longer", honestly.
  const damage =
    DAMAGE_MODEL.SCALE !== 1
      ? Math.max(1, Math.round(preScaleDamage * DAMAGE_MODEL.SCALE))
      : preScaleDamage;

  // Fourth chart column (canon "extra value" hits): a crit whose applied
  // damage cleared the EV line — recorded alongside the crit tally.
  if (isCrit && damage >= CRIT_EXTRA_VALUE_MIN_DAMAGE) {
    recordWeaponExtraValueHit(attacker);
  }

  if (isCrit) {
    events.push({
      type: 'HIT',
      actor: attLabel,
      target: defLabel,
      location: hitLoc,
      value: rawDamage,
      metadata: { crit: true, appliedDamage: damage },
    });
  } else {
    events.push({
      type: 'HIT',
      actor: attLabel,
      target: defLabel,
      location: hitLoc,
      value: rawDamage,
      metadata: { appliedDamage: damage },
    });
  }

  defender.hp -= damage;
  defender.hitsTaken++;
  attacker.hitsLanded++;
  attacker.consecutiveHits++;
  defender.consecutiveHits = 0;
  if (hitLoc.includes('arm')) defender.armHits++;
  if (hitLoc.includes('leg')) defender.legHits++;
  tryDisarm({
    events: events,
    rng: args.disarmRng ?? rng,
    defender: defender,
    defLabel: defLabel,
    hitLoc: hitLoc,
    damage: damage,
    isCrit: isCrit,
    ctx: args.ctx,
  });
  maybeBreakWeapon({
    events: events,
    rng: args.disarmRng ?? rng,
    attacker: attacker,
    attLabel: attLabel,
    defender: defender,
    ctx: args.ctx,
  });

  return { damage, isCrit, rawDamage };
}
