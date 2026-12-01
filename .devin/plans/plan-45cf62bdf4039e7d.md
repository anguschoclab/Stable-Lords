# Rival Stable AI — Systems & Balance Remediation Campaign (validated)

Phased, evidence-gated remediation of the rival-AI audit's five improvement areas, validated line-by-line against the codebase — with corrected mechanisms (seasonal-week mint lottery, gear double-spend, the pre-existing dominant-player pressure system), a mandated strict test-first schedule, and canon conflicts adjudicated per item.

## Summary

All five audit areas remediated in phases (user scope: "A and B" = phased execution, full coverage), measurement-gated, canon conflicts adjudicated per item and recorded in `docs/MEGAPLAN_BACKLOG.md` §3, delivered as small verified commits on main. **Every phase is test-first**: failing tests and diagnostics are authored and reviewed before any implementation begins in that phase. No backwards-compatibility or save-file constraints apply.

---

## Part 1 — Validation ledger (deep re-review, 2026-12-01, HEAD 2b393cd9a)

Every claim in the audit and every assumption in the draft plan re-verified against source. Verdicts: **APPROVED** (accurate), **CORRECTED** (directionally right, mechanism wrong), **DISPROVED** (incorrect).

### Audit findings

| # | Audit claim | Verdict | Evidence & correction |
|---|---|---|---|
| 1 | Player absent from untargeted bid pool | **APPROVED** | `conversion.ts:178-189` iterates `rivals` only; `generation.ts:331-342` `nonVendettaByStyle` matchup pool built from rival rosters only. Player reachable only via VENDETTA-on-player or Challenged bids |
| 2 | Flat +300 fame decline | **CORRECTED** | `boutAcceptance/index.ts:82` — real, but it compares **warrior-level fame** (not stable fame), applies only to non-Aggressive personalities, and only gates **direction-B** (rival responding to an offer). Direction-A inbound offers (rival proposes → player decides) never face it. Fame accrues +1/win, +3/kill (`careerUpdate.ts:131`) so elite warriors reach low hundreds over years — the audit's proposed ratio `max(300, ownFame×1.5)` only diverges from the constant above 200 fame and is **weakly motivated**; the real threshold must be evidence-designed |
| 3 | Player-bid caps (1/rival, 3 global) | **CORRECTED** | Caps exist (`generation.ts:31-32`) but key on **bid intent** (`bid.targetStableId === player.id`), not outcome — an untargeted bid that happens to land on a player warrior bypasses both caps today. Any pool-inclusion fix must re-key caps on the resulting offer's participants |
| 4 | `stableIsAvoided` starves the player | **CORRECTED** | `stableIsAvoided` only filters rival-vs-rival untargeted pairing (`conversion.ts:185`); player-targeted bids bypass it. Its player impact is indirect. Avoidance never expires — that part is accurate — and `OpponentDossier.lastSeenWeek` already exists, so expiry is implementable without schema surgery |
| 5 | Gear-policy precedence bug | **APPROVED — and worse** | `rosterWorker.ts` `applyGearPolicy`: EXPANSION bypasses the 1000g gate. Validation additionally found: (a) the EXPANSION/VENDETTA branch prefers `champWarrior` — the **same champion branch 1 just bought for**, a guaranteed second 150g no-op the same week; (b) `buyGearUpgrade` charges `treasury -= 150` **before** `applyGearUpgrade` runs, and `applyGearUpgrade` never compares against current equipment — since free weekly `refitRosterWeapons` already keeps loadouts fitted, repeat purchases are largely deterministic no-ops. The champion bleed is worse than "unconditional": it's frequently double |
| 6 | Catch-up mints reach ~110 pts vs player 70 | **CORRECTED — mechanism misdiagnosed** | The 70-pt budget parity and `catchupStats=min(40,week)` are real. **But `week` is the seasonal calendar week (1–52), not world age**: `weekPipeline/context.ts:19-22` wraps `nextWeek` to 1-52; expansion mints pass `state.week`; churn mints pass the same seasonal `nextWeek`. A mint in calendar week 50 of **year 1** gets +40; a mint in week 3 of **year 6** gets +3. It is a *seasonal lottery disconnected from world progression entirely* — almost certainly a defect introduced when `absoluteWeek` was retrofitted, not a designed catch-up curve. Successor mints pass literal `0` (`successorMint.ts:23`); initial world passes `0` (correct). Three mint paths, three different scales |
| 7 | Favorites overwrite counters | **APPROVED — with contract caveat** | `coreGenerator/index.ts:165` runs after all counter layers and overwrites OE/AL/tactic absolutely while counters are small deltas (±1-2, `modifiers.ts`). **But** `discoveredFavorites.parity.test.ts` explicitly documents the hook position ("slots after the strategic layer / before challenge-plan emission") — it is a deliberate, test-pinned V26 contract. Reordering revises documented design → adjudication item, not a bug fix |
| 8 | Step-function threat | **APPROVED — with integration caveat** | Percentile ternary confirmed (`perceptionSnapshot.ts:47-49`). **But the audit missed that the ternary already has behavioral teeth**: `boutAcceptance/threat.ts` + `negotiation.ts` implement an existing dominant-player pressure system — Methodical camps refuse coin-flips vs a Dominant player, everyone squeezes purses harder, Showmen chase upsets (pinned by `playerPressure.test.ts`). Phase 4's continuous conversion must migrate these touchpoints, not just the vendetta predicate |
| 9 | Vendetta targets grudges first | **APPROVED** | `skepticism.ts` `resolveVendettaTarget`: any grudge → dossier argmax → player last. A dominance-triggered vendetta can land on a stale rival-on-rival grudge |
| 10 | Unseeded tournament bracket | **APPROVED** | `committee.ts`: top-40 invites + style champions + bubble random fill confirmed accurate; bracket pairing is `rng.shuffle` with no seeding. Canon status of open draws unknown → adjudication item |
| 11 | Bankruptcy grace bug | **DISPROVED** | Adjudicated behavior with explicit rationale comment in `bankruptcyService.ts` ("predates tracking — not provably new, so no grace"). All live mint paths stamp `establishedAbsoluteWeek`. Removed from scope |
| 12 | Missing Pragmatic phase-shift | **DISPROVED** | Authored intent: "Pragmatic authors no reactive shift — the plan is the plan" (`strategicLayer.ts`). Removed from scope |
| 13 | Training fully style-blind | **CORRECTED** | TP-scum canon train order + WT learn-floor exist; seasonal/lowest-stat fallback dominates non-TP styles. Partial truth — scope narrowed to non-TP style-weighting |
| 14 | Flat ±25 recruit jitter | **DISPROVED** | `competenceJitter` scales by `(1 − competenceQuality)` (`competence.ts:65-75`) — Master owners ≈ 0 jitter. No action |
| 15 | Doc drift (BACKLOG §3, test comment) | **APPROVED — and worse** | Both skill files also cite the removed `AI_TRAINING_EFFECTIVENESS` as a live house rule (`rival-ai/SKILL.md:60`, `stable-management/SKILL.md:89`) — the audit missed those |

