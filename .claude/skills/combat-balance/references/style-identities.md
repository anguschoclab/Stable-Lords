# The Ten Styles — identity, win condition, penalty shape

Each style wins on a _different axis_. When re-ratcheting after a change, move the
**level** (deepen/lighten penalties) but keep the **shape** — the relative
ordering of `[ATT,PAR,DEF,INI,RIP,DEC]` that encodes the style. The penalty rows
below are the reference shape (confirm current values in `STYLE_PENALTIES`,
`src/engine/warrior/skillBreakpoints.ts` — they get tuned).

Implementation is split: phase/passive/kill/tempo/anti-synergy behavior lives in
`src/engine/stylePassives/strategies/<style>.ts` (some magnitudes scale with
style mastery), while stateful exchange mechanics live in
`src/engine/combat/resolution/`. Read both before calling a win condition
missing or duplicated.

Archetypes (drive attribute generation + trait synergy): **Cunning** (AB/PR/PS/PL,
WT·DF·WL) · **Agile** (LU/SL, SP·DF·WT) · **Brutal** (BA/ST, ST·CN·SZ) · **Tank**
(TP/WS, CN·WL·SZ).

| Style                | Win axis            | Win condition (implemented)                                                                                                                                                                                                                                             | Penalty shape to preserve `[ATT,PAR,DEF,INI,RIP,DEC]`                                                                                                           |
| -------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AB** Aimed Blow    | precision           | Inherent **called shot**: targeted-shot ATT/crit passives, DF-scaled armor-mitigation bypass + hit-location shift toward severity; **gap-finder**: DF×gap-scaled ATT bonus when defender PAR > AB's ATT (`aimedBlowShellGapBonus` — the shell counter, canon vs TP/WS). | `[-21,-8,-11,-9,-6,+1]` — low ATT is the _cost_ of precision; the payoffs are the identity.                                                                     |
| **BA** Bashing       | guard erosion       | **Guard-break**: each landed hit adds `parDegrade` to the defender, eroding parry+dodge; consecutive-hit momentum damage/streak ATT and explicit anti-TP pressure sit in the BA strategy.                                                                               | `[-8,-11,-14,-2,-5,0]` — brutal light penalties, INI high for the archetype. Already strong: re-ratchet ATT after buffs.                                        |
| **LU** Lunging       | aggressive tempo    | **Tempo burst**: momentum-scaled damage pressure (negated by WS), first-exchange initiative/mastery edge, opening kill bonus, and high endurance burn.                                                                                                                  | `[-6,-8,-11,-3,-3,0]` — INI is the identity; aging hits it hard (the speed cliff).                                                                              |
| **PL** Parry-Lunge   | reactive tempo      | **Reactive tempo**: hits-taken > hits-landed primes counter ATT/INI, plus momentum-riposte pressure (WS-gated) — distinct from LU's raw-damage tempo.                                                                                                                   | `[-8,-3,-10,-5,-4,0]` — balanced; riposte-leaning.                                                                                                              |
| **PR** Parry-Riposte | counter the brawler | **Counter-on-parry** (frequency, gated downward at low KD) + **punish-commitment** (damage ∝ attacker commit level) + **light chain**; the strategy also carries opening ATT, parry, and riposte-streak passives.                                                       | `[-12,-5,-13,-6,-1,-1]` — RIP is the **least-penalised** skill. Never deepen RIP past the others.                                                               |
| **PS** Parry-Strike  | defend → strike     | **Parry primes a counterstrike**: ATT bonus on the next attack, then clears; the strategy adds the defensive shell/counter ATT shape.                                                                                                                                   | `[-9,-7,-12,-5,-5,0]` — defensive; low ATT/INI. The counterstrike is a to-hit help, not damage.                                                                 |
| **SL** Slashing      | attrition / DoT     | **Bleed** stacks tick + decay each exchange; the strategy adds flurry ATT/damage, flurry kill pressure, and high endurance burn.                                                                                                                                        | `[-7,-10,-11,-2,-7,-2]` — INI kept as identity; everything else heavy.                                                                                          |
| **ST** Striking      | all-in burst        | **Front-load** (decays by exchange) + **crit specialist** + **execute** (vs low-HP foes); the strategy adds hit-streak ATT and direct-damage/kill pressure.                                                                                                             | `[-10,-9,-12,-7,-4,+1]` — ATT-led damage dealer. High variance; re-ratchet ATT after buffs. Note: its lethality removes knockdowns vs low-HP foes.              |
| **TP** Total Parry   | outlast → punish    | **Outlast → punish**: strong parry shell with late-phase mastery scaling; as the opponent tires, TP's riposte chance + damage rise.                                                                                                                                     | `[-15,-2,-15,-6,-4,-2]` — PAR **buff** is the identity. Crippled ATT is intended; do not "fix" it with ATT.                                                     |
| **WS** Wall of Steel | anti-tempo brick    | **Immovable**: negates LU/PL momentum payoffs aimed at it + a small attrition floor; **standing guard** (`WS_WALL_PAR` from exchange 0), exchange-built wall defense, and **wall harmony** when resolved OE equals KD.                                                  | `[-6,-5,-10,0,-3,-2]` — INI is its _least_-penalised skill. World strength comes from its floors `[11,3,1,16,1,1]`: the whirl is drilled, not derived from wit. |

## Cross-cutting notes

- **The matchup matrix** (`MATCHUP_MATRIX`) encodes the rock-paper-scissors between
  these axes (e.g. ST is prey to TP/WS who outlast/deny it; BA cracks defensive
  walls; WS breaks LU/PL snowballs). Keep it antisymmetric; it is _not_ where a
  style's overall strength is set.
- **Favorites / traits / aging** are additional identity-preserving levers (see the
  decoupling work): favorite-weapon mastery routes a `+1` to a style-flavored axis;
  trait generation is archetype-gated so traits amplify identity rather than adding
  matrix-invisible noise; aging trades lost SP/DF for WL-scaled DEF so veterans
  drift to a patient profile instead of just declining.
- **Skill floors** (`STYLE_SKILL_FLOORS`): BA `[14,4,8,9,1,1]` and ST
  `[6,1,1,9,1,1]` (get the blow in first and land it), LU `[10,1,1,10,1,1]` and
  SL `[9,3,7,11,1,1]` (drilled tempo), PS `[1,4,1,1,9,1]` (parry shell +
  strike-back), WS as above. Floors are the world-only level knob — raise or
  lower one to move a style in the deployed population without touching the
  fixture. Keep them on signature skills and below the fixture's value.
- **Weapons:** warriors carry the best weapon they can wield, not always the
  classic (`loadoutFitting.ts`). A style whose archetype rarely meets its
  favorite's requirements (WS/Morning Star, AB/Quarterstaff) mostly fights with
  something else — balance against that, not the classic loadout.
- **Re-ratchet target:** every style's overall win rate in **[0.40, 0.60]** with the
  spread ≤ ~20pp, on the fixture and in the world. After any mechanic change, all
  ten must still land in band — not just the one you touched. Do not chase 50%:
  the world should keep a top and a bottom that counters can move (2026-09 world:
  TP/PR ~54–55 down to WS/SL ~44–45, and every style with a losing matchup —
  worst cells 28–45%, e.g. BA beats TP, ST beats BA, PS beats ST).
