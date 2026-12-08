# Rival Stable AI — Systems & Balance Remediation Campaign (validated)

Phased, evidence-gated remediation of the rival-AI audit's five improvement areas, validated line-by-line against the codebase — with corrected mechanisms (seasonal-week mint lottery, gear double-spend, the pre-existing dominant-player pressure system), a mandated strict test-first schedule, and canon conflicts adjudicated per item.

## Summary

All five audit areas remediated in phases (user scope: "A and B" = phased execution, full coverage), measurement-gated, canon conflicts adjudicated per item and recorded in `docs/MEGAPLAN_BACKLOG.md` §3, delivered as small verified commits on main. **Every phase is test-first**: failing tests and diagnostics are authored and reviewed before any implementation begins in that phase. No backwards-compatibility or save-file constraints apply.

---

## Part 1 — Validation ledger (deep re-review, 2026-12-01, HEAD 2b393cd9a)

Every claim in the audit and every assumption in the draft plan re-verified against source. Verdicts: **APPROVED** (accurate), **CORRECTED** (directionally right, mechanism wrong), **DISPROVED** (incorrect).

### Audit findings

| #   | Audit claim                                | Verdict                                | Evidence & correction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Player absent from untargeted bid pool     | **APPROVED**                           | `conversion.ts:178-189` iterates `rivals` only; `generation.ts:331-342` `nonVendettaByStyle` matchup pool built from rival rosters only. Player reachable only via VENDETTA-on-player or Challenged bids                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2   | Flat +300 fame decline                     | **CORRECTED**                          | `boutAcceptance/index.ts:82` — real, but it compares **warrior-level fame** (not stable fame), applies only to non-Aggressive personalities, and only gates **direction-B** (rival responding to an offer). Direction-A inbound offers (rival proposes → player decides) never face it. Fame accrues +1/win, +3/kill (`careerUpdate.ts:131`) so elite warriors reach low hundreds over years — the audit's proposed ratio `max(300, ownFame×1.5)` only diverges from the constant above 200 fame and is **weakly motivated**; the real threshold must be evidence-designed                                                                                                                             |
| 3   | Player-bid caps (1/rival, 3 global)        | **CORRECTED**                          | Caps exist (`generation.ts:31-32`) but key on **bid intent** (`bid.targetStableId === player.id`), not outcome — an untargeted bid that happens to land on a player warrior bypasses both caps today. Any pool-inclusion fix must re-key caps on the resulting offer's participants                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 4   | `stableIsAvoided` starves the player       | **CORRECTED**                          | `stableIsAvoided` only filters rival-vs-rival untargeted pairing (`conversion.ts:185`); player-targeted bids bypass it. Its player impact is indirect. Avoidance never expires — that part is accurate — and `OpponentDossier.lastSeenWeek` already exists, so expiry is implementable without schema surgery                                                                                                                                                                                                                                                                                                                                                                                          |
| 5   | Gear-policy precedence bug                 | **APPROVED — and worse**               | `rosterWorker.ts` `applyGearPolicy`: EXPANSION bypasses the 1000g gate. Validation additionally found: (a) the EXPANSION/VENDETTA branch prefers `champWarrior` — the **same champion branch 1 just bought for**, a guaranteed second 150g no-op the same week; (b) `buyGearUpgrade` charges `treasury -= 150` **before** `applyGearUpgrade` runs, and `applyGearUpgrade` never compares against current equipment — since free weekly `refitRosterWeapons` already keeps loadouts fitted, repeat purchases are largely deterministic no-ops. The champion bleed is worse than "unconditional": it's frequently double                                                                                 |
| 6   | Catch-up mints reach ~110 pts vs player 70 | **CORRECTED — mechanism misdiagnosed** | The 70-pt budget parity and `catchupStats=min(40,week)` are real. **But `week` is the seasonal calendar week (1–52), not world age**: `weekPipeline/context.ts:19-22` wraps `nextWeek` to 1-52; expansion mints pass `state.week`; churn mints pass the same seasonal `nextWeek`. A mint in calendar week 50 of **year 1** gets +40; a mint in week 3 of **year 6** gets +3. It is a _seasonal lottery disconnected from world progression entirely_ — almost certainly a defect introduced when `absoluteWeek` was retrofitted, not a designed catch-up curve. Successor mints pass literal `0` (`successorMint.ts:23`); initial world passes `0` (correct). Three mint paths, three different scales |
| 7   | Favorites overwrite counters               | **APPROVED — with contract caveat**    | `coreGenerator/index.ts:165` runs after all counter layers and overwrites OE/AL/tactic absolutely while counters are small deltas (±1-2, `modifiers.ts`). **But** `discoveredFavorites.parity.test.ts` explicitly documents the hook position ("slots after the strategic layer / before challenge-plan emission") — it is a deliberate, test-pinned V26 contract. Reordering revises documented design → adjudication item, not a bug fix                                                                                                                                                                                                                                                             |
| 8   | Step-function threat                       | **APPROVED — with integration caveat** | Percentile ternary confirmed (`perceptionSnapshot.ts:47-49`). **But the audit missed that the ternary already has behavioral teeth**: `boutAcceptance/threat.ts` + `negotiation.ts` implement an existing dominant-player pressure system — Methodical camps refuse coin-flips vs a Dominant player, everyone squeezes purses harder, Showmen chase upsets (pinned by `playerPressure.test.ts`). Phase 4's continuous conversion must migrate these touchpoints, not just the vendetta predicate                                                                                                                                                                                                       |
| 9   | Vendetta targets grudges first             | **APPROVED**                           | `skepticism.ts` `resolveVendettaTarget`: any grudge → dossier argmax → player last. A dominance-triggered vendetta can land on a stale rival-on-rival grudge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 10  | Unseeded tournament bracket                | **APPROVED**                           | `committee.ts`: top-40 invites + style champions + bubble random fill confirmed accurate; bracket pairing is `rng.shuffle` with no seeding. Canon status of open draws unknown → adjudication item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 11  | Bankruptcy grace bug                       | **DISPROVED**                          | Adjudicated behavior with explicit rationale comment in `bankruptcyService.ts` ("predates tracking — not provably new, so no grace"). All live mint paths stamp `establishedAbsoluteWeek`. Removed from scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 12  | Missing Pragmatic phase-shift              | **DISPROVED**                          | Authored intent: "Pragmatic authors no reactive shift — the plan is the plan" (`strategicLayer.ts`). Removed from scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 13  | Training fully style-blind                 | **CORRECTED**                          | TP-scum canon train order + WT learn-floor exist; seasonal/lowest-stat fallback dominates non-TP styles. Partial truth — scope narrowed to non-TP style-weighting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 14  | Flat ±25 recruit jitter                    | **DISPROVED**                          | `competenceJitter` scales by `(1 − competenceQuality)` (`competence.ts:65-75`) — Master owners ≈ 0 jitter. No action                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 15  | Doc drift (BACKLOG §3, test comment)       | **APPROVED — and worse**               | Both skill files also cite the removed `AI_TRAINING_EFFECTIVENESS` as a live house rule (`rival-ai/SKILL.md:60`, `stable-management/SKILL.md:89`) — the audit missed those                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

### Draft-plan assumptions

| Assumption                                | Verdict                    | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Harness can measure player-offer funnel   | **APPROVED with redesign** | Bare `simulation-harness.ts` player never grows (4 fixed weak warriors, auto-accept only) — useless for dominance measurement as drafted. **But** `runAutosim` + `councilAutoPilot` (`autosim.ts:258` → `applyCouncilDecisions`) is a real player autopilot (training + offer decisions). Funnel harness must build on the autosim path, plus forced-elite injection via `initialState` for deterministic dominance scenarios |
| Decline reasons recoverable for telemetry | **APPROVED**               | `responseNotes` persisted per warrior on offers (`offerProcessor/slate.ts:245-252`); `BID_MATCHMAKING_ID` marks bid-sourced vs promoter-sourced offers                                                                                                                                                                                                                                                                        |
| `stableIsAvoided` expiry feasible         | **APPROVED**               | `OpponentDossier.lastSeenWeek` exists; expiry needs no new schema (or optionally a `lastLossWeek` addition)                                                                                                                                                                                                                                                                                                                   |
| Two-direction starvation model            | **NEW — integrated**       | Direction-A (rival proposes → player decides): constrained by bid pools/caps/vendetta targeting — no acceptance gates. Direction-B (promoter pairs or player challenges → rival responds): constrained by ALL acceptance gates incl. +300 fame, RECOVERY/SURVIVAL, nemesis, negotiation-stage dominant-player pressure. Starvation is the product of both; measurement must split channels                                    |