### Draft-plan assumptions

| Assumption | Verdict | Evidence |
|---|---|---|
| Harness can measure player-offer funnel | **APPROVED with redesign** | Bare `simulation-harness.ts` player never grows (4 fixed weak warriors, auto-accept only) — useless for dominance measurement as drafted. **But** `runAutosim` + `councilAutoPilot` (`autosim.ts:258` → `applyCouncilDecisions`) is a real player autopilot (training + offer decisions). Funnel harness must build on the autosim path, plus forced-elite injection via `initialState` for deterministic dominance scenarios |
| Decline reasons recoverable for telemetry | **APPROVED** | `responseNotes` persisted per warrior on offers (`offerProcessor/slate.ts:245-252`); `BID_MATCHMAKING_ID` marks bid-sourced vs promoter-sourced offers |
| `stableIsAvoided` expiry feasible | **APPROVED** | `OpponentDossier.lastSeenWeek` exists; expiry needs no new schema (or optionally a `lastLossWeek` addition) |
| Two-direction starvation model | **NEW — integrated** | Direction-A (rival proposes → player decides): constrained by bid pools/caps/vendetta targeting — no acceptance gates. Direction-B (promoter pairs or player challenges → rival responds): constrained by ALL acceptance gates incl. +300 fame, RECOVERY/SURVIVAL, nemesis, negotiation-stage dominant-player pressure. Starvation is the product of both; measurement must split channels |

---

## Part 2 — Test-first methodology (mandated)

**Strict ordering within every phase — no implementation before its tests exist:**

1. **RED** — author the phase's failing tests + diagnostics first, in a standalone commit (or commits) that touches only `src/test/` and `scripts/`. Tests must fail for the right reason (asserting target behavior against current code), never tautologically (`testQualityAudit` gates). Commit message prefix `test(...)` — lands on main independently.
2. **GREEN** — implement the minimum production change that flips the tests green.
3. **VERIFY** — harness evidence (before/after), full-suite run, seeded re-baselines where RNG streams shifted, backlog registration.

Test conventions (per `write-engine-test` + `docs/engineering/testing.md`): fast tier by default; `*.slow.test.ts` when simulating many weeks or >~2s; file under the `src/test/<domain>/` mirror of the subject; use `_fixtures/factories` builders; seeded RNG only; no `Math.random` in engine code paths.

### Existing tests that pin behaviors slated for change (must be updated deliberately, never silently re-baselined)

