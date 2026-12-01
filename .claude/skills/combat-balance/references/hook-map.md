# Hook Map — where a per-style mechanic plugs in

Line numbers drift; trust the **symbols** and confirm with `grep`. Memory note:
if a symbol here no longer exists, the engine moved — re-ground before editing.

## The two balance layers

| What                                 | File                                     | Symbol                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Absolute power (per-style level)     | `src/engine/warrior/skillBreakpoints.ts` | `STYLE_PENALTIES` — `[ATT,PAR,DEF,INI,RIP,DEC]` per style; applied in `computeBaseSkills`                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Matchup matrix (rock-paper-scissors) | `src/constants/combat/combat/matchup.ts` | `MATCHUP_MATRIX`, `getMatchupBonus(att, def)`, `findAntisymmetryViolations(tol)`, `STYLE_ORDER`                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| World-only level (per-style floor)   | `src/engine/warrior/skillBreakpoints.ts` | `STYLE_SKILL_FLOORS` — `[ATT,PAR,DEF,INI,RIP,DEC]` minimum per style; applied in `computeBaseSkills`' clamp. Does not touch the all-15s fixture.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Kill rate                            | `src/constants/combat/combat/global.ts`  | `KILL_WINDOW` — every magnitude of `calculateKillWindow`; `SCALE` is the world dial (applied at the vitals kill roll in `hitExecution/killWindow.ts`, next to `deathRateMult`)                                                                                                                                                                                                                                                                                                                                                                          |
| Weapon choice                        | `src/engine/equipment/loadoutFitting.ts` | `fitWeapon` / `getFittedLoadout` / `refitWeapon` — best wieldable weapon for a warrior; canon requirement + suitability data is read, never edited                                                                                                                                                                                                                                                                                                                                                                                                      |
| All tunable magnitudes               | `src/constants/combat/combat/`           | shared constants live in `global.ts`/`balance.ts`/`meta.ts`; **per-style knobs live in `styles/<code>.ts`** (`AB_*`, `BA_PARDEGRADE_*`, `SL_BLEED_*`, `ST_*`, `PR_*`, `PS_COUNTERSTRIKE_ATT`, `WS_ATTRITION_FLOOR`, `LU_MOMENTUM_DMG_COEFF`, … — `styles/index.ts` re-exports through the barrel). Everything still resolves via `@/constants/combat` (`combat.ts` is the barrel). Style behavior: `src/engine/stylePassives/strategies/<style>.ts`, `STYLES` registry in `strategies/index.ts`. Per-style view: `bun run scripts/style-card.ts <code>` |

`getMatchupBonus` is also consumed by `src/engine/matchmaking/schedulingAssistant/`
and `src/engine/narrative/fightAnalysis.ts` — changing the matrix can break their
tests. Run the full suite.

## The validation harness

| What                                                           | File                                                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Guardrail tests (antisymmetry, mirror, 40–60% band, kill-rate) | `src/test/engine/economy/balance.slow.test.ts` (fixture), `worldBalance.slow.test.ts` (world)           |
| Lab tooling                                                    | `scripts/balance-lab.ts`, `scripts/style-probe.ts`, `scripts/world-diag.ts`, `scripts/lab-overrides.ts` |
| Live headless sim                                              | `scripts/simulation-harness.ts`, `scripts/daily_oracle.ts` → `docs/reports/daily-balance-report.md`     |
| Per-style rollups                                              | `src/engine/stats/simulationMetrics.ts` (`stats/styleRollups.ts` removed in V14)                        |

The balance test builds `styleWins`/`styleFights`/`matchupWins` once with identical
`STD_ATTRS`. The mirror cell `matchupWins[s][s]/FIGHTS_PER_MATCHUP` is A-side bias;
`styleWins[s]/styleFights[s]` is absolute power.

## FighterState (per-fight mutable object)

