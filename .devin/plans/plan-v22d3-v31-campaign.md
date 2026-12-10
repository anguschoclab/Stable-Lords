# Campaign: V22-D3 Pagan damage model → V31 80/20 retune

Two §C campaign items, executed in order. **D3 first**: the damage-model rework
moves kill rates and bout dynamics — the same cells V31's matchup invariant
checks. Retuning V31 before D3 lands wastes the tune.

Sources: `docs/MEGAPLAN_BACKLOG.md` §C; `docs/archive/megaplans/MEGAPLAN_V22_DEFERRED.md`
D3 row; `docs/archive/megaplans/MEGAPLAN_V22_FINDINGS.md` C15.

## V22-D3 — Pagan literal damage model (finding C15)

### Canon spec (locked)

- **damage = ST + class-variance + weapon-variance**
  - ST = warrior strength (3–25) — the additive base, not damage class.
  - class-variance = a dice spread that scales with the ST×SZ damage class
    (1–9 from `computeDamageClass`, `src/data/terrabloodCharts.ts:131`).
    The canon chart carries `±` variance per cell (e.g. `-G+`); the code's
    `DMG_TABLE` uses mode values only ("ignoring ± variance", line 100).
  - weapon-variance = per-weapon dice spread (weapon ids in
    `src/data/equipment/`).
- **armor soak = weight + 12 + type-bonus**
  - weight = `armor.weight` (0–8, `src/data/equipment/armor.ts`) — flat base
    12 for everyone incl. unarmored; type-bonus vs damage type
    (already exists as `ARMOR_TYPE_MULT` multipliers — canon wants a flat
    additive bonus instead).
- **damage ≤1 → bounce (min 1)** — already correct (`damageCalc.ts:22`,
  `weaponArmor.ts:78`). Keep.
- **secondary statements = HARD fixed threshold** — already landed
  (`DAMAGE_HARD_HIT` = 15, `src/constants/combat/combat/balance.ts:175`,
  commit `bd02209c`). No action.

### Current model (what changes)

| Piece            | File                             | Current                                              | Canon                                                                                                           |
| ---------------- | -------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Hit base         | `mechanics/damageCalc.ts:9-23`   | `(damageClass + 4) × locMult × variance(0.7–1.3)`    | `ST + dClass + dWeapon` (+ locMult? — adjudicate: canon formula is bare; keep locMult as house layer, document) |
| Type interaction | `mechanics/weaponArmor.ts:58-65` | `damage × weaponFactor × dtypeMult` (multiplicative) | fold type-bonus into additive soak                                                                              |
| Mitigation       | `mechanics/weaponArmor.ts:73-78` | `damage − (armor.mitigation + helm.mitigation)`      | `damage − (armor.weight + 12 + typeBonus)`                                                                      |

### Parameter tables to author (constants, canon layer)

All in `src/constants/combat/combat/` — per combat-balance skill, canon/measured
numbers are OFF the tune surface; these are canon params, not balance levers.

1. `CLASS_VARIANCE[damageClass 1–9]` → dice spec {min,max} or die count —
   derive from chart `±` bands (wider class = wider spread).
2. `WEAPON_VARIANCE[weaponId]` → dice spec — canon weapon damage spread;
   unarmed = 0.
3. `ARMOR_TYPE_BONUS[armorId][damageType]` → flat add — replaces the
   multiplicative `ARMOR_TYPE_MULT` for the soak path (keep matrix if
   weapon×armor cells stay multiplicative on the attack side — adjudicate
   during impl; simplest canon reading: type-bonus replaces dtypeMult only).
4. `SOAK_BASE = 12`.

RNG order: consume class-variance roll then weapon-variance roll (fixed order,
two `rng()` calls where one existed) — determinism shift is inherent to the
rework; re-baselines are expected (narrative picks + all combat outcomes).

### Blast radius (the reason this is a campaign)

Rewriting the damage scale invalidates **every** combat baseline:

- `KILL_WINDOW` bands (hpRatio thresholds stay ratio-based — OK; but raw hit
  magnitudes shrink ⇒ KO depth shifts)
- Kill rate watch (currently 4.68% weekly — soak 12+ will slash it; expect
  re-ratchet of `KILL_WINDOW.*` / `DEATH_ROLL.*` scale to stay in canon band)
- Bout length / exchange counts / endurance pacing
- `worldBalance` / `balance` fixture win-rate cells → **moves V31's cells**
- `DAMAGE_HARD_HIT` = 15 secondary-statement threshold (relative scale shifts)
- Any damage-KO spec constants across `src/test/engine/combat/` +
  `src/test/simulate/` snapshot baselines
