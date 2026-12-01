---
name: combat-balance
description: >-
  Methodology and exact code map for changing combat balance or fighting-style
  mechanics in the Stable Lords engine. Use this whenever the task touches
  fighting styles, win conditions, the matchup matrix, STYLE_PENALTIES, style
  passives, weapon/favorite effects, the balance harness, or adding / tuning /
  nerfing / buffing any per-style combat mechanic — even when the user only says
  "rebalance X", "make style Y stronger", "why is Z overpowered", "add a mechanic
  to <style>", or is editing src/engine/combat, src/engine/warrior/skillCalc.ts, or
  src/constants/combat. Reach for it before writing any combat-engine change so
  the two balance layers stay decoupled and the guardrail harness stays green.
---

# Stable Lords — Combat Balance

This engine reached a stable state by separating two concerns that used to be
tangled. Almost every balance mistake here comes from re-tangling them, or from
skipping the regression gate. This skill keeps you on the rails.

**Tooling:** Bun, not npm/node. Run one test file with `bun run test <path>`;
typecheck with `bun run type-check`. Wrap paths with
spaces in double quotes.

## The one idea: two orthogonal layers

| Concern                                                    | Lives in                                                                                                                                     | Means                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Absolute power** — is a style globally over/under-tuned? | `STYLE_PENALTIES` (+ `STYLE_SKILL_FLOORS` for the world) in `src/engine/warrior/skillBreakpoints.ts` (`[ATT,PAR,DEF,INI,RIP,DEC]` per style) | how strong a style is _on average_ |
| **Matchup identity** — who counters whom?                  | `MATCHUP_MATRIX` in `src/constants/combat/combat/matchup.ts`                                                                                 | the rock-paper-scissors edges      |

The matrix is kept **near-antisymmetric** (if A beats B by +x, B is −x vs A). Its
job is _only_ relative matchups. The moment you encode "style X is weak" by making
its whole matrix row negative, you have smuggled absolute power into the wrong
layer — and every later matchup tune fights that distortion. Fix _power_ in
`STYLE_PENALTIES`; fix _matchups_ in the matrix. Never cross them.

A guardrail enforces this: `findAntisymmetryViolations()` in
`src/constants/combat/combat/matchup.ts` (re-exported through `@/constants/combat`)
fails the balance harness if any matrix pair sums outside ±1. If you change the
matrix and it trips, you put power in the wrong place.

## Two populations, two guardrails

Balance is certified on **two surfaces**, and they do not move together:

| Surface     | What it is                                                                            | Guardrail                                                                                    |
| ----------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Fixture** | identical all-15s warriors (105 pts), default plans                                   | `src/test/engine/economy/balance.slow.test.ts`                                               |
| **World**   | what players meet: 70–90 pt warriors, fitted weapons, training, AI plans, matchmaking | `src/test/engine/economy/worldBalance.slow.test.ts` + `docs/reports/daily-balance-report.md` |

The fixture isolates mechanics; the world is the truth. They diverge because
`STYLE_PENALTIES` are sized for 105-point attribute sums — real warriors' raw
skills mostly sit _below_ the penalty, on the clamp floor. Consequences:

- A penalty change to a skill that is floored in the world moves the fixture
  and **does nothing in the world**. Check before tuning: `scripts/style-probe.ts`
  prints each style's effective skills on a world snapshot.
- The world-only lever is **`STYLE_SKILL_FLOORS`** (`skillBreakpoints.ts`): the
  minimum a style's signature skills take whatever the attributes. A floor only
  touches warriors below it, so it leaves the fixture exactly unchanged — keep
  every floor below the fixture's value for that skill (a test enforces this).
- A **style strategy** (`src/engine/stylePassives/strategies/<style>.ts` — one file per style, `STYLES` registry in `strategies/index.ts`) moves both surfaces. The strategy owns tempo/endurance, passive bonuses, kill mechanics, and anti-synergy; stateful exchange helpers still live in `src/engine/combat/resolution/`.

So: lift a style that is weak only in the world with a floor; move a style
that is off on both surfaces with its penalty row or passive; re-ratchet the
fixture with penalties.

**Measure, don't guess** (all read-only, none need a dev server):