---

## Part 1b — Validation ledger, second pass (2026-12-01, post-1.0b re-review)

The 1.0b evidence reframing and all remaining unexecuted phase content
re-validated against the codebase. Verdicts integrated into the phase
schedule; the reasoning record lives here.

| #   | Claim under review                                                  | Verdict                                     | Evidence & consequence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1  | "Canon is explicit: never same-stable" justifies D1 as a defect fix | **CORRECTED**                               | The §161 line governs the **AIvsAI world-matchmaking algorithm** ("Each week, rival stables also fight each other"); the two "no stablemate matchups in regular rounds" lines are tournament-bracket UI-delta guards. The matchmaking spec never mentions promoters (the system postdates it). D1 stands as an **adjudicated design decision** — the cross-stable principle is canon for every matchmaking lane that IS specified, intra-stable bouts are zero-sum within a stable, and spam cannibalizes the exact supply under repair — recorded in BACKLOG §3, not cited as canon |
| V2  | stableId-based exclusion is straightforward                         | **CORRECTED — asymmetric**                  | Probe: rival warriors carry `stableId` 691/691; player roster warriors carry **none**. The exclusion needs both lanes: equal non-null stableIds (rival pairs) AND joint `playerWarriorIds` membership (player pairs) — same pattern the feud-owner key already uses. Pinned in 1.1-RED spec (b)                                                                                                                                                                                                                                                                                      |
| V3  | Autopilot accepts at most one offer per week globally               | **DISPROVED**                               | `applyWarriorPayload` runs per warrior — the cap is one per warrior per week (up to 4/wk in the elite scenario). Observed ~1.84/wk acceptance is advisory-selective, not cap-limited. Harness realism downgraded to modest priority                                                                                                                                                                                                                                                                                                                                                  |
| V4  | compositeScore window needs "progressive widening"                  | **CORRECTED — wrong fix shape**             | compositeScore = fame + winRate×100 + kills×50 is additive; elite ~305-400 vs world median ~85. A proportional window is scale-mismatched in BOTH directions (excludes the world for elites, razor-thin for weak warriors). Multiplicative widening preserves the defect; the band must be absolute-width. Existing window pins in `offerMatchmaking.test.ts` rewritten deliberately in 1.2-RED                                                                                                                                                                                      |
| V5  | "Zero fame-gate declines" — gate evidence-inert                     | **WEAKENED — unfalsifiable as stated**      | `weatherGateDeclined` (slate.ts) discards `verifyBoutAcceptance`'s reason — 6/25 baseline declines are reasonless. Fame/nemesis/weather/RECOVERY refusals are invisible in funnel texture until 1.0c lands. Gate inertness is plausible (210 < 330 arithmetic) but strictly unproven — deprioritization retained on the arithmetic, not the absence of evidence                                                                                                                                                                                                                      |
| V6  | The 1.0a direction-B fix is healthy                                 | **APPROVED**                                | Cross-stable expired-silent count is genuinely zero — every cross-stable offer reaches a verdict in its window; the silent mass was entirely intra-stable offers with no rival respondent                                                                                                                                                                                                                                                                                                                                                                                            |
| V7  | already-booked is a concentration artifact                          | **APPROVED — plus a newly found amplifier** | 2 warriors soak 23/36 cross-stable offers. Validation additionally found the spam **suppresses new supply generation**: `collectUnavailableWarriorIds` blocks warriors on Proposed offers for the target and target+1 weeks, so intra-spam occupying player warriors directly suppresses re-booking — D1's supply impact is larger than the spam-share alone suggests                                                                                                                                                                                                                |
| V8  | Phase 2 mint-path claims                                            | **APPROVED — still accurate**               | `churn.ts:182` passes seasonal `nextWeek`; `successorMint.ts:23` passes literal 0; `worldSeeder.ts:28` passes 0 (correct); `expansionService.ts:118` unchanged. The seasonal-lottery diagnosis stands for Phase 2 execution                                                                                                                                                                                                                                                                                                                                                          |
| V9  | Funnel measurement valid for before/after                           | **CORRECTED — instrument first**            | Band counters lump intra+cross; repeat/unique-opponent metrics count stablemate fights as opponents. 1.0d measurement split must land BEFORE 1.1 or the before/after comparison is uninterpretable — sequencing correction enforced in the schedule                                                                                                                                                                                                                                                                                                                                  |
| V10 | Same-stable behavior pin coverage                                   | **APPROVED — pure addition**                | No existing test covers same-stable pairing either way; 1.1-RED is additive, no silent re-baselining risk. Window-semantics pins DO exist (see V4) and are explicitly scheduled for deliberate rewrite                                                                                                                                                                                                                                                                                                                                                                               |

---

## Part 2 — Test-first methodology (mandated)

**Strict ordering within every phase — no implementation before its tests exist:**

1. **RED** — author the phase's failing tests + diagnostics first, in a standalone commit (or commits) that touches only `src/test/` and `scripts/`. Tests must fail for the right reason (asserting target behavior against current code), never tautologically (`testQualityAudit` gates). Commit message prefix `test(...)` — lands on main independently.
2. **GREEN** — implement the minimum production change that flips the tests green.
3. **VERIFY** — harness evidence (before/after), full-suite run, seeded re-baselines where RNG streams shifted, backlog registration.

Test conventions (per `write-engine-test` + `docs/engineering/testing.md`): fast tier by default; `*.slow.test.ts` when simulating many weeks or >~2s; file under the `src/test/<domain>/` mirror of the subject; use `_fixtures/factories` builders; seeded RNG only; no `Math.random` in engine code paths.

### Existing tests that pin behaviors slated for change (must be updated deliberately, never silently re-baselined)

| Behavior change                                 | Pinning test(s)                                                                                                                                                                                                                                |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| +300 fame decline → new gate                    | `src/test/engine/ai/workers/competitionWorker/boutAcceptance.test.ts:62` ("declines when the opponent outclasses by >300 fame")                                                                                                                |
| Avoidance expiry                                | `src/test/engine/ai/workers/competitionWorker/stableAvoids.test.ts`                                                                                                                                                                            |
| Player in bid pools, cap re-keying              | `boutBidding.test.ts`, `boutBiddingIntegration.test.ts`, `playerBids.test.ts`, `promoterAwareness.test.ts`                                                                                                                                     |
| Dominant-player pressure migration              | `src/test/engine/ai/workers/competitionWorker/playerPressure.test.ts`                                                                                                                                                                          |
| Favorites reordering (Phase 3, if approved)     | `src/test/engine/ai/plan/discoveredFavorites.parity.test.ts` — explicitly documents hook position                                                                                                                                              |
| Threat continuity                               | `src/test/engine/ai/memory/perceptionSnapshot.test.ts`, `vendettaPlayer.e2e.slow.test.ts`, `crownWorker.dominance.test.ts`                                                                                                                     |
| Mint normalization                              | `src/test/engine/ai/expansionService.test.ts`, `bankruptcyService.test.ts`, `recruitMaterialization.parity.test.ts`                                                                                                                            |
| Gear spending                                   | `src/test/engine/ai/workers/rosterWorkerEquipment.test.ts`, `rosterWorker.test.ts`                                                                                                                                                             |
| Tournament seeding (if approved)                | `src/test/engine/matchmaking/tournament/ncaaCommittee.test.ts`, `tournamentSelectionCommittee.test.ts`                                                                                                                                         |
| Broad seeded fallout                            | `RivalStrategyPass.slow.test.ts`, `rivalOffers.sharedCtx.test.ts`, `rivalBidsWeather.test.ts`, economy/balance slow harnesses                                                                                                                  |
| Proportional score-window semantics (Phase 1.2) | `src/test/engine/promoters/offerMatchmaking.test.ts` — "restricts candidates to the gap-threshold score window" + "includes boundary scores exactly on the window edges" pin multiplicative windowing; rewrite deliberately for additive bands |
| Promoter matchmaking integration                | `src/test/engine/pipeline/passes/PromoterPass.test.ts`, `weatherAwareMatchmaking.test.ts`, `bloodfeud.harmonized.test.ts` — same-stable exclusion must not regress feud/challenge lanes                                                        |
| Funnel measurement contract                     | `src/test/engine/analytics/offerFunnel.test.ts` — the 1.0d intra/cross split extends the summary shape the driver consumes                                                                                                                     |

---