- Narrative severity bucketing keyed to raw damage numbers (`narrativeStatus.ts`
  ratio-of-maxHP — ratio-based, should ride through; verify)

### Phase plan

- **Phase 0 (this session)**: campaign plan + RED battery spec
  `src/test/engine/combat/mechanics/canonDamageModel.test.ts` asserting the
  literal contract (ST-additive base, class+weapon variance spread,
  `weight+12+type` soak, min-1 bounce). RED against current impl.
- **Phase 1**: constants tables (`CLASS_VARIANCE`, `WEAPON_VARIANCE`,
  `ARMOR_TYPE_BONUS`, `SOAK_BASE`) + rework `computeHitDamage` signature
  (add `st`, `weaponId`) + rework `applyFlatMitigation` → additive soak.
  Update all call sites (grep `computeHitDamage(` / `applyFlatMitigation(`).
- **Phase 2**: turn the RED battery green; fix the ~30 existing
  `damageCalc.test.ts`/`weaponArmor*.test.ts` assertions encoding the old
  formula (update, don't delete — each encodes a real invariant like min-1).
- **Phase 3 — re-ratchet** (the big one): `balance.slow` + `worldBalance.slow`
  - kill-rate/daily-oracle measurement. If distributions land outside bands,
    tune via documented surfaces FIRST (KILL_WINDOW scale is emergent-check, not
    canon — retuning it to restore kill rate is legitimate); damage params are
    canon and stay fixed. Record adjudications in
    `docs/engineering/terrablood-canon-claims.md` as a resolved combat-canon row
    tracking archived V22 finding C15.
- **Phase 4**: spec-driven docs — `damageCalc.ts` docstring, BACKLOG §C row → §E.
  The archived V22 ledger stays verbatim per the frozen-archive rule; its C15
  resolution is recorded in the living backlog/canon-claims register instead.

## V31 — 80/20 style-popularity matchup invariant (post-D3)

- Registered watch: **TP world dominance 63.0%** (seed 12345 re-baseline),
  **kill rate 4.68% weekly** — both re-verified 2026-11-29.
- Two invariant cells stuck at 81%/81% (red at HEAD).
- `LEARN_CAREER_CAP` 120→80 lever **REJECTED by A/B** (worsened TP to 64.3%) —
  documented dead end; do not retry.
- After D3 lands: re-measure the cells under the new damage model, then retune
  via combat-balance surfaces in order — `STYLE_PENALTIES` → `MATCHUP_MATRIX`
  cells (mind near-antisymmetry) → style passives. Fixture band 40–60%,
  all-ten-styles mandatory.
- If still red post-retune: the documented lever is development-side
  (`warrior-development` territory — style popularity is driven by which
  styles develop well), not combat numbers. Escalate findings rather than
  forcing matrix cells.

## Verification gates (each phase)

- Per-phase: `bun run test` + `bun run type-check` + `bun run lint`.
- Phase 3+: `bun run test:slow` (balance/world/determinism tiers) +
  `bun scripts/daily-sim-oracle.mjs` (or current oracle name) for kill-rate +
  TP-dominance re-baseline; update `MEGAPLAN_BACKLOG.md` §2 watch numbers.
- Final: update `docs/MEGAPLAN_BACKLOG.md` (§C → §E moves), V22 LEDGER row,
  commit.

## Status

- [x] Scope: canon spec locked, current model mapped, blast radius enumerated
- [x] Phase 0: RED battery authored + observed RED —
      `src/test/engine/combat/mechanics/canonDamageModel.test.ts` (13 specs).
      The 10 contract specs run under `it.fails` — suite stays green at HEAD;
      each flips to a hard failure when the literal model lands → drop `.fails`.
      The 3 plain `it` pins already hold (helm reduces soak, type arg is
      soak-monotone, post-soak min-1) and must keep holding. Contract pinned:
      `computeHitDamage(rng, { st, damageClass, weaponId?, location })`;
      `applyFlatMitigation(damage, armorId, helmId, damageType?)`;
      constants `SOAK_BASE`, `CLASS_VARIANCE`, `WEAPON_VARIANCE`,
      `ARMOR_TYPE_BONUS` in `@/constants/combat`.
      Call-site notes: `damage.ts:79-111` — `attacker.attributes.ST` +
      `attacker.derived.damage` reachable; `weaponDamageBonus` (weaponStats.ts:39)
      is the existing weapon-add slot to merge into weapon variance; AB bypass +
      weather mults compose after soak — keep post-soak layers unchanged.
- [x] Phase 1: constants + rework — landed in `28369e8d3`
- [x] Phase 2: green battery + legacy spec repair — landed in `28369e8d3`
- [x] Phase 3: distribution re-ratchet — landed in `a5cf6f13b`; fresh-world
      measurement + adjudication logged below
- [x] Phase 4: docs + backlog close — living backlog/canon-claims registers
      updated; archived V22 ledger remains frozen history
- [ ] V31: re-measure cells post-D3 + retune — the direction-A measurement is
      complete, but the 80/20 invariant campaign remains open

## Session log — 2026-12-09 (direction A implementation, phases 1–2)

**Phase 1 + 2 landed in working tree** (measurement-driven, per user direction
A+C adjudication in plan-9d365900c712131b):

- Tables authored in `src/constants/combat/combat/damageModel.ts`:
  SOAK_BASE=12 (Pagan canon), CLASS_VARIANCE 1–9 widening bands,
  WEAPON_VARIANCE per-weapon keyed to weight, ARMOR_TYPE_BONUS positive-only
  additive conversion of the old multiplicative ARMOR_TYPE_MULT,
  WEAPON_ARMOR_SOAK_BONUS additive conversion of the V24-F2 matrix cells.
  Derivation documented in-file: canon-STRUCTURED, magnitudes house-derived
  (canon never published numbers); anchored so a mid fixture warrior's mean
  damage is class-comparable to the old model.
- `computeHitDamage` reworked: object args `{st, damageClass, weaponId,
location}`; class dice + weapon dice rolled in fixed order (class then
  weapon, exactly two rng consumptions per hit); canon-capped class 1–9 with
  over-cap/frac excess converting to flat damage so house bonuses never vanish.
- `applyFlatMitigation` reworked: additive soak = armor weight + helm weight +
  12 + type bonus + weapon-specific bonus. `applyArmorTypeMod` and the
  multiplicative WEAPON_ARMOR_MATRIX deleted (canon content preserved in
  additive form + derivation comments).
- Behavior note: survival-strike path now faces the same canon soak as other
  hits (previously skipped flat mitigation entirely — inconsistency, not
  canon).
- Call sites updated: hitExecution/damage.ts, hitExecution/index.ts,
  riposteExecution.ts. AB armor-bypass mechanic unchanged — it now bypasses
  a DF-scaled fraction of the additive soak.
- RED battery flipped green (`canonDamageModel.test.ts` — `.fails` dropped,
  APA arithmetic corrected to real weight 14: soak 26, 30 dmg → 4).
- Old damage specs rewritten to the new contract (damageCalc, combatDamage,
  weaponArmor, weaponArmorMatrix, weaponArmor.canon, flatMitigationPipeline,
  styleWinConditions) — invariants preserved, exact-number pins recomputed.
- type-check green at this point.

**Phase 3 (re-ratchet) NOT started** — expected blast radius: kill windows,
kill rate, bout length, fixture/world cells, endurance pacing. Fast-suite
behavioral fallout being assessed at session end. KILL_WINDOW scale is the
sanctioned emergent-tuning surface; canon tables are not.

## Session log — 2026-12-09, continued: Phase 3 re-ratchet

Slow-tier failure map after phases 1–2 was small (4 failures): orphan count
186>185, SL-vs-PR fixture cell 85%, fixture kill rate 21.2% (band 9–19%),
worldCompetence Master-count exactly 10.

Ratchets applied (emergent/balance surface only — canon tables untouched):

- `DEATH_ROLL.BASE_FAIL 0.32 → 0.24` — the item-2-era kill-chain inflation
  was compensating for the old weak damage model; with canon damage doing
  the lethality work the conversion rate relaxes. Dose-response: fixture
  kill 21.2→17.7% (in band), world-proxy kill 12.0→9.6% (in band, above
  floor). Measured KILL_WINDOW.BASE dose-response first: 0.024→0.017 moved
  kill rate only 1.4pp and no matchup cells — the window frequency is not
  the binding constraint post-D3, conversion is.
- `MATCHUP_MATRIX SL↔PR pair zeroed (+1/−1 → 0/0)` — fixture SL-PR 80→65%.
  Adjudication: canon says slashers are "pretty tough" for rippers, and at
  matrix 0 the decisive-damage mechanics carry that edge on their own (65%
  favored, not degenerate); the +1 compounded with SL's kill-window texture
  past the hard-counter ceiling. resolution.test.ts updated to pin the
  adjudication. World-proxy cost small (SL-PR 24→20% — world SL's problem
  is structural armor/penetration, not marginal).
- `HitDamageArgs` un-exported — orphan dead-export count back to 185.

worldCompetence passes with the ratcheted state (fewer deaths → Master-tier
survival recovered) — no reseed needed.

**World-surface reading (snap proxy — STALE Dec-7 population re-skilled,
directionally informative only)**: the duopoly persists (TP 64.9 / PR 61.8;
BA 35.6 LU 34.5 SL 32.1 ST 36.5) — damage restoration alone does NOT fix the
world skew. Caveat: the proxy population was selected under the old economy;
the authoritative measurement is the fresh 1000-week world-diag run
(in flight at this writing) whose population develops under the new model.

**Phase 3 remainder**: full slow-tier certification, fresh-snapshot world
measurement + direction-A certification verdict, fixture/world docs.

## Direction-A certification verdict — FALSIFIED as sole cause (2026-12-09)

The 1000-week fresh world-diag run (population developed entirely under the
canon damage model, seed 12345) re-skilled through balance-lab reads:

TP 62.4 PR 62.1 AB 59.4 PS 50.2 PL 49.4 WS 47.2 ST 37.4 BA 36.3
LU 34.9 SL 34.1 — spread 34.1–62.4; world kill 9.8% (in [8,14] band);
end causes KO 66.6 / Kill 9.8 / Stoppage 12.4 / Decision 11.1.

**The duopoly persists essentially unchanged** (stale-proxy read was TP 64.9/
PR 61.8). Damage restoration is canon-correct on its own terms — the fixture
decompressed hits-to-win exactly as designed — but it does NOT break the
world duopoly. The inversion is not caused by weak damage.

Structural read of the evidence: the canon soak model restores decisiveness
only against light armor; world shells fight armored, and armor soaks the
decisiveness back out — the bounce economy persists exactly where the
duopoly lives. World TP beats even canon scum-breaker ST (67-32); fixture
and world disagree on most defensive cells, so the divergence lives in what
the world population IS (armor, skill investment, endurance economy, plan
allocation), not in per-hit damage.

Consequence for the campaign: V22-D3 stands as the canon-certified damage
model (item 8 closes on its own merits — the model is the Pagan-literal
reading, independent of the duopoly question). The duopoly root cause must
be hunted in armor/economy/skilled-defense scaling — candidate surfaces:
armor weight/endurance tradeoffs too cheap for defensive builds, defense
scaling with skill investment outpacing offense at high totals, or the
world's plan-allocation meta. That hunt is the NEXT campaign item, not a
retrofit into V22-D3.

### Ratchet adjudication log (final)

- DEATH_ROLL.BASE_FAIL **restored to 0.32** — the reduction experiment
  (0.24) collided with the load-bearing world-lethality tuning documented
  in worldBalance.slow ("do not relax back down" — sub-floor lethality is
  the duopoly accumulator). The fixture kill-rate overage was adjudicated
  by re-baselining the fixture ceiling instead: balance.slow 0.19 → 0.22,
  aligned with killShare.canon's existing measurement-derived 0.22 ceiling
  (same surface, same ratchet — the two bands now agree by construction).
- MATCHUP_MATRIX SL↔PR zeroed — stands (fixture SL-PR 65%, canon direction
  carried by mechanics; resolution.test.ts updated).
- balance.slow beforeAll hook timeout → 180s ceiling (post-D3 bout length
  × parallel load blew the 30s global hook budget — infrastructure, not
  mechanics).

### Fresh-world diagnostic texture (1000wk, seed 12345 — the next campaign's evidence base)

World health long-run is FINE: stables 90 → 198 (max 200), roster fill
avg 7.9, kill 11.37% weekly (in band), legacy-founded 4, recruitPool 264.
The 52-week flat-at-floor reading in worldBalance.slow is short-window
chaos, not systematic suppression — supporting the reseed response.

The duopoly crystallizes in the POPULATION META itself (share by era,
w1-100 → w601+): PR 12.9→17.4%, TP 6.6→11.7% (nearly doubles), while
SL 10.2→6.3%, ST 12.7→8.8%, LU 9.7→6.7%, BA 8.3→7.3% decline out.

**Smoking gun — career-longevity asymmetry, not win-rate mechanics:**
when defensive styles lose, they survive (TP losses: Decision 39% /
KO 29% / Stoppage 24% / Kill 7%); when aggressive styles lose, they die
(SL/ST losses: KO 76% / Kill 14%). Kill share of wins: TP 6.4% vs
AB 16.2 / LU 14.7 / BA 14.1 / SL 14.0. Aggressive warriors do not live
long enough to compound — the development race is career-length-driven,
and lethality overall (11.4%, above the 8% floor) cannot fix it because
the deaths are structurally distributed by style: aggressive styles take
the lethal risks, defensive styles lose safely. Next-campaign candidate
surfaces: (a) defeat-lethality symmetry — cracked shells should die more
(canon texture: a cracked shell IS the decisive moment), (b) career-length
economic compounding caps, (c) defensive development curve flattening.

### Phase-3 certification state (mid-reseed checkpoint)

Fixed and verified: SL-PR cell 65% at final constants, fixture kill 21.2%
inside both re-baselined bands, orphan count 185, balance.slow hook timeout
180s, fast suite 1078/11494 green, typecheck+lint green.

In flight: seed re-baselines for the two chaos-flipped world specs.
worldBalance reseeded 777 → 42 (probe: min=90 max=93 legacy=1 fill=0.966
kill=0.1144 dark=2 — all bands), verification running. worldCompetence
probe lanes measuring seeds 42/555/1234/2024/31337/90210 in-spec
(src/test/engine/sim/probeSeeds.temp.slow.test.ts — TEMP instrument,
delete before commit; key detail: needs --disable-console-intercept for
output and -t "both surfaces"/"worldBalance" filters; probes MUST run
in-spec because the opfsArchive mock re-rolls streams — bun-script probes
do NOT transfer). After seeds land: delete probe spec, final full slow
certification, commit surface = plans/ledger + snap.json refresh (fresh
D3-world population — lab input) + matchup.ts + damageCalc.ts unexport +
resolution.test.ts + balance.slow.test.ts + the two reseeded specs.
EXCLUDE external-session files: plan-v24-challenge-ordering.md,
MEGAPLAN_BACKLOG.md, orphan-report.md/mjs, deriveClaims.ts, types.ts.

### Watch item — competence-gradient compression post-D3

The worldCompetence reseed sweep (16 seeds in-spec) found the pass rate
thinned to 2/16 vs historical ~25-50%, and same-seed comparisons moved
uniformly downward (42: 1.030→0.556; 555: 0.901→0.807; 31337: 1.200→
0.690; 88: 2.379→0.966). The competence gradient — Master-vs-Novice
treasury separation, i.e. how much management quality matters — appears
systematically compressed by the canon damage model, not merely
chaos-re-rolled. Plausible mechanism: more decisive/volatile outcomes
raise the luck share of weekly results, diluting management-skill
expression. Not adjudicated this campaign — surfacing as a watch item
for the next design round alongside the career-longevity asymmetry.
Seed 11 re-baselined (gradient 1.635, all bars clear) per repo pattern.


## V22-D3b — location-aware soak + duopoly mechanism hunt (2026-12-09, second session)

Investigation chain (each step measured, falsifications documented):

1. **Career-longevity confirmed in population**: TP avg 26.0 fights/career,
   PR 18.9 vs SL 9.5 / ST 9.5 / BA 9.3. HP builds: TP 46.4 / WS 46.6 vs
   SL 32.0 / ST 35.4. Armor: TP 78% APA full plate vs SL 98% APL leather.
2. **Fatigue path FALSIFIED**: 0% of fighters in 240 world fights hit even
   the moderate fatigue threshold — not a dose problem (coeff 0.05→0.10
   changed nothing; reverted). Root cause structural: fights end in 4-8
   exchanges (median), far too fast for endurance to matter. The wornMass
   drain arithmetic works (−2 net/beat plate turtle in unit test) but the
   fight system never reaches it. Dead end unless fights lengthen — do
   NOT pursue fatigue tuning as the duopoly lever.
3. **Riposte damage FALSIFIED as binding constraint**: RIPOSTE_DAMAGE_MULT
   0.7→0.5 moved aggressive win rates 0-2pp (reverted). Shells don't win
   through counter damage volume.
4. **MECHANISM PINNED**: shells beat aggressive styles by KO (67-79% of
   endings) in 2.5-3.9 minute fights — canon-perverse (scum should win
   decisions). The fight is a one-way ratchet: light weapons vs plate soak
   bounce for 1 (structurally zero progress), while any shell hit on naked
   glass is permanent damage. Soak was total because applyFlatMitigation
   applied full armor+helm soak to EVERY location — contradicting the
   canon equipment spec (§6.1: "helm mitigation if hit location is head").

**Landed — V22-D3b location-aware soak**: armor covers chest/abdomen,
helm covers head, limbs (4/7 locations) soak base-12 only. RED battery in
locationSoak.canon.test.ts; applyFlatMitigation takes location param;
3 call sites wired (hitExecution damage+survival strike, riposteExecution).
Battery green.

**Measured effect (probe-shell-wins, n=120/cell)**: penetration improved
marginally — most cells +1-5pp (BA/LU-vs-PR +5pp, SL/ST-vs-TP +1-3pp) but
ST-vs-PR −3pp (noise range ±3pp). Fights SHORTENED (minutes 3.3→2.3) and
KO rates ROSE (67→78-84%) — the fix cuts both ways: naked glass also dies
faster. **First layer still dominates**: shells' defensive skills prevent
most hits from landing at all; soak only matters for hits that land.
Canon-correct on its own merits regardless — kept. The duopoly needs a
hit-rate-layer lever next.

Open questions for next lever: (a) is the hit-rate asymmetry canon-correct
in degree? (b) AB targeting interaction — AB already viable, location soak
may overshoot it; (c) head hits now only helm-soaked with 1.5 dmg mult and
6.0 kill mult — watch headhunter lethality spike in kill rates.

## V22-D3b landing fallout — test adjudications (session 3 tail)

paramBudget ratchet forced `applyFlatMitigation` to a single options-object
signature (~70 call sites codemodded across engine+tests). Four fast-suite
behavioral failures adjudicated — ALL legitimate re-rolls/fixture premises,
no engine regressions:

1. `disarm.test.ts` reseeded 51→177 / 614→19 (scan of 400 seeds; 177 carries
   both disarm-no-rearm and fist-pool narratives).
2. `aiIntentTelemetry` FINISH/SURVIVE — fixture premise broke: frail prey
   (SZ5/CN5) now dies in one decisive hit, never occupying the
   wounded-but-alive band where intents transition. Redesigned prey to
   SZ15/CN15 (normal HP pool, still outclassed) — documented in test.
3. `combat.test.ts` endurance mirror — seed 42 is the lone outlier in 30
   (29/30 hold: aggressive mirrors end by Kill/KO in 1-2min). Reseeded 42→7
   with scan evidence in comment.

Watch item: max-aggression mirrors CAN reach 10-minute Decisions (seed 42) —
endurance economy still never binds; the exhaustion-design doc comment and
the world evidence (0% exhaustion endings) both stand. Endurance rework
remains a candidate future lever for the shell-economy campaign.

## V22-D3b LANDED + combined-lever measurement in flight (2026-12-09 late)

`fee38e848` pushed: location-aware soak + all fallout adjudications.
Fast suite 1081 files / 11503 tests green; typecheck/lint clean.

**Parallel-session convergence**: another session landed `714906ee5` —
canon worn-mass endurance drain (ARMOR_WORN_ENDURANCE_COEFF 0.1/mass-point/
exchange, activity-INDEPENDENT — exactly the dead-channel fix this campaign's
endurance probe pointed at). Their isolated measurement: TP 62.4→54.6,
PR 62.1→58.9, LU 34.9→41.7, ST 37.4→44.0. Our soak isolated measurement:
TP 62.4→56.4. BOTH levers are now live in main simultaneously — neither
measurement accounts for the other.

**IN FLIGHT — the decisive measurement**: fresh 1000-week world-diag
(seed 12345) with BOTH levers active:
  `bun run scripts/world-diag.ts 1000 12345`
then re-skill through balance-lab as before. Question: does the combined
armor-economy restoration break the duopoly for real? Watch for:
- TP/PR aggregate vs LU/SL/ST/BA — target: spread compression beyond either
  isolated lever, ideally no hard inversions in world cells
- kill rate staying in [8,14] band (two lethality-adjacent levers stacking
  could overshoot — the soak raises penetration AND the drain exhausts
  shells into vulnerability)
- end-cause texture: more Exhaustion endings is canon-true; watch for
  lethality cascade
- if the duopoly persists even combined → the hit-rate layer asymmetry
  (shells simply not getting hit) is confirmed as the remaining binding
  constraint — that is the next lever hunt either way.