- `bun run scripts/balance-lab.ts snap.json` — fixture + world-snapshot win
  rates and kill rate in ~3 s. `LAB='{"floor":{"WS":[11,3,1,16,1,1]}}'` tries a
  change without editing source (`scripts/lab-overrides.ts` lists the keys).
- `SNAP=snap.json bun run scripts/world-diag.ts 1000 12345` — the real world
  run (~100 s): matchup matrix, win rate by career stage and era, population
  share by era, kills; also writes the snapshot the lab reads.
- The snapshot proxy exaggerates gaps (random pairing, no survivorship
  feedback) — use it to rank options, then confirm in the world on 3 seeds
  (12345 / 777 / 2024). Seed noise is about ±2pp per style, ±1pp on kills.

Before tuning a weak style, rule out the non-balance causes that were behind
the 2026-09 pass: warriors carrying a weapon they cannot wield
(`src/engine/equipment/loadoutFitting.ts` now fits one), a modifier applied twice, or a stat being
read with the wrong meaning (`derivedStats.hp` is max HP, not a health %).

## The fixture harness

`src/test/engine/economy/balance.slow.test.ts` runs ~10k fights with identical
attributes per style, then asserts:

- **Antisymmetry** — matrix carries no absolute-power bias (tolerance 1).
- **Mirror-match band** — each style's self-match ≈ 50% (catches engine A/D bias).
- **Absolute-power band** — every style's overall win rate in **[0.40, 0.60]**.
- **Kill-rate** — kills in [9%, 19%] of fixture bouts. The world gates are
  different surfaces, not the same number: `worldBalance.slow.test.ts` certifies
  a 4–14% yearly band while the oracle's advisory band is 8–15%; the world dial
  is `KILL_WINDOW.SCALE`.

These bands are tunable constants in `src/constants/combat/combat/balance.ts`
(`ABSOLUTE_POWER_LOW/HIGH`, `MIRROR_MATCH_BAND`) and `matchup.ts`
(`MATRIX_ANTISYMMETRY_TOLERANCE`). "Balanced" is not a vibe — it is this file
passing. The live measurement path is `scripts/simulation-harness.ts` through
`scripts/daily_oracle.ts` → the daily balance report; prefer measuring over
guessing.

## Identity is _shape_, not _level_

When you buff or nerf a style, change its **level** (how often it wins) via the
re-ratchet — never flip its **shape** (its relative skill profile). The
`STYLE_PENALTIES` comments encode each style's identity ordering: PR keeps RIP as
its least-penalised skill, ST stays ATT-led, TP stays PAR-heavy, WS stays the
slowest (INI low), SL keeps INI. Preserve those orderings. See
`references/style-identities.md` for the full table and each style's win condition.

## Win conditions: payoff, not penalty (anti-flatten)

A weak style whose identity is expressed as a raw penalty feels bad and drags its
matrix row. The fix that _deepens_ variety instead of flattening it: give the
style a **conditional payoff** — a mechanic that rewards its identity under the
right conditions. Each style then wins on a _different axis_ (precision / attrition
/ tempo / counter / DPS / DoT), so balance is a Pareto frontier of viable
strategies, not one number equalized ten ways. Every style already has such a
mechanic; `references/style-identities.md` lists them.

## The standard shape of a per-style mechanic change

Follow this exact sequence — it is how all ten current mechanics were built, and
it keeps changes small, testable, and reversible:

1. **Ground first.** Read the real hook before writing. `references/hook-map.md`
   has the file/symbol map; confirm line numbers with `grep` (they drift).
2. **Constant** for every magnitude → `src/constants/combat/combat/` (`global.ts`, `matchup.ts`, `balance.ts`, `meta.ts`, plus `weaponArmorMatrix.ts`/`learn.ts` where those domains apply — `combat.ts` is just the barrel). **Style-scoped** knobs go in `styles/<code>.ts` (`AB_*` in `ab.ts`, `SL_BLEED_*` in `sl.ts`, …); shared mechanics stay in `global.ts`/`balance.ts`. No bare
   numbers in logic; magnitudes are knobs the harness tunes.