| Behavior change | Pinning test(s) |
|---|---|
| +300 fame decline → new gate | `src/test/engine/ai/workers/competitionWorker/boutAcceptance.test.ts:62` ("declines when the opponent outclasses by >300 fame") |
| Avoidance expiry | `src/test/engine/ai/workers/competitionWorker/stableAvoids.test.ts` |
| Player in bid pools, cap re-keying | `boutBidding.test.ts`, `boutBiddingIntegration.test.ts`, `playerBids.test.ts`, `promoterAwareness.test.ts` |
| Dominant-player pressure migration | `src/test/engine/ai/workers/competitionWorker/playerPressure.test.ts` |
| Favorites reordering (Phase 3, if approved) | `src/test/engine/ai/plan/discoveredFavorites.parity.test.ts` — explicitly documents hook position |
| Threat continuity | `src/test/engine/ai/memory/perceptionSnapshot.test.ts`, `vendettaPlayer.e2e.slow.test.ts`, `crownWorker.dominance.test.ts` |
| Mint normalization | `src/test/engine/ai/expansionService.test.ts`, `bankruptcyService.test.ts`, `recruitMaterialization.parity.test.ts` |
| Gear spending | `src/test/engine/ai/workers/rosterWorkerEquipment.test.ts`, `rosterWorker.test.ts` |
| Tournament seeding (if approved) | `src/test/engine/matchmaking/tournament/ncaaCommittee.test.ts`, `tournamentSelectionCommittee.test.ts` |
| Broad seeded fallout | `RivalStrategyPass.slow.test.ts`, `rivalOffers.sharedCtx.test.ts`, `rivalBidsWeather.test.ts`, economy/balance slow harnesses |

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

### 1.0-RED — tests before any implementation
- `conversion.ts` pool inclusion: untargeted bids can select player warriors; avoid-list vetoes still apply; caps count **by outcome** (offer actually involves a player warrior), not bid intent — new specs in `src/test/engine/ai/workers/competitionWorker/` (`boutBidding.test.ts`/`playerBids.test.ts` extended or new `playerPoolInclusion.test.ts`)
- Fame-gate redesign specs replacing `boutAcceptance.test.ts:62` — exact formula **evidence-designed from 0.1 data**, not the audit's ratio (validated as weakly motivated)
- Avoid-expiry specs in `stableAvoids.test.ts` (expiry after N weeks without fresh loss / roster turnover)
- Repeat-pairing penalty specs (8-week window, `historyLogic.ts`)
- A slow integration spec asserting improved unique-opponent supply to a dominant injected player

### 1.1-GREEN — implementation (subset confirmed by 0.1 evidence)
- Player warriors in `collectCandidates` untargeted branch + `nonVendettaByStyle`, fame-proximity weighted; caps re-keyed on outcome
- Evidence-designed fame-gap gate replacing flat +300 (direction-B only; RECOVERY/SURVIVAL gates unchanged)
- `stableIsAvoided` expiry via `lastSeenWeek`/new `lastLossWeek`
- Repeat-pairing penalty in `pickBestCandidate`; standing player-offer dedup
- Cap re-sizing per funnel data
- **Explicitly account for the pre-existing dominant-player pressure system** (`threat.ts`/`negotiation.ts`) — it is itself a starvation contributor; decide per evidence whether its strength needs re-tuning alongside the supply fixes

### 1.2-VERIFY — funnel before/after on ≥2 seeds; slow-tier integration; expect seeded re-baselines in `RivalStrategyPass.slow.test.ts` and neighboring suites

---

## Phase 2 — Mint normalization (corrected mechanism)

### 2.0a — mint-anomaly root cause (FIRST): explain the 82-mints-in-25-weeks
telemetry before trusting any power-curve output — distinguish floor-refill
churn, bankruptcy-succession churn, and detection artifacts (e.g. roster
identity instability). Fix the detector if artifactual.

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

### 5.0 — Adjudication: subsidy phasing (full 65% from week 1 vs tier-tied/phased) — deliberate-but-undocumented until 0.2 documents it
### 5.1-RED — specs for adjudicated subsidy shape + style-weighted non-TP training focus (`rosterWorkerTraining.ts`)
### 5.2-GREEN — implement; measure population effect via world-diag
### 5.3-VERIFY — `oracle:daily` comparison (treasury inflation, bankruptcy churn, upkeep drift floors per `stable-management` skill); economy slow harnesses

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
- **Sequencing dependency**: Phase 1's exact fix list depends on 0.1 evidence — if promoter gap-windows (`PERSONALITY_GAP_THRESHOLDS`/`RANK_REQUIREMENTS`) are the binding constraint rather than bid pools, the implementation target shifts to `offerMatchmaking.ts`/`promoterConfig.ts`
- **Dirty tree**: unrelated V22-D3 combat work in flight — do not touch (`injurySystem.ts`, `combat/global.ts`, combat canon tests, `snap.json`); commit or stash before starting