- **Type:** `src/engine/combat/resolution/types.ts` → `interface FighterState`.
- **Built/initialised:** `src/engine/bout/fighterState.ts` (the returned object literal — add your field's default here too).
- **Precedents:** `momentum` (−3..3, tempo), `survivalStrike` (one-exchange flag),
  `counterstrikePrimed` (PS), `parDegrade` (BA), `riposteStreak` (PR), `bleedStacks` (SL).

## The damage pipeline — `executeHit`

`src/engine/combat/resolution/exchangeHelpers/execution/hitExecution/` is split
into `index.ts` (orchestration), `damage.ts` (pre-armor damage, multipliers,
crit/protect/disarm/weapon-break), and `killWindow.ts` (post-hit chain). The
current order is:

1. **Pre-hit short-circuits** — a pending `survivalStrike` riposte can resolve
   first; otherwise low-HP/high-KD attackers flip `committed`.
2. `computePreArmorDamage(...)` (`damage.ts`) — `rollHitLocation`; doomed
   defenders are driven to vitals; **AB** shifts location toward severity;
   `computeHitDamage` uses derived damage + offensive-tactic bonus + style
   passive + weapon bonus/unarmed bonus. **LU** momentum damage and **WS**
   attrition add here; **BA** accumulates `parDegrade`; **SL** accumulates
   `bleedStacks`.
3. `applyDamageMultipliers(...)` — weapon×armor type multiplier, then flat
   armor+helm mitigation. **AB** bypasses a DF-scaled fraction of that flat
   mitigation. Weather/style-weather multipliers, commit multiplier, trainer
   damage-received multiplier, **ST** front-load, and **ST** execute apply in
   that order.
4. `applyHitAndCounters(...)` — crit chance = attacker passive + **ST** crit
   bonus + `ATT_CRIT_COEFF` + favorite-weapon crit (suppressed against doomed
   defenders); crit damage uses `CRIT_DAMAGE_MULT + ST bonus`. Shield-zone and
   protect mitigation produce applied damage; then hp/hit-count mutation,
   disarm, and weapon break.
5. `afterHitEvents(...)` (`killWindow.ts`) — knockdown → momentum shift →
   survival-strike arm → insight roll → kill-window check. Preserve that RNG
   order exactly.
6. Kill flow — vital hits can open death intent, then the death roll marks the
   defender `doomed`; hp depletion without doom takes the infirmary roll and can
   become `DIED_OF_WOUNDS`, otherwise KO. Knockdown still requires the defender
   to survive (`hp > 0`), `hpRatioAfterHit < KNOCKDOWN_HP_RATIO` (0.4), and
   `damageRatio >= KNOCKDOWN_DAMAGE_RATIO` (0.12).

Pure helpers used here live in `src/engine/combat/resolution/`: `tempoMechanics.ts`
(LU/WS), `guardBreak.ts` (BA), `strikingAttack.ts` (ST), `bleed.ts` (SL).
Weapon charting (`weaponChart.ts`) records swings/crits/knockdowns across the
hit and riposte paths.

## Riposte bonuses — `styleRiposteBonus`

`src/engine/combat/resolution/styleRiposteBonus.ts` (extracted from
`resolution.ts`, which re-exports it), **exported** `styleRiposteBonus(def,
att, opts?)` returns `{ ripBonus, dmgBonus }`. It centralises per-style riposte
math (unit-test it directly). Called from
`src/engine/combat/resolution/offenseDefense/defense.ts`:

- **TP** fatigue-exploit: scales with `att.endurance / att.maxEndurance`.
- **PL** momentum-riposte: `def.momentum`, **negated when `att.style === WallOfSteel`**.
- **PR** riposte-master: `opts.afterParry` (counter-on-parry), `opts.attCommitLevel`
  (punish-commitment ladder), `opts.riposteStreak` (light chain).

Called at two sites in `defense.ts`: the **whiff** path (`resolveWhiffRiposte`,
`afterParry:false`) and the **parry** path (`resolveContestedDefense`,
`afterParry:true`). `def.riposteStreak` is updated (PR-gated) at both.

## Other wiring sites in `resolution.ts`

| Hook                   | Where                                                                                                                | Used by                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Per-exchange tick      | `resolveExchange(ctx, fA, fD)` — just before `return events`                                                         | **SL** bleed `tickBleed` (damage both fighters, decay, push a `cause:'BLEED'` event) |
| Attack check (ATT sum) | the `performAttackCheck(...)` call site                                                                              | **PS** counterstrike ATT (consumed + flag cleared here, on the attempt)              |
| Parry-success branch   | `resolveContestedDefense`, `if (defCheck.success) … if (!isDodge)`                                                   | **PS** sets `counterstrikePrimed`; momentum step lives here too                      |
| Defense penalty        | `extraDefPenalty` expression → `performDefenseCheck` (subtracted from **both** parry and dodge in `defenseCheck.ts`) | **BA** folds `def.parDegrade` here                                                   |
| Commit level           | `runCommit` → `CommitResult.level` (`exchangeSubPhases.ts`); threaded onto `OffenseDefenseCtx.attCommit`             | **PR** punish-commitment                                                             |
| Tempo counter          | `momentum` feeds INI `× 2`; steps on parry/whiff (clamped −3..3)                                                     | LU/PL payoffs read it                                                                |

## The main fight loop

`src/engine/simulate/simulationLoop/` (index.ts) calls `resolveExchange` per exchange and
reads `fA.hp`/`fD.hp` after — so a bleed/DoT tick that drives HP to 0 ends the
fight via this check (no extra death handling needed in `resolveExchange`).

## CombatEvent shape (for new events)

`src/types/combat.types.ts` → `CombatEvent`: `{ type, actor:'A'|'D', target?,
value?, location?: string, result?, metadata? }`. `location` is a free string;
follow the `metadata.cause` convention (`'SURVIVAL_STRIKE'`, `'FATAL_DAMAGE'`,
`'BLEED'`).
