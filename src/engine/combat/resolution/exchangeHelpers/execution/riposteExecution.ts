/**
 * Riposte Execution - Execute riposte damage and momentum
 */
import type { CombatEvent } from '@/types/combat.types';
import type { FighterState } from '../../types';
import { resolveEffectiveTactics } from '../../tactics';
import { getStylePassive } from '@/engine/stylePassives';
import {
  computeHitDamage,
  rollHitLocation,
  applyProtectMod,
  applyFlatMitigation,
} from '../../../mechanics/combatDamage';
import { weaponDamageBonus } from '../../../mechanics/weaponStats';
import { recordWeaponSwing } from '../../weaponChart';
import {
  MOMENTUM_CAP,
  MOMENTUM_FLOOR,
  RIPOSTE_DAMAGE_MULT,
  RIPOSTE_ENDURANCE_COST,
  DAMAGE_MODEL,
} from '@/constants/combat';
import { getWeatherEffect } from '../../../mechanics/weatherEffects';
import { addCapped } from '@/utils/math';
import { skillCheck } from '../../../mechanics/combatMath';
import type { WeatherType } from '@/types/shared.types';

interface ExecuteRiposteArgs {
  events: CombatEvent[];
  rng: () => number;
  attacker: FighterState;
  defender: FighterState;
  defTactics: ReturnType<typeof resolveEffectiveTactics>;
  defPassive: ReturnType<typeof getStylePassive>;
  attLabel: 'A' | 'D';
  defLabel: 'A' | 'D';
  specialtyRiposteMult?: number;
  extraDmg?: number;
  /** Bout weather — scales the riposte endurance cost via staminaMult. */
  weather?: WeatherType | string;
}

/**
 * Execute riposte.
 */
export function executeRiposte(args: ExecuteRiposteArgs) {
  const { events, rng, attacker, defender, defTactics } = args;
  const { defPassive, attLabel, defLabel, specialtyRiposteMult = 1.0, extraDmg = 0 } = args;
  // The counter swing is an attack, not a freebie: executing a riposte drains
  // the riposter's endurance (weather-scaled like ordinary attack costs).
  defender.endurance -=
    RIPOSTE_ENDURANCE_COST * getWeatherEffect((args.weather as WeatherType) ?? 'Clear').staminaMult;

  events.push({ type: 'DEFENSE', actor: defLabel, result: 'RIPOSTE' });

  // A counter is still an attack — it can miss. Normal swings pass two gates
  // (attacker craft, then defender shell); the riposte bypasses the shell by
  // construction but must still pass the riposter's own craft gate: the RIP
  // skill check. Canon counters fail in the world precisely because this gate
  // was missing — the turtle's offense was guaranteed while aimed attacks
  // were doubly gated (plan item 7a).
  if (!skillCheck(rng, defender.skills.RIP)) {
    return;
  }

  const ripLoc = rollHitLocation(rng, defTactics.target, attacker.activePlan.protect);
  let ripDmgRaw = computeHitDamage(rng, {
    st: defender.attributes.ST,
    damageClass:
      defender.derived.damage +
      defPassive.dmgBonus +
      weaponDamageBonus(defender.weaponId, defender.style),
    weaponId: defender.weaponId,
    location: ripLoc,
  });
  ripDmgRaw = applyFlatMitigation({ damage: ripDmgRaw, armorId: attacker.armorId, helmId: attacker.helmId, weaponId: defender.weaponId, location: ripLoc });
  ripDmgRaw = Math.round(ripDmgRaw * RIPOSTE_DAMAGE_MULT * specialtyRiposteMult);
  const ripDmgRaw2 = applyProtectMod(ripDmgRaw, ripLoc, attacker.activePlan.protect);
  // Master damage scale (DAMAGE_MODEL.SCALE) applies to ripostes as it does
  // to main hits — counter damage is combat throughput, and exempting it
  // would over-power counter styles at reduced scale.
  const ripDmg =
    (DAMAGE_MODEL.SCALE !== 1
      ? Math.max(1, Math.round(ripDmgRaw2 * DAMAGE_MODEL.SCALE))
      : ripDmgRaw2) + Math.round(extraDmg);

  events.push({ type: 'HIT', actor: defLabel, target: attLabel, location: ripLoc, value: ripDmg });

  attacker.hp -= ripDmg;
  if (attacker.hp <= 0) {
    attacker.downedBy = { cause: 'RIPOSTE', location: ripLoc, weaponId: defender.weaponId };
  }
  attacker.hitsTaken++;
  defender.hitsLanded++;
  defender.ripostes++;
  recordWeaponSwing(defender);
  defender.consecutiveHits++;
  attacker.consecutiveHits = 0;

  // Riposte swings momentum decisively
  const prevDefMom = defender.momentum;
  const prevAttMom = attacker.momentum;
  defender.momentum = addCapped(defender.momentum, 1, MOMENTUM_CAP);
  attacker.momentum = Math.max(MOMENTUM_FLOOR, attacker.momentum - 1);
  if (defender.momentum !== prevDefMom || attacker.momentum !== prevAttMom) {
    events.push({
      type: 'MOMENTUM_SHIFT',
      actor: defLabel,
      target: attLabel,
      value: defender.momentum,
      metadata: { prev: prevDefMom, oppPrev: prevAttMom, oppNew: attacker.momentum },
    });
  }
}