3. **Pick the correct behavior surface.** A stateful exchange mechanic gets a
   pure helper in `src/engine/combat/resolution/` (e.g. `guardBreak.ts`,
   `bleed.ts`, `strikingAttack.ts`); a phase/context passive, tempo/endurance
   modifier, kill mechanic, or anti-synergy belongs in the style's
   `src/engine/stylePassives/strategies/<style>.ts` strategy. Style-gate either
   surface so other styles get the no-op value. Unit-test it in isolation —
   this is your TDD core.
4. **State field** (only if the mechanic spans exchanges) on `FighterState`
   (`src/engine/combat/resolution/types.ts`) + initialise in
   `src/engine/bout/fighterState.ts`. The `survivalStrike` field is the precedent
   for a one-exchange flag.
5. **Wire** the helper at the real hook (damage in
   `resolution/exchangeHelpers/execution/hitExecution/`, riposte in
   `styleRiposteBonus` / `execution/riposteExecution.ts`, per-exchange tick before
   `resolveExchange` returns, ATT at the `performAttackCheck` site in
   `offenseDefense/prepare.ts`, defense penalty via `extraDefPenalty` in
   `offenseDefense/defense.ts`).
6. **Integration test** with `simulateFight` asserting a directional floor (e.g.
   "BA favored vs TP"), not an exact rate.
7. **Re-ratchet** (mandatory). The mechanic shifts power, so adjust only the
   affected style's `STYLE_PENALTIES` row until the absolute-power band passes
   again. The matrix stays untouched, so antisymmetry stays green. For
   already-strong styles (BA, ST) this is the anti-power-creep step — do not skip
   it.

## Active canon campaign — damage model

The live hit pipeline is still the pre-rework model. The V22-D3 campaign
(`.devin/plans/plan-v22d3-v31-campaign.md`) has an `it.fails` RED battery in
`src/test/engine/combat/mechanics/canonDamageModel.test.ts` for the Pagan literal
model (`ST + class variance + weapon variance`; additive armor soak). Do not treat
`computeHitDamage`, `applyFlatMitigation`, or weapon/armor damage tables as
ordinary tuning surface: read the campaign plan first, expect the future signature
change, and keep balance levers separate from canon damage parameters.

## Verification discipline — the gate that gets skipped

The recurring failure mode in this codebase is shipping with only the _targeted_
tests green. It bit us twice: symmetrizing the matrix silently broke
`schedulingAssistant.test.ts` (it asserts on matrix-derived scores), and ST's
lethality broke a knockdown-narration test (heavy hits now _kill_ low-HP
defenders instead of knocking them down). Both would have been caught by the full
suite.

So, before calling any balance change done:

- Run the **whole** suite: `bun run test` (not just your new file). Other code
  consumes `getMatchupBonus`, damage magnitudes, and HP timing.
- `bun run type-check` → 0 errors.
- Run the slow suite too: `bun run test:slow` — the
  fixture and world guardrails both live there.
- Confirm all four harness guardrails pass, and that **all ten** styles are in the
  40–60% band (not just the one you touched) — on the fixture **and** in the world.
- **Independently measure** any win-rate claim with a throwaway `bunx tsx` script
  over `simulateFight` rather than trusting a number — seeds and positions matter
  (e.g. PS-vs-BA reads ~20% as A-side, which is why its test floor is 15%, not 30%).

## Off-limits (canon)

Do **not** rebalance the weapon-vs-style suitability matrix (CW/W/M/U) or mortality
data — these are intentional Terrablood canon, even where they look "unfair." Work
in the tunable layers only: `STYLE_PENALTIES`, `MATCHUP_MATRIX`, style
passives/helpers, aging, favorites, traits. When unsure whether something is canon,
check the project memory notes (`combat-balance-canon`, `terrablood-weapon-tables`).

## References

- `references/hook-map.md` — exact files/symbols for every place a mechanic plugs
  in (damage pipeline, riposte, exchange tick, attack check, defense penalty,
  FighterState fields, constants, the harness). Read this before wiring anything.
- `references/style-identities.md` — the ten styles: identity, current win
  condition, and the `STYLE_PENALTIES` shape to preserve when re-ratcheting.