## Part 3 — Phases

## Phase 0 — Telemetry + verified cheap fixes

### 0.1-RED — Funnel diagnostic harness (test-first)

- Write `scripts/offer-funnel-diag.ts` built on **`runAutosim` + `councilAutoPilot`** (not the bare harness — validated reason above), driven ≥300 weeks:
  - per week, bucketed by player dominance band (top-15% / top-40% / rest of rank field): offers-to-player split by channel (rival-bid via `BID_MATCHMAKING_ID` vs promoter vs player-challenged), direction-A vs direction-B
  - rival verdict mix on direction-B offers, bucketed from `responseNotes` reasons
  - opponent fame deltas, unique-opponent count / repeat rate over rolling 8-week windows
  - mint power curve: attribute totals of newly minted rival warriors vs world median TOT **by both seasonal week and absolute week** (the seasonal-lottery signature should be visible in the data — a validation checkpoint)
  - scenarios: (a) council-autopilot player, (b) forced-elite injection via `initialState`
- Output `scripts/out/offer-funnel.json` + console table. Add a fast guard test (`src/test/engine/ai/offerFunnel.diag.test.ts` or megaplan guard per `guard-ratchet` conventions) asserting the harness runs and emits the required metric keys — this is the RED artifact for telemetry.
- **Gate for Phase 1**: baseline numbers committed to the phase-notes section of the backlog registration.

### 0.2-RED — Doc-drift fixes

No behavioral content; test-first trivially satisfied (drift corrections verified by existing scan guards). Content:

- `docs/MEGAPLAN_BACKLOG.md` §3: remove `AI_TRAINING_EFFECTIVENESS`; add adjudicated entries for league subsidy, idle-stipend gate, prestige tax, seasonal retirement
- `src/test/engine/ai/workers/rosterWorker.test.ts:11` stale comment
- `.claude/skills/rival-ai/SKILL.md:60` + `.claude/skills/stable-management/SKILL.md:89` stale house-rule references

### 0.3-RED — Gear-policy tests (author first, watch fail)

New specs in `src/test/engine/ai/workers/rosterWorkerEquipment.test.ts` / `rosterWorker.test.ts`:

- EXPANSION intent with treasury ≤ 1000 → **no** gear purchase (currently fails — precedence bug)
- EXPANSION/VENDETTA branch never selects a warrior already purchased this week (currently fails — double-spend)
- No charge when `applyGearUpgrade` produces no equipment change (currently fails — charge-before-validate)

### 0.3-GREEN — Gear fixes (`rosterWorker.ts` `applyGearPolicy`)

- Parenthesize the intent gate; exclude same-week-purchased warriors from the second branch; make `buyGearUpgrade` compare pre/post equipment and skip the charge + finance log when unchanged.

**VERIFY P0**: `bun run test`, `type-check`, `lint`; funnel baseline on ≥2 seeds recorded.

---

## Phase 0 — empirical findings (2026-12-01, first live measurement)

Phase 0 landed: funnel harness (`3bc3458` area), doc-drift fixes, gear fixes
(`442ece9ff`). The harness runs end-to-end: 25-week elite smoke completed in
~11s with full funnel telemetry. The measurements already produced one
**headline defect** and several calibration facts:

- **DIRECTION-B NON-RESPONSE DEFECT (confirmed through the real pipeline):**
  promoter offers pairing a rival warrior with a player warrior receive **no
  rival response at all** — both sides stay `Pending` and the offer dies at
  expiry. Reproduced two ways: (a) funnel trace — 100% of player-involving
  promoter offers in an 8-week trace expired with both responses `Pending`;
  (b) pipeline probe — a hand-injected `Proposed` offer through two real
  `advanceWeek` ticks: responses untouched, offer pruned. Yet the same
  mechanics respond correctly in isolation (`processAllRivalsBoutOffers` unit
  probe → `Accepted`, reason persisted). **The wiring defect is real and is
  very likely THE dominant elite-starvation mechanism** — direction-B supply
  is structurally zero regardless of gates, caps, or avoidance. Phase 1.0-RED
  is amended: before tuning any acceptance gate, root-cause why the pipeline
  path (`RivalStrategyPass/finish.ts` → `processAllRivalsBoutOffers` →
  `respondForWarrior`) never writes responses for these offers — prime
  suspects are mid-tick `warriorMap`/ownership staleness, shard-merge clobbering
  of the responses write, or pass-ordering/expiry timing. Fix that first; the
  acceptance-gate redesign may shrink dramatically once responses flow at all.
  N.B. world bouts are unaffected because they bypass the offer pipeline
  (direct booking in worldMatchmaking).
- Funnel baseline (elite scenario, seed 12345, 25w): 216 offers created,
  212 promoter / 4 title / **0 rival-bid**; 208 expired, 4 rejected, 4 signed;
  player fights 0. The zero rival-bid count is structural early (vendetta-only
  targeting), not yet evidence.
- Player-side acceptance is measurement-relevant: the autosim/council player
  declines or can't act on most offers; fight conversion needs the rival side
  to answer first (see defect above).
- Mint telemetry: 82 mints detected in 25 weeks — anomalously high; likely a
  mix of floor-refill churn under an elite player and detection artifacts.
  Root-cause before trusting power-curve output (moved into Phase 2.0-RED).
- Player roster attrits without recruiting (harness player never signs
  recruits); future baseline runs should wrap the council hook with a minimal
  recruiting decision or accept attrition as scenario framing.

## Phase 1 — Bout supply for dominant players

### 1.0a — direction-B non-response root cause — RESOLVED 2026-12-01 (two compounding defects)

Root-caused and fixed, test-first. The defect was never one bug but two
stacked failures, each sufficient alone to zero the channel:

1. **Every promoter offer was born dead** (the deeper defect). Promoter offers
   are created mid-week as PromoterPass impacts; pipeline passes within a
   stage resolve against one snapshot, so same-week processing can never see
   them — architectural, and fine BY DESIGN since the intended response
   window is the following week (matching the player's decision window). But
   `pruneBoutOffers` expired unsigned offers with `expiration <= justFinished`
   — killing them at the start of the very week responses were due. Strictly
   zero promoter offers could ever receive a rival response, in any game,
   ever. Fixed to strict `<` ("valid THROUGH the expiration week") in
   `offerCleanup.ts`. The first pipeline regression test initially PASSED
   falsely because injecting into week-start state grants a window real
   offers never get — the test had to mirror born-mid-week timing to go RED.
2. **Silent commitment skip, keyed to the wrong week** (`slate.ts`): warriors
   who accepted any offer had every other slate offer silently skipped — no
   decline, no note — and the throttle keyed on the processing week in a
   system where everything else is bout-week-aware. High-scoring world bouts
   sorted first in every slate and consumed the warriors. Fixed: commitments
   keyed by absolute bout week; same-week conflicts now decline explicitly
   with reason `already-booked-that-week`.

**Post-fix funnel evidence (elite s12345, 25w):** rival responses at terminal
went from `Pending×100` to **zero Pending — Accepted×7, Declined×25**, with
the decline texture exposing the real starvation mechanics:
`already-booked-that-week×18` dominates (the world IS heavily committed —
fight supply is capacity-constrained, not just gate-constrained), plus
merit-based refusals (upset-spectacle, purse-fit, marquee-draw). Player
fights 16 in 25 weeks (measurement off-by-one also fixed — scan was querying
the post-increment week), 7 unique opponents, repeat rate 13%. Opponent fame
delta median −74: promoters cannot find fair matches for elite warriors —
supply-side texture Phase 1 gate design must reckon with.

Phase 1.0-RED proper (gate tuning) is unblocked: measurement is trustworthy,
responses flow, and the remaining levers are behavioral rather than wiring.

### 1.0b — supply evidence deep-dive (2026-12-01, per-offer lifecycle records) — REFRAMES PHASE 1

Per-offer lifecycle extraction (`offerRecords` added to the funnel) plus a
fight-provenance probe on elite s12345/25w produced findings that reorder
the Phase 1 work entirely:

1. **79% of "player-involving" offers are intra-player spam (136/172).**
   Promoter matchmaking has NO same-stable exclusion anywhere —
   `evalOpponentCandidate` filters self/matched/recent/avoids but never
   stablemates. (Validation correction: the "never same-stable" canon line
   governs the AIvsAI world-matchmaking algorithm specifically, and the
   stablemate guards are tournament-bracket-specific — neither mentions
   promoter matchmaking, which postdates the spec. The exclusion is instead
   an ADJUDICATED design decision — see validation ledger — justified by the
   cross-stable principle canon establishes for every other matchmaking
   lane plus the zero-sum supply-cannibalization logic below.) Because the elite roster's four warriors are each other's
   closest score-window neighbors (`candidateScore = personality×100 − gap`
   rewards proximity), the promoter pairs them with each other in nearly
   every scan. 6 of these spam offers even SIGNED.
2. **Real player-fight provenance over 25w: cross-stable 2, intra-stable 6,
   tournament 8.** The offer pipeline delivers essentially ZERO real fights
   to a dominant player; the seasonal tournament bracket carries the entire
   competitive experience, and six warrior-weeks burn on zero-sum stablemate
   fights. The earlier headline (16 fights, 7 unique opponents, 13% repeat)
   was measurement noise — true cross-stable supply is 36 offers (~1.4/wk)
   producing 2 fights.
3. **The direction-B response pipeline is healthy post-fix.** Cross-stable
   expired-silent count: ZERO — every cross-stable offer receives a rival
   verdict in its window. The 131-silent mass was entirely intra-player
   offers (no rival exists to respond). 1.0a's fix is confirmed sufficient.
4. **Cross-stable expiry anatomy:** (Declined, Pending)×17 — mostly
   `already-booked-that-week`×18 overall, a CONCENTRATION artifact: 11 unique
   rival opponents appear in offers, two warriors soak 23 of 36 (the only
   in-window rivals everyone chases); they accept one bout-week and the rest
   of the chase-pack declines. (Accepted, Pending)×5 — player-side pass-through. (Validation correction:
   the autopilot cap is one offer PER WARRIOR per week, not one globally —
   `applyWarriorPayload` runs per warrior. The pass-throughs are advisory
   decisions or prior commitments, not a cap artifact; the harness council
   advisor IS the realistic player model, so harness realism work is modest
   priority, not a measurement blocker.)
5. **The fame-gap gate is inert at observed fame scales — with two validation
   caveats.** No rival is ever +300 above an elite player warrior, and player
   warriors at 120-210 fame never reach +300 above even a green rival
   (210 < 30+300) — the flat +300 is mis-scaled to a game whose fame range
   is 0-~300. Caveat (a): it is NOT structurally inert — a 400+-fame warrior
   vs a weak opponent would trip it. Caveat (b), the important one: 6 of 25
   declines in the dataset carry NO reason note because the
   `verifyBoutAcceptance` pre-gate in slate.ts discards its reason — the
   "zero fame-gate declines" claim is unfalsifiable until that transparency
   defect is fixed (now 1.0c). Deprioritization stands but as
   evidence-gated-with-incomplete-evidence. Same caution for matchup-
   skepticism (zero occurrences — supply rarely reaches evaluation in-window)
   and the repeat-pairing extension (2 cross fights — nothing to measure).

**Phase 1 schedule — validation-restructured (strict test-first; see ledger
below for the verdicts driving each ordering decision):**

- **1.0c-RED — pre-gate reason persistence (FIRST, measurement-unblocking).**
  `weatherGateDeclined` in slate.ts discards the `verifyBoutAcceptance`
  reason — 6/25 declines in the baseline are reasonless, making ALL
  gate-texture evidence unfalsifiable. RED spec: a pre-gate decline (weather,
  nemesis, fame, RECOVERY/SURVIVAL) persists its reason onto the offer's
  `responseNotes` exactly as negotiation-stage verdicts do. GREEN: thread the
  existing `acceptance.reason` through. Cheap, no behavior change, and it is
  a UI transparency fix in its own right.
- **1.0d-RED — funnel intra/cross measurement split (BEFORE any supply fix).**
  Band aggregates currently lump intra-stable spam with real cross-stable
  supply; without the split, D1's before/after measurement is meaningless.
  RED specs in `offerFunnel.test.ts`: band counters split offersCreated/
  outcomes/responses by `intra` (no opponent warrior) vs `cross`; fight-pair
  scanning excludes intra-stable fights from unique-opponent/repeat metrics
  (they pollute both today). GREEN: implement the split. Land before 1.1 so
  the baseline is re-measurable on the new instrument.
- **1.1-RED — same-stable exclusion specs.** New specs in
  `offerMatchmaking.test.ts`: (a) a candidate sharing the searcher's non-null
  `stableId` is never selected even when closest-in-window; (b) two PLAYER
  warriors are never paired — validated constraint: roster warriors carry NO
  `stableId` (probe: rival warriors 691/691 carry it, player warriors null),
  so the exclusion must key off `ctx.playerWarriorIds` membership for the
  player pair, mirroring the feud-owner keying pattern; (c) feud-lane
  non-regression — bloodfeud targets remain selectable (they are cross-stable
  by construction, but pin it); (d) challenge/avoid interactions unchanged.
  No existing pins break — same-stable behavior is currently untested.
  GREEN: implement in `evalOpponentCandidate`. ADJUDICATED design decision
  (not a canon citation — see ledger); record in BACKLOG §3.
- **1.2-RED — additive score-window specs replacing the proportional pins.**
  Validation refinement: compositeScore = fame + winRate×100 + kills×50 is
  ADDITIVE — a ±25% proportional window around an elite score (~305-400)
  excludes nearly the whole world (median ~85), while around a weak score it
  is razor-thin in absolute terms. Proportional widening preserves the
  mismatch; the band must be absolute-width (personality-scaled width, not
  personality-scaled ratio). RED specs REPLACE the existing pins
  (`offerMatchmaking.test.ts` "restricts candidates to the gap-threshold
  score window" / "includes boundary scores exactly on the window edges") —
  rewritten deliberately, documented in-spec. Exact width constants
  evidence-tuned from the post-1.1 funnel baseline before authoring.
- **1.3-RED — rival-bid pool inclusion (the original conversion.ts item).**
  Untargeted bids may select player warriors, fame-proximity weighted;
  caps re-keyed on outcome not bid intent. Test files per the original
  inventory (`boutBidding`/`playerBids`).
- **1.4-VERIFY — funnel before/after on ≥2 seeds with the 1.0d split
  instrument**; slow-tier integration; seeded re-baselines as needed.
  Decision gate after measurement: does the dominant-player pressure system
  (threat.ts/negotiation.ts) need de-tuning now that supply flows — measure
  matchup-skepticism decline rates on the repaired reason-texture first.
- **Deferred, evidence-gated:** fame-gap redesign (inert at observed scales —
  re-evaluate on post-1.0c reason texture), threat-system tuning (measure
  first), repeat-window extension (no data), avoid-expiry (orthogonal,
  still valid but not starvation-critical), harness autopilot realism
  (modest — the council advisor is the realistic player model).

### 1.0-RED/1.1-GREEN/1.2-VERIFY — SUPERSEDED (2026-12-01, second validation pass)

The pre-evidence item list written before the funnel existed is replaced by
the validation-restructured schedule in §1.0b above. Disposition of every
original item: conversion.ts pool inclusion → **1.3-RED** (still valid);
fame-gap redesign → deferred, evidence-gated on post-1.0c reason texture;
avoid-expiry → deferred (orthogonal, not starvation-critical); repeat-
pairing penalty → deferred (no measurable data); the slow integration spec
asserting improved unique-opponent supply → **retained, folded into
1.4-VERIFY**; the dominant-player pressure system accounting → **retained
as the 1.4 decision gate** (de-tune only if post-fix matchup-skepticism
decline rates prove it over-blocks the repaired supply).

---

## Phase 1 — execution status (2026-12-01, through HEAD e6850537d)

| Item                             | Status                                                                                                                            | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0c pre-gate reason persistence | **LANDED** `32679bbdf`                                                                                                            | Reasonless declines 6/25 → **0** in all subsequent runs                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 1.0d funnel intra/cross split    | **LANDED** `08f53da97`                                                                                                            | Driver prints `split: intra=… cross=…`; instrument of record for all measurements below                                                                                                                                                                                                                                                                                                                                                                                       |
| 1.1 same-stable exclusion        | **LANDED** `425ec72d5` + fixture repairs `717b47d14`, contractCycle repair follow-up                                              | Intra spam 136/172 → **0**; offers 163→67 (all cross-stable); opponent fame delta −74 → −28; repeatRate 13% → 0%. Fixture fallout was deliberate-update repair: PromoterPass window specs and contractCycle both pinned the spam behavior (warriors all in player roster); contractCycle repair also exposed a populateTestState quirk — engine-factory warriors never stamp `status`, so isActive() filters them from every pool (pre-existing infra quirk, noted for mason) |
| 1.2 additive score-window        | **LANDED** `e6850537d`                                                                                                            | Semantics correct and pinned (non-scaling spec). Constants evidence-tuned through two funnel iterations — wide (120–210pt): supply flood 19.56 offers/wk, fame delta −126, junk-mismatch volume; tight (40–140pt, shipped): 4.12 offers/wk all cross-stable, repeatRate 0%, uniqueOpponents 6, player fights 7, fame delta −87. Width is an admission gate, not a preference — candidate scoring still ranks by proximity                                                     |
| 1.3 rival-bid pool inclusion     | **DEFERRED to next session**                                                                                                      | Channel analysis post-1.2: promoter channel now flows (103 offers/25wk). Rival-bid remains 0 but is the SECOND supply channel — its marginal value drops as promoter supply normalizes. The residual starvation is no longer offer volume — it is opponent quality (see below) and response-week capacity. Implement when Phase 2 mint normalization creates worth-bidding opponents, or sooner if a seed shows promoter-only supply insufficient                             |
| 1.4 verify + pressure gate       | **PARTIAL** — single-seed elite verified per step; multi-seed + slow-tier integration + pressure-system decision gate outstanding | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

### Key strategic finding from the 1.2 tuning evidence

The residual opponent fame delta (−87 at shipped constants) is **structural**,
not a window defect: elite player warriors (scores ~305–400) sit far above a
field whose mints don't scale with world age (Phase 2 diagnosis). Within any
window, candidate preference already picks the closest opponent — the delta
reflects what the pool OFFERS. **The binding constraint on bout quality has
shifted to the world's power curve: Phase 2 mint normalization is now the
highest-value item in the campaign.** Further window widening only deepens
mismatches; further tightening recreates the 1.1 concentration pathology
(one warrior soaking 42/68 offers).

### Fast-tier guard status at checkpoint

Campaign-owned guard surface clean. Remaining fast-tier failures are all
parallel-campaign or pre-existing: duplication ×2 + file budget (+1 fn >80)
trace to the parallel combat lethality campaign (`killWindow.ts` 118 lines,
riposte/guardBreak test pairs); scan-in-loop tierProgression + handler-keys +
phase-pending markers pre-existing/parallel. Do not fix in this lane.

---

## Phase 2 — Mint normalization (corrected mechanism)

### 2.0a — mint-anomaly root cause (FIRST): explain the 82-mints-in-25-weeks

telemetry before trusting any power-curve output — distinguish floor-refill
churn, bankruptcy-succession churn, and detection artifacts (e.g. roster
identity instability). Fix the detector if artifactual.

### 2.0a — RESOLVED 2026-12-01 (HEAD 391399a17)

**Diagnosis — all three hypotheses adjudicated:** the mint volume is REAL, not
artifactual, and it is **bankruptcy-succession churn exclusively**. Decisive
deduction: 25 weeks contain no seasonal boundary, so the seasonal churn
(ExpansionService) can never fire within the measurement window — yet 88
mints were observed, in weekly batches of 1-6. Successor minting is the only
weekly mint path, so every observed mint is a bankruptcy replacement:
**~3.5 stable bankruptcies per week** out of a ~90-stable floor population.
The revolving door pins the world at rookie power (median TOT ~71 at week
12, unmoved from the week-2 baseline) because (a) successors minted at
literal catch-up 0 and (b) floor-refill/expansion mints keyed catch-up to
the seasonal calendar week — the seasonal lottery exactly as predicted. The
mortality itself is a rival-economy symptom (starvation, STABLE_STARVATION
_WEEKS=8) adjacent to the parallel economy campaign; the catch-up defect is
what made it fatal to the power curve.

**2.0-RED + 2.1-GREEN (world-age keying) LANDED in one cycle** `391399a17`:
three RED specs (successors stronger in older world / floor-refill scales
with age not season / seasonal-invariance anti-lottery) → all three mint
paths (`successorMint`, `churn` floor-refill, `expansionService`) now pass
`state.absoluteWeek`. Two residual proportional-window pins in
PromoterPass.test.ts surfaced as 1.2 fallout during verification — they
live in the pipeline-level suite the 1.2 spec rewrite didn't sweep —
deliberately rewritten for additive semantics.

**Verification debt DISCHARGED 2026-12-01 (same day, post-conformance sync):**

1. ✅ Full fast tier: **11360/11362 pass, zero mint-related fallout** — the
   only 2 failures are the long-standing pre-existing items (`handler keys`,
   `tierProgression` scan-in-loop). No seeded re-baselines were needed: the
   seeded suites either don't exercise live bankruptcy churn or are
   distribution-tolerant. Type-check clean, lint clean (pre-existing
   fast-refresh warnings only). The parallel conformance batch fixed the
   duplication/file-budget guards in the same window.
2. ✅ 2.2-VERIFY delivered at 104-week resolution (funnel diag, elite,
   seed 12345) — the curve shape is fully determined by week 52 since the
   catch-up cap binds at week 40, so the 1000w oracle is unnecessary for
   this question:
   - **World median TOT: absW2=70 → absW27=85 → absW52=110 → absW77=111 →
     absW102=111.** Pre-fix it pinned at ~71 forever. The year-2 plateau at
     ~111 is the equilibrium of the inherited curve shape (rookie base 70 +
     cap 40): the median IS effectively the mint ceiling because churn
     recycles the population before careers compound.
   - **The original starvation pathology is measurably resolved end-to-end**:
     opponent fame delta median **−25** (was −74 pre-campaign, −87 post-1.2);
     player fights **45 in 104wk** (0.43/wk vs 0.28/wk post-1.2);
     uniqueOpponents **24** (was 5–6); repeatRate **0%**; rival-bid channel
     produced its first-ever non-zero offers (3). Decline texture is now
     dominated by legitimate world friction (recovery-phase ×257 — the
     parallel lethality campaign's more dangerous world interacting
     coherently — and already-booked ×237), not broken supply.
   - mints 538/104wk (5.2/wk) — churn volume unchanged, confirming it as an
     economy symptom independent of mint power.
3. Magnitude normalization (2.1 second half) — adjudication-ready with this
   evidence: mints now enter AT the world median by construction (median ≈
   mint ceiling 111). Open question: should catch-up target below-median
   (rookie headroom) or is instant-median correct for a high-churn world?
   The healthy-pyramid evidence (elite players at 150+ facing near-parity
   opponents) does not damn the current shape. DEFER as an explicit
   adjudication item — evidence insufficient to justify further tuning
   without a design decision on what the rookie/veteran power relationship
   SHOULD be.
4. Churn volume (5.2 bankruptcies/wk) — confirmed independent economy
   symptom; coordination note stands for the parallel campaign's economy
   items, not absorbed into this lane.

**Phase 2 verdict: the power-curve repair is EMPIRICALLY VALIDATED. The
campaign's original problem statement — elite players starving for
opponents — is measurably resolved at the supply level.** Remaining Phase
1.4 items (multi-seed confirmation, slow-tier integration, pressure-system
decision gate) and Phase 3/4 adjudications are the open frontier.

### 2.0-RED

- Tests pinning the **corrected diagnosis**: minted warrior attribute totals must scale with **world age (absoluteWeek)**, not seasonal week — e.g. same calendar week different years → same catch-up; same year different calendar weeks → same catch-up (currently fails — the seasonal lottery)
- Power-curve target tests derived from 0.1's measured world median TOT by career length
- Successor/expansion consistency tests (both paths same scale)

### 2.1-GREEN

- Key catch-up off `absoluteWeek` threaded through `generateRivalStables` — all three mint paths (`expansionService.ts`, `churn.ts` floor-refill, `successorMint.ts`) — then normalize magnitude to the measured curve, capped near world median TOT; same treatment for `catchupGold`
- Fame/tier seeding banded around world median rather than bare template `fameRange`
- Adjudication item: whether `difficulty` (currently only `rollCompetence`) should modulate normalized power

### 2.2-VERIFY — `bun run oracle:daily` (full 1000 weeks) before/after; power-curve telemetry; expect broad seeded re-baselines (mint shapes change the world)

---

## Phase 1.4 — multi-seed verification + pressure gate (2026-12-01)

**Multi-seed evidence (elite scenario, seeds 777 / 31337 at 52wk vs 12345 at 104wk):**

| Metric                     | s777 (52wk) | s31337 (52wk) | s12345 (104wk) |
| -------------------------- | ----------- | ------------- | -------------- |
| opponent fame delta median | −112        | −106          | **−25**        |
| unique opponents           | 14          | 13            | 24             |
| repeat rate                | 0%          | 0%            | 0%             |
| offers/week                | 9.25        | 8.85          | 7.05           |

**Interpretation — the repair is real but time-shifted:** the consistency of
−106/−112 across independent seeds rules out seed luck; the contrast with the
104-week −25 means the divergence is the measurement WINDOW, not the seed.
Year 1 remains a quality famine for a forced-elite player — the catch-up cap
only saturates around week 40 and the world median doesn't reach ~110 until
week 52. Steady state (year 2+) is healthy. Supply volume and diversity are
up across all seeds (13–24 unique vs 5–7 pre-campaign, 0% repeats vs 13%).

**NEW STRUCTURAL FINDING — the initial world is a rookie uniform blob:**
`worldSeeder.ts` mints the entire starting world at catch-up week 0. A living
ancient world should open with a power DISTRIBUTION — veterans of varying
ages — not a uniform rookie field. The year-1 famine for elite players is
largely this artifact: there is no one worth fighting at game start because
nobody has ever developed. ADJUDICATION ITEM for the user (design-shaped):
seed initial stables with varied effective mint ages (e.g. uniform 0–40
catch-up distribution). Expected cost: world-generation byte-stream shift →
broad seeded re-baselines; benefit: the game opens in a living world instead
of a kindergarten.

**Pressure-system decision gate — RESOLVED: no de-tuning.** Evidence on the
repaired reason texture: matchup-skepticism accounts for 23/670 declines
(3.4%) in the 104-week run; the dominant refusals are legitimate world
friction (recovery-phase ×257 — the parallel lethality campaign's world
interacting coherently — and already-booked ×237). The dominant-player
pressure mechanics (Methodical coin-flip refusal, purse squeeze) function as
designed canon behavior without measurably starving supply. The audit's
concern is empirically answered: the pressure system is a minor channel,
not a starvation driver. No action; registered here as the adjudicated
disposition of the original plan item.

**Slow-tier ratchet LANDED** — `dominantSupply.slow.test.ts`: 52-week elite
harness asserting (a) power-curve climb (median TOT late ≥ 95, > early+15 —
measured 110 vs pre-fix pin ~71), (b) diversity floors (uniqueOpponents ≥ 8,
repeatRate ≤ 15%, cross-stable offers ≥ 100 — measured 13–14/0%/460+),
(c) hard zero intra-stable offers. Thresholds are regression floors with
wide margins, documented in-spec.

---

## Phase 3 — adjudications GRANTED + implemented (2026-12-01)

All three adjudication items approved by the user and landed test-first:

- **World-seed variance** `f886d45a0`~1: initial stables mint with effective
  ages uniform across 0-40 on a dedicated rng stream. Measured (elite s777
  52wk): opening median TOT 70 → **88**; year-1 fame delta −112 → **−95**.
  RED-first: spread/median/tail specs proved the uniform blob (spread
  literally 0) before implementation.
- **3a favorites reorder** `f886d45a0`~2: favorites-first ordering — counter
  overrides now anchor to the favorite rhythm identity (RED pin: favorite
  9/9 → shell-up override OE 8/AL 10). All 7 existing parity pins green
  throughout; 243/243 plan suite.
- **3b/3c per-warrior dossiers + counters** `0cf2267e9`: schema + write fold
  - derivation + counter consumption + serialization round-trip ratchet as
    one vertical slice; 19/19 green incl. correct-keying and cap eviction.

All four adjudications registered in BACKLOG §3. Counter magnitudes are v1
calibration — measurement-gated for future tuning, not tuned blind.

### 3.3-VERIFY findings (2026-12-01) — the probes caught a live production break

**The 3b/3c counters were dead in production from the moment they landed.**
strategicLayer keys warrior intel by warrior id, but every production seam
dropped the warrior identity: `rivalFightPlan`'s `opponentId` opt carried
the owner-namespace grudge fallback into the warrior-intel slot (two
namespaces, one slot), `getNPCPlan`'s call sites passed `undefined`,
`getAIPlan` passed nothing, `agentPlanForWarrior` dropped the resolved
opponent's id. Unit-level counter pins passed throughout because they
inject at the strategicLayer seam — exactly the blind spot 3.3-VERIFY was
designed to cover, and exactly why measurement/probe items are never
optional in this campaign.

Fix `18b4bb288` — RED-first production-seam specs (warriorIntelWiring.test.ts:
persistNPCPlans / getNPCPlan / getAIPlan all driven behaviorally red, plus a
namespace guard pinning that the grudge key alone must never key intel),
then plumbing across all three seams. 1842/1842 in touched domains, tsc clean.
Fixture lesson recorded: makeRival stamps stableId on roster COPIES — seam
tests must drive the stamped roster entries, not the makeWarrior templates.

Incidental hygiene in the same commit: contractCycle's dead `overrides` nests
flattened (fame intent was inert since the 1.1 rewrite — type-check caught it).

**Organic production proof (warriorIntelOrganic.slow.test.ts):** a live
26-week world (seed 31337) accumulates intel with no harness injection —
86/91 rivals carry entries, 4394 total across 1032 dossiers, tier texture
HEAVY 891 / OVER 85 / MEDIUM 320 / LIGHT 1169 / NONE 1929, ST-dominant 1131.
The counter-firing surface is real: ~22% of intel'd warriors trigger the
outlast counter, ~26% the respect-power counter. Floors calibrated in-spec.
The verification chain is complete: intel accumulates organically (this
probe) + seams carry the warrior id (wiring specs) + counters apply it
correctly (unit pins).

### 1.3 rival-bid pool inclusion — LANDED (2026-12-01, deferral condition met)

User adjudication: "do what you think is best" — re-opened 1.3 since Phase 2's
verified power curve satisfied the documented deferral condition.

RED-first: 5 specs in playerBids.test.ts (pool inclusion, per-rival + global
caps outcome-keyed, cap-exhausted fallback to rival opponents, avoid-veto
outcome-keyed). The mechanism: untargeted bids' candidate pool structurally
excluded state.roster — direction-A could never fire without a vendetta.
Fix in conversion.ts: hoisted bookablePlayer list joins the untargeted pool;
caps + avoid-vetoes re-keyed from bid intent to OUTCOME (pool-gated at
collection time — cap-exhausted bids fall back to rival opponents instead
of dying, preserving rival-vs-rival supply). The pairwise scorer already
weights fame proximity (±20 window) — spec language was descriptive.

**Funnel evidence (elite s12345 25wk, post-fix):** rival-bid channel **32 of
172 offers (19%)** — zero in every prior measurement ever. Player fights
**25 in 25 weeks** (was 0.43/wk post-2.0, 0 pre-campaign); signed 20;
uniqueOpponents 21; repeatRate 0%; intra-stable 0. Decline texture dominated
by legitimate capacity friction (already-booked ×69, tornado ×19,
recovery ×15). The two-channel supply system the campaign envisioned is
now measurably live.

Incidental repairs while landing: import.meta.env?.DEV guards (finalize.ts +
opfsArchive service — a recent conformance commit broke every raw-tsx
diagnostic lane); getNPCPlan bundled to an options object (param-budget
guard, ceiling 0); collection-time pool gating (scan-in-loop guard);
warrior-intel slow spec gained the production cap invariant.

### Remaining in Phase 3/4

- ~~3.3-VERIFY~~ DONE (2026-12-01): caught + fixed the production wiring break; organic proof ratcheted in slow tier
- Phase 4 continuous-threat migration + vendetta-provenance + the tournament
  seeding adjudication (not yet presented)

### Phase 4 progress log (2026-12-04)

- **4.0a DONE** (`38b688b7c`): continuous composite threat score landed —
  rank standing (weight 0.5, inverted best-rank percentile) + fame share
  (0.3, parity-relative) + recent form (0.2, 4-week window, 0.5 neutral when
  no fights). Band ladder derived from score: Dominant ≥ 0.6, Moderate ≥ 0.3.
  `computePlayerThreatLevel` redefined as score→band projection — zero
  consumer signatures changed. Migration fallout exactly as predicted: 5
  step-function pins. Fixture migrations, all deliberate and documented:
  - `playerPressureState` (shared fixture): genuine dominance texture —
    top rank + fame 400 vs modest rival field + 3 recent player wins;
    control stays thin on all axes. NOTE: `makeGameState` player id is
    `'p1'`, not `'player-1'` — fight-record stableIds must match it.
  - crownWorker dominant fixture: same enrichment inline.
  - agentCore pin rewritten into TWO pins: rank-only dominance caps below
    Dominant (the composite's core semantic) + full-texture dominance reads
    Dominant.
  - Showman upset-chase / Methodical refusal / purse-squeeze behavioral pins
    SURVIVE intact under enriched fixtures — strongest evidence the conversion
    preserves consumer texture for genuine dominance scenarios.
- **4.0b vendetta DONE** (`f93dc4c46`): continuous dominance-vendetta ramp
  landed — `chance = 0.25 * clamp01((score - 0.2) / 0.4)`, zero at/below 0.2
  with NO rng draw consumed (determinism-texture pin counts draws), exactly
  0.25 at the Dominant threshold, capped there v1. Personality gate intact.
  Score threaded through IntentContext.playerThreatScore (rides the
  perception snapshot, per the perception contract). RED-first with 6 pins;
  1052/1052 AI-surface green, zero fallout — every legacy pin either
  constructed Dominant scenarios (exact continuity) or sub-floor ones
  (exact neutrality). IMPORT TRAP: `computePlayerThreatScore` lives in
  `memory/perceptionSnapshot`, NOT re-exported through agentCore — vitest
  strips types so a wrong-source import fails silently unless the fallback
  path executes in a test.
- **4.0b negotiation + crown DONE** (2026-12-04): all continuous consumers
  migrated onto the shared `dominancePressure(score)` normalization
  (perceptionSnapshot export — clamp01((score-0.2)/0.4), zero ≤0.2, saturated
  ≥0.6). Consumers must use THIS normalization, never invent their own.
  - matchupSkepticism: Methodical floor lerps baseFloor→0 with pressure;
    Pragmatic unchanged deliberately (risk-pricing is Methodical's
    differentiator). NOTE: style edges are integer-valued, so fractional
    floors discriminate in steps at integer crossings — still continuous
    across the population, and the pins capture it exactly (score 0.45 →
    floor -0.75 declines a -1 edge legacy Moderate accepted).
  - purse squeeze: tightness = max(greedy ? 1 : 0, pressure); margin lerps
    50→20 — fame floor = fame - (50 - 30*tightness).
  - crownWorker: `dethroneBonus(score)` extracted as exported pure helper —
    3*pressure, exact at both ends. Unit-pinned directly (zero/ramp/saturation/
    monotone); integration continuity via the enriched dominance pins.
  - Showman upset chase STAYS band-projected — spectacle acceptance is
    inherently binary; documented deliberate band-retained consumer.
  - RED-first throughout: continuousPressure.test.ts (5 pins — score-targeted
    fixtures with self-validating toBeCloseTo score assertions, so composite
    weight changes fail the fixture pin before the behavioral one) +
    crownWorker.dominance.test.ts interpolation describe. Zero fallout:
    295/295 workers+audit, every legacy pin either full-dominance (exact
    continuity) or sub-floor (exact neutrality).
  - Fixture score math documented in-spec: rank-only texture → score exactly
    invertedPercentile*0.5 + 0.1 (neutral form). Rank 3/10 → 0.45; rank
    1/10 → 0.55 (still Moderate band — the anti-cliff evidence).
  - IMPORTANT perception-contract note: the score must ride existing
    perception/plumbing channels (snapshot field, threat context, intent
    context) — consumers must NOT re-scan world collections per the
    rival-ai skill contract.
- **4.0c vendetta provenance DONE** (`7d64bb11c`): rollVendettaProvenance
  extracted ('grudge'|'dominance'|null, exact legacy draw order preserved),
  probe-threaded through pickWeeklyIntent → updateAIStrategy →
  resolveVendettaTarget. Dominance-triggered vendettas now hunt the player —
  never the dossier nemesis or an unrelated grudge. The dossier-argmax
  targeting fallback is DEAD: season objectives never produce VENDETTA
  (verified — kinds are CROWN/TREASURY/REBUILD/TOURNAMENT), so grudgeless
  vendettas are definitionally dominance-triggered. Fixture lesson:
  makeAiTestRival owner overrides WIPE personality (defaults to Pragmatic
  in buildIntentContext) — vendetta-prone fixtures must set personality
  explicitly. Composite-score fixture trap: single-entry rankings read
  inverted-percentile 0, and fame ratio needs a rival field — thin fixtures
  silently produce sub-floor scores.
- **4.0b negotiation+crown DONE** (`4be239800`) — see above entries.
- **Param-budget refactor** (`741b6f85c`): pickWeeklyIntent is now an options
  object (seed/rng/perception/probe) — the probe addition had pushed it to
  6 plain params against the ratcheted-zero ceiling. ALL positional call
  sites migrated; 83/83 intent surface green.
- **CRITICAL VERIFICATION-LANE TRAP** (documented for every future session):
  `bun x tsc --noEmit` against the root tsconfig is a SILENT NO-OP — the
  root is a references-only shell with `files: []`, so it type-checks
  NOTHING while exiting 0. The real lane is `bun run type-check`
  (tsr generate + typescript7 --build). Session-long reliance on the no-op
  lane meant type hygiene was only verified at the end; the behavioral
  suites are runtime-true regardless, but several unused-var/type errors
  surfaced only when the real lane ran. Never substitute the shortcut.
- **4.2 funnel evidence** (elite s12345 25wk, post-Phase-4): rival-bid
  channel stable at 32 offers (the pressure systems modulate negotiation,
  not bid volume — as designed); negotiation texture shows the continuous
  migration biting: purse-fit declines x4 (squeeze), tournament-hunger x3.
  Player fights 18 vs post-1.3's 25, signed 16 vs 20 — single-run noise vs
  pressure-system signal NOT adjudicated; the multi-seed pass is the
  instrument for exactly this. Decline texture remains legitimate world
  friction (already-booked x57, tornado x20, recovery x10).
- **4.2 multi-seed adjudication — NOISE, not signal** (2026-12-04, elite
  25wk x 4 seeds):
  seed fights signed unique rival-bid repeat
  12345 18 16 15 32 0%
  777 32 28 28 42 3%
  42069 16 14 14 17 6%
  90210 26 24 21 30 8%
  Player fights spread 16-32 (mean ~23) — the post-1.3 measurement of 25 is
  a mid-high draw INSIDE the distribution, 18 a low-mid one. The 'drop' is
  seed variance, not systematic pressure suppression. VERDICT: the
  continuous-pressure migration is volume-neutral — pressure ramps through
  the Moderate band without choking dominant-player fight supply.
  Determinism re-validated: seed 12345 reproduces exactly across runs.
  WATCH ITEM: repeatRate drifts 0-8% across seeds (uniformly 0% post-1.3) —
  correlates with per-seed world richness; monitor, no action now.
  Rival-bid channel robustly alive in every seed (17-42).
- **4.2-VERIFY COMPLETE** except the user's canon adjudication: e2e
  dominance-provenance pin landed + green (G.2, 4/4 slow); multi-seed
  verdict above. Tournament bracket seeding adjudication STILL open for
  the user — the last Phase-4 item.
- **4.1 tournament bracket seeding — APPROVED + IMPLEMENTED** (2026-12-04):
  user adjudicated "seed the brackets" over open-draw tradition.
  buildTournament now arranges canonical seed positions instead of wholesale
  shuffle: ranked entrants sort by overallRank, unranked tail seeds after
  (rng-shuffled among themselves — bracket variety preserved where seeding
  is meaningless). Canonical positions via recursive 1,2 nesting
  (`canonicalSeedOrder`): 1v2 final-only, top-4 semis-only, top-8
  quarters-only. Non-pow2 fields pad to the next power of two — byes fall
  to the WORST seeds (size+1 pairing argument proves both-empty pairs
  impossible and empties always land in the D position, matching the
  existing bye mechanism exactly). Rankings threaded through all three call
  sites (core/emission/championsTournament). RED-first: 5 seeding pins
  (opposite-halves, top-8 separation, quarter distribution, input-order
  independence, bye placement). Zero fallout: 518/518 matchmaking +
  702/702 championship+pipeline — pre-built bracket fixtures unaffected,
  unranked fields preserve legacy shuffle texture.
- **File-budget ratchet upheld**: my own campaign growth pushed
  buildConversionCtx (81), populateInitialWorld (84), applyStrategicLayer
  (91) over the 80-line band — count went 22→24. Decomposed the first two
  back under (collectBookablePool dedupe, mintOpeningPlayerRoster extraction
  with rng order pinned) — count restored to 22. applyStrategicLayer at 91
  remains in-band (grandfathered) but is a decomposition candidate if it
  grows further.
- testQualityAudit lesson: the jsdom-pragma scanner regex-matches the bare
  word `window` even in comments ("form window") — engine test files should
  carry `// @vitest-environment node` proactively (sibling-file convention).

## Phase 3 — Plan-pipeline adaptation (adjudication-gated)

### 3.0 — Adjudication BEFORE test authoring

Present with evidence; user decides each; outcomes recorded in BACKLOG §3:

- (a) **Favorites ordering** — reordering makes favorites the baseline counters adjust; but it revises the explicit V26 contract documented in `discoveredFavorites.parity.test.ts` ("slots after the strategic layer"). Recommendation: approve reordering (counters are pointless otherwise for veterans — exactly the warriors with most intel) and rewrite the parity contract deliberately, keeping the strict-information-parity constraint (only `discovered.*` fields read) intact
- (b) **Per-warrior dossiers** — extend stable-keyed `opponentDossiers` with per-warrior entries (style, dominant attributes, armour weight/encumbrance). No canon conflict; cost is schema + memory bounds (dossier cap already exists)
- (c) **Attribute/encumbrance counters** — new intel rules keyed on (b)
- **Excluded** (validated as authored intent): Pragmatic phase-shift, `stableIsAvoided` personality list

### 3.1-RED — tests per adjudicated scope; `discoveredFavorites.parity.test.ts` rewritten deliberately if (a) approved — never silently re-baselined

### 3.2-GREEN — implement approved items

### 3.3-VERIFY — plan-behavior probes (style-probe/balance-lab) + full suite

---

## Phase 4 — Continuous threat & targeting

### 4.0-RED

- Continuous-threat unit specs (0-1 score from fame share + recent win rate) in `perceptionSnapshot.test.ts`
- Migration specs for **all** ternary consumers — including the negotiation-stage dominant-player pressure (`playerPressure.test.ts`) and vendetta predicate — not just the intent engine
- Dominance-provenance vendetta-targeting specs (`skepticism.ts` / `vendettaPlayer.e2e.slow.test.ts`)

### 4.1-GREEN

- Continuous score + derived-band compatibility view for consumers; smooth vendetta probability scaling; vendetta trigger provenance threaded so dominance-triggered vendettas target the player
- **Adjudication item**: tournament bracket seeding vs open-draw tradition (`committee.ts`); if approved, seed top ranks to meet late, update `ncaaCommittee.test.ts`/`tournamentSelectionCommittee.test.ts` deliberately

### 4.2-VERIFY — e2e vendetta slow spec; funnel pressure metrics; full suite

---

## Phase 5 — Economy & lifecycle residuals

### 5.0 — ~~Adjudication: subsidy phasing~~ ADJUDICATED + IMPLEMENTED (2026-12-04): wealth-tiered phasing. Evidence (seed 12345 elite 26wk probe): 86/90 rivals drawing subsidy including 8-10k treasuries pulling thousands — a permanent entitlement, not the intended young-stable trampoline. Shape: full below `LEAGUE_SUBSIDY_TREASURY_FLOOR` (1000), linear fade to zero at `LEAGUE_SUBSIDY_TREASURY_CEILING` (5000), implemented inside `computeWeeklyBreakdown` (universal across callers; omitted treasury reads as young — contract compat). RED-first in leagueSubsidy.test.ts. Post-change texture: negative-bucket stables still 25/25 full support, 0-1k 32/32 full, 1k-5k faded (22/37 partial, avg 715 vs 1059), zero 5k+ drawers. 1171/1171 economy+AI sweep green. Backlog §3 documentation updated deliberately.

### 5.1-RED — ~~specs for adjudicated subsidy shape + style-weighted non-TP training focus~~ LANDED (2026-12-04): subsidy in 5.0 commit; training doctrine — `STYLE_TRAIN_ORDER` canon-derived per-style train orders (fighter-concepts-arena-93 doctrine: lunger WL-first highest endurance burn, slasher WT/WL/DF "never spend on speed", striker endurance/damage first, aimed-blow DF precision identity, WoS will keystone, etc). Ordering: TP-scum carve-out → WT godling burn (young low-wit, universal learning) → style doctrine → seasonal/lowest fallback. KEY DESIGN FACT: every doctrine covers all 6 trainable stats, so the fallback is reachable ONLY by un-scum TP builds (WT>=15 & DF>=11) — the 7 migrated seasonal/fallback pins were rewritten to un-scum TP warriors, the population that genuinely experiences the fallback. RED-first 6 doctrine pins + 1 precedence control.

### 5.2-GREEN — ~~implement; measure population effect~~ MEASURED (2026-12-04): 26wk elite probe (seed 12345), veterans 5+ fights by style. Directionally doctrine-consistent: AIMED BLOW DF 17.6 vs 11-14.5 all other styles (precision identity visible); LUNGING WL 19.9 highest-of-styles (endurance burn canon); STRIKING WL 18.6/ST 16.3 endurance-damage forward; PARRY-RIPOSTE WT/DF the top non-WL stats; SLASHING WT/WL high with CN 8.5 bottomed. HONEST CAVEAT: no pre-change baseline captured — creation rolls confound (creation doctrine also favors these stats), so this is directional texture validation, not proof-of-delta. Registered as monitor item: a true before/after needs the same seed run on pre-doctrine code.

### 5.3-VERIFY — COMPLETE (2026-12-04): oracle:daily 1000wk comparison + economy slow harnesses. VERDICT: economy healthy on every oracle floor, with confounders documented honestly. Gold mean 16687/median 14240 vs Nov-24 baseline 15406/3579 — median up 4x BUT confounded: weekly bout volume nearly doubled (125k->210k, the intended Phase 1-3 supply repair), so stables earn through the arena now; mean/median ratio compressed 4.3x->1.17x = broad-based earnings, not top-heavy subsidy hoarding. Kill rate 11.26% in the 8-15% design band (parallel combat campaign's terrain). The subsidy fade's isolated effect is swamped by supply-repair income in this diff — the 5.0 probe remains the clean evidence. ATTRIBUTION VERIFIED: balance.slow matchup failures (7 matchups >80%, all PR-weakness syndrome) reproduced BYTE-IDENTICAL at pre-doctrine commit 4b86c363c — entirely the parallel campaign's documented item-7 terrain, training doctrine byte-neutral on that fixture surface. MONITOR ITEM: BASHING win rate 33.5% flagged by oracle recommendation — was already 2nd-lowest (44.4%) pre-campaign; whether doctrine ordering affects style strength is unknown (no pre-doctrine oracle exists) — if investigating, run the oracle on a pre-doctrine checkout first rather than assuming.

---

## Cross-cutting verification (every phase)

- [ ] RED commit lands independently and fails for the right reason before any GREEN work starts
- [ ] `bun run test` + `bun run type-check` + `bun run lint` per commit
- [ ] Targeted: `bun run test --reporter=verbose "src/test/engine/ai/"` + domain paths per phase
- [ ] `bun run test:slow` when touching pipeline/determinism/economy paths
- [ ] `bun run oracle:daily` for economy/balance-affecting phases; compare `docs/reports/daily-balance-report.md` deltas
- [ ] Funnel before/after evidence attached to each phase's `MEGAPLAN_BACKLOG` registration
- [ ] `verify-implementation` pass before claiming any phase complete

## Risks / constraints

- **Re-baseline cost**: Phases 1-2 shift seeded streams broadly; multi-seed probe discipline per BACKLOG §4 — never re-baseline just to stay in-band
- **Compounding difficulty**: Phases 1+2 both move difficulty — measure pairwise, and note the existing dominant-player pressure system may need de-tuning as supply opens up (double-compensation risk)
- **Shard determinism**: mint changes run inside rival-shard execution — draws key off `hashStr(entity.id)`, never scan order
- **Autosim parity**: direction-B acceptance changes automatically affect the player autopilot (shared `evaluateBoutOffer`) — funnel must split "rivals decline player" vs "player-side declines"
- **Sequencing dependency**: ~~Phase 1's exact fix list depends on 0.1 evidence~~ — RESOLVED by measurement: promoter matchmaking (`offerMatchmaking.ts` same-stable exclusion + window semantics) IS the binding constraint, confirmed per V4/V7; bid-pool inclusion is the second channel, not the first
- **Dirty tree**: ~~unrelated V22-D3 combat work in flight~~ — committed since; resolved. `snap.json` remains a harness artifact, deliberately untracked
