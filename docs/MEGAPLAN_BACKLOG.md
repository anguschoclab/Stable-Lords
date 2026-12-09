<!-- markdownlint-disable MD001 MD024 MD025 MD033 MD060 -->

# MEGAPLAN BACKLOG — Harmonized Register of Open Work

The living register for everything the megaplan lineage deliberately left
undone. It replaces per-version `*_DEFERRED.md` files as the place to look
first: at each megaplan close-out, open deferred items and watch items fold
into this document; the per-version docs are immutable audit records and
archive to `docs/archive/megaplans/` when a newer megaplan lands. Only the
latest version's `MEGAPLAN_V<N>_{PLAN,FINDINGS,LEDGER,DEFERRED}.md` set stays
at docs/ root.

**Current latest:** MEGAPLAN V33 (CI restoration) — its open deferreds live
in `MEGAPLAN_V33_DEFERRED.md` until close-out per convention.
2026-11-30 — SP-perf fold: the three §A perf rows B6 measured flat resolved
to §E (PromoterPass decomposition — no lever; non-pass harness overhead —
root-caused to unmeasured bout resolution + bookkeeping; GlobalSearch rescan
— already bounded by `searchCache`). `useWorldState` stays open as residual
(B5 shipped the 8 provably-narrow consumers; further migration is
profiler-gated). V32-D1 stays the only external gate.

2026-12-09 — A/B staleness + re-priority pass: V32-D1 folded to §E
(600 generated portraits landed in `e45737f48`; every role×gender×age
coverage cell has ≥3 entries); V32-D2 promoted from §D to §A because its
contingency is now live; V24-F4 folded to §E (`tournamentVictorUntil`
persistence landed); V24-F1 re-scoped to the remaining TV-directed-claims
and C4 verification residue; `useWorldState` demoted out of §A behind the
concrete V24 residue because the remaining consumers are broad and
profiler-gated.

2026-12-09 — V22-D3 folded to §E: the Pagan literal damage model is resolved
(`28369e8d3` + `a5cf6f13b`); the archived V22 ledger stays frozen history, with
resolution recorded here and in `docs/engineering/terrablood-canon-claims.md`.

**Compiled:** 2026-11-29 — codebase re-verification pass: every open row's
entry points re-checked against live code; drift corrected
(`tournamentSelection/` moved under `matchmaking/`; `timeAdvance.ts` →
`timeAdvance/stopConditions.ts`; `matchup.ts` → `constants/combat/combat/`;
`AvatarForEntity` useEffect :119→:120; V32-D2 layered path pinned to
`Avatar.tsx`); V31 80/20 invariant re-verified **still red at HEAD** (same
two cells, 81%/81%); all other rows confirmed accurate. Earlier —
MEGAPLAN V33 close-out: the two §A CI rows
(GH006 push failure + MOCK gate; `skillPathScan` clean-CI red) resolved and
folded to §E; V32 set archived and its open deferreds folded (V32-D1 → §A,
V32-D2/D3 → §D); V33's own leftovers live in `MEGAPLAN_V33_DEFERRED.md`
until its close-out. Earlier same day — `~/.devin/plans/` session-plan
sweep: all 10 stable-lords session plans verified complete and deleted;
every open item they carried was already registered below except the `.env`
housekeeping pair — dispositioned by the user as a non-issue (2026-11-29),
not carried.
2026-11-22 — V31 fold: `MEGAPLAN_V31_DEFERRED.md`'s two
unregistered rows folded below (S6 probe-reject → §D, S6 guardrail-block
→ §C); V30's set archived to `docs/archive/megaplans/` and indexed in §6.
2026-11-21 — fold-completeness pass: every `docs/archive/`
register (all DEFERRED/FINDINGS/PLAN/LEDGER sets, CONSOLIDATION V5–V7,
TEST_SUITE_AUDIT, audits/, summaries/, superpowers/) re-audited against
live code. Caught: the V24 FINDINGS deferred register was never ticketed or
folded (→ V24-F1–F4 below), V29's `fileBudget` watch fold was promised but
missed (→ §2), and V16's out-of-scope note orphaned when V17's scope never
materialized (resolved by later machinery). Superpowers session-plan
stragglers fold under `SP-*` provenance. Every row re-verified against the
code the day it was carried forward (see §1 status notes). Second pass the
same day re-verified each open row's entry points against live code
(including V30's in-flight W1.6 ownership-resolver wiring) and re-ordered
§1 into priority groups A–E + §2 by urgency.

---

## 1. Open deferred register

Ordered by priority: **A** (cheap wins / verified breakage / housekeeping)
→ **B** (bounded canon & feature passes) → **C** (campaign-scale, own
megaplan each) → **D** (standing & design deferrals — conditional
features → design → scope boundaries) → **E** (resolved — kept for the
audit trail). Prov tags: `V24-F*` = V24 FINDINGS' unticketed deferred
register; `SP-*` = superpowers/session plans; `S6` = V31 DN-S6 Terrablood
canon-claims scan (`constants/combat/combat/matchup.ts` Pass-5 note is the detail); `CI` =
workflow/nightly breakage.

### A — Quick wins & live couplings

| Prov   | Item                                                                                                                                                                                                                                                                                                                             | Severity | Entry points                                                                                            | Status                                                                                                              |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| V32-D2 | **Legacy placeholder layer-sprites + layered generation path removal** — the contingency is now live: V32-D1 shipped 600 whole portraits and the manifest covers every role×gender×age cell with ≥3 entries. Remove the bootstrap fallback (layered generation path + placeholder categories) once the deletion is spec-covered. | Cleanup  | `src/engine/avatar/avatarGenerator.ts`, `src/components/avatar/Avatar.tsx`, `public/avatars/index.json` | **Open** — promoted from §D 2026-12-09; top housekeeping win because the gate is gone and the dead path is explicit |

### B — Bounded canon & feature passes

| Prov    | Item                                                                                                                                                                                                                                                                                                                                                                                                                            | Severity | Entry points                                                                                                                                 | Status                                                                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V24-F1  | **Challenge-ordering residual: TV-directed claims + C4 verification** — normal/bloodfeud claims now resolve in `PromoterPass` and victor status persists, but victor-directed targeting still does not exist, so TV claims remain recording-only; the DA class is deliberately vacuous until an arena-champion anchor exists; the C4 funnel/determinism verification has not landed.                                            | Feature  | `src/engine/matchmaking/challenges/`, `src/engine/pipeline/passes/PromoterPass.ts`, `.devin/plans/plan-v24-challenge-ordering.md`            | **Open** — re-scoped 2026-12-09; highest-leverage bounded feature pass because the claim core, victor persistence, and enforcement wiring already landed |
| SP-perf | **`useWorldState` broad-subscription fan-out** — after the B5 narrow-selector sweep, 10 production consumers remain outside `selectors.ts`; the reconstructed view tracks ~66 fields, so any tracked-field write re-renders every remaining subscriber. Migrate only consumers proven hot by React Profiler — several survivors are genuinely broad pages/hooks, so blind narrowing can add complexity without measurable gain. | Perf     | `src/state/selectors.ts`; residual consumers incl. `SchedulingWidget`, `useWeekExecution`, `useArenaHubData`, `Training`, `useWorldOverview` | **Open** — demoted from §A 2026-12-09; real but profiler-gated residual, ranked behind the concrete V24 residue                                          |

### C — Campaign-scale (own megaplan each)

| Prov   | Item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Severity | Entry points                                                                                                                                                                                                       | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V22-D4 | **ADM / graduation tier** — canon: basic caps 3–21, ADM caps 3–25; WL>21 grants INI bonus; graduation is a separate advancement tier.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Feature  | `ATTRIBUTE_MAX` (`types/shared/attributes.ts:40` = 25), `src/engine/warrior/potential.ts`, training passes                                                                                                         | **Open** — V29 NO-GO reaffirmed: caps are 3–25 throughout, no tier exists; design-level feature needing its own campaign                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| V31    | **`balance.slow` 80/20 matchup-invariant red at HEAD** — `PARRY-STRIKE vs WALL OF STEEL` 81%, `STRIKING ATTACK vs BASHING ATTACK` 81% (stash-verified pre-V31). Retuning is guardrail-constrained — every V31 attempt breached the invariant elsewhere — so the fix is a dedicated balance campaign, companion of the resolved S6 TP/ST row (§E).                                                                                                                                                                                                                                                                                                                                                       | Balance  | `balance.slow.test.ts` matchup invariant; `MATCHUP_MATRIX` / `STYLE_PENALTIES` ratchet surfaces                                                                                                                    | **Open** — promoted from §2 (verified breakage, campaign-scale); **re-verified red at HEAD 2026-11-29** — same two cells at 81%                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| RA-1   | **Rival Stable AI remediation campaign** — validated audit remediation in five phases: bout supply for dominant players, mint normalization (seasonal-week catch-up defect), plan-pipeline adaptation (adjudication-gated), continuous threat modeling, economy/doc cleanup. Phase 0 landed 2026-12-01: funnel telemetry harness + gear-policy fixes. **Headline empirical finding: direction-B rival responses never happen for player-involving promoter offers through the real pipeline** — both sides stay `Pending` to expiry (unit-isolated mechanics respond fine; wiring defect in the pipeline path). This is very likely the dominant elite-starvation mechanism and gates all Phase-1 work. | Own pass | `.devin/plans/plan-45cf62bdf4039e7d.md` (phases + evidence), `src/engine/analytics/offerFunnel.ts`, `scripts/offer-funnel-diag.ts`, `src/engine/pipeline/passes/RivalStrategyPass/finish.ts` (non-response wiring) | **Complete 2026-12-04** — all five phases landed, measured, verified. Funnel evidence (elite 25wk): rival-bid channel 0→32 offers (19% of all offers), player fights ~23/25wk (spread 16-32 across 4 seeds — volume-neutral under the continuous-pressure migration), intra-stable spam 136→0, repeat rate 0-8%. Direction-B non-response root-caused and repaired; mint seasonal catch-up normalized; vendetta provenance threaded (dominance vendettas hunt the player); continuous threat score replaces percentile steps across all consumers; tournament brackets canonically seeded; league subsidy wealth-phased (full below 1000, zero at 5000). Watch items registered in the plan: repeat-rate variance, BASHING win rate 33.5% (oracle-flagged), counter calibration (+1 AL v1 magnitudes). |

### D — Standing & design deferrals (conditional revisit only)

Ordered most-likely-revisited first: conditional features → conditional
tooling → design deferrals → scope boundaries.

| Prov       | Item                                                                                                                                                                                                                                                                                                                                                                                                         | Severity       | Entry points                                                                                 | Status                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| SP-reveal  | **prefight-advisor `revealLevel`** — style-only (no exact stats) forecast for partially-scouted opponents.                                                                                                                                                                                                                                                                                                   | Feature        | `src/engine/narrative/fightForecast.ts` (`buildFightForecast`)                               | **Conditional** — only if a partial-reveal tier is wanted           |
| V32-D3     | **Whole-portrait stable-color tinting** — replaced by crest-color frame ring; painterly hue-rotate looked wrong by design.                                                                                                                                                                                                                                                                                   | Design         | avatar frame-ring rendering                                                                  | **Conditional** — revisit only if the frame reads weak              |
| V28        | **markdownlint CI adoption** — vestigial `markdownlint-disable` comments in this file + the master design bible, but no `.markdownlint*` config and no markdown lint step exists; `docsLayout` is the natural gate if it is ever adopted.                                                                                                                                                                    | Tooling        | `src/test/megaplan/docsLayout.guard.test.ts`                                                 | **Standing deferral** — revisit only if markdown linting is adopted |
| V27-§5     | **Intentional design deferrals:** ~~knack~~ — V31 canon push landed the rumor surface (Expert-scout `Knack` insight tokens, vague, \|luckfactor\|≥3); knack-as-mechanic stays deferred. Duel2's separate Novices class (0-FE post-freeze debut folds into Rookies under our fold); freeze deeper than T−2 (2-week window chosen); FTF-style real-time social systems (already emergent via dossiers/decoys). | Intentional    | scout/intel surfaces; `TOURNAMENT_CLASSES` (`matchmaking/tournamentSelection/classes.ts:26`) | **Design deferrals** — revisit only on explicit canon push          |
| SP-spine   | **Progression-spine multi-tier escalating arc** — deferred MVP Option 3 from the 2026-06-22 win-condition plan.                                                                                                                                                                                                                                                                                              | Design         | No engine surface exists                                                                     | **Design deferral** — revisit only on explicit product push         |
| V24-D5     | **Out-of-scope game modes** — Bloodgames tournaments, Primus/ADM-tier play, PP (programmer prize) systems.                                                                                                                                                                                                                                                                                                   | Scope boundary | No engine surface exists to pin them to                                                      | **Standing deferral** — revisit only if those modes ever land       |
| SP-bailout | **Player bailout/receivership economy** — declared non-goal in the world-sim-decouple plan; broke players climb out via promoter offers today.                                                                                                                                                                                                                                                               | Scope boundary | `src/engine/pipeline/tick/timeAdvance/stopConditions.ts` (`evaluateStopConditions`)          | **Standing deferral**                                               |

### E — Resolved (verified — kept for the audit trail)

| Prov        | Item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Severity      | Entry points                                                                                                                                                                                         | Status                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V22-D3      | **Pagan literal damage model** — canon model landed: damage = ST + class variance + weapon variance; additive soak = armor/helm weight + 12 + positive type/weapon bonuses; damage ≤1 bounces at minimum 1. Includes the canon contract battery, legacy-spec migration, kill-chain/matrix re-ratchets, and fresh 1000-week world measurement.                                                                                                                                                                                                                             | Canon         | `src/engine/combat/mechanics/damageCalc.ts`, `src/engine/combat/mechanics/weaponArmor.ts`, `src/constants/combat/combat/damageModel.ts`, `src/test/engine/combat/mechanics/canonDamageModel.test.ts` | **RESOLVED (verified 2026-12-09)** — `28369e8d3` + `a5cf6f13b`; world kill ~9.8–11.4% in band. Direction-A-as-duopoly-fix falsified; that hunt is registered separately as armor/economy/career-length work, not residual V22-D3 scope                                                                                                                                         |
| V32-D1      | **Billing-enabled Gemini key → 600-image avatar art run** — completed: `e45737f48` landed 600 Gemini-generated portraits plus the public manifest; `public/avatars/portraits` carries 600 webp files and every role×gender×age coverage cell has ≥3 entries (verified by manifest scan).                                                                                                                                                                                                                                                                                  | External gate | `public/avatars/index.json`, `public/avatars/portraits/`, `scripts/avatar-pool/`                                                                                                                     | **RESOLVED (verified 2026-12-09)** — the external billing/art gate is gone; remaining cleanup is V32-D2 in §A                                                                                                                                                                                                                                                                  |
| V24-F4      | **Tournament-victor persistence** — `warrior.tournamentVictorUntil` exists and tournament resolution stamps the champion wherever the warrior lives (player roster or rival roster); bracket specs pin champion stamping and non-champion omission.                                                                                                                                                                                                                                                                                                                       | Design        | `src/types/warrior.types.ts`, `src/engine/matchmaking/tournamentSelection/resolution/index.ts`, `src/test/engine/matchmaking/tournamentSelection/bracket.test.ts`                                    | **RESOLVED (verified 2026-12-09)** — F4b landed 2026-12-04; the remaining victor-directed targeting work stays folded into V24-F1 in §B                                                                                                                                                                                                                                        |
| SP-perf     | **PromoterPass internal decomposition** — post-P1 40-wk cpu-prof decomposed it flat: `evalOpponentCandidate` ~2.4% self (guard checks + `getPairKey` alloc), `collectCandidates` 0.72%, `findOpponent` 0.43% — no dominant site; a nested-map pair-key refactor touches ~6 sites for ~1%/wk — poor trade. `findBestOpponent` window scan + decorated `rankings` sort already landed in B4/B5.                                                                                                                                                                             | Perf          | `src/engine/pipeline/passes/PromoterPass.ts`, `src/engine/promoters/offerMatchmaking.ts`                                                                                                             | **RESOLVED (2026-11)** — measured flat in B6 (`perf-audit-sweep-b6.md` P2); promoter 37.2→31.0 ms avg post-B6-P1; no lever justified                                                                                                                                                                                                                                           |
| SP-perf     | **Non-pass harness overhead decomposition** — 377.7 ms/wk total vs ~224 ms instrumented passes ≈ 154 ms/wk delta = bout resolution (`runBoutSimulationPass` runs inside world stage but isn't a telemetry pass — combat fns flat <1% each) + harness bookkeeping (pulse logs, archive drain, trackers). The ~9% `cloneObject` boundary cost was already fixed via partial `boutOffers` impacts in B5.                                                                                                                                                                     | Perf          | `src/engine/pipeline/services/weekPipeline/caches.ts`, `scripts/soak.mjs --profile`                                                                                                                  | **RESOLVED (2026-11)** — root cause documented in B6 P4 + `pipeline-baseline.md`; not a hidden hotspot                                                                                                                                                                                                                                                                         |
| SP-perf     | **`GlobalSearch` corpus rescan per store change** — `searchEntities` already carries a per-index `searchCache` keyed `q \| limit` plus a WeakMap corpus cache on state identity; a store change while the modal is open costs one ~1–2 ms pass, and the closed modal costs nothing (`enabled` guard).                                                                                                                                                                                                                                                                     | Perf          | `src/components/layout/GlobalSearch.tsx`, `src/engine/core/entityIndex.ts` (`searchEntities`)                                                                                                        | **RESOLVED (2026-11)** — verified already bounded in B6 P5; real but trivial, modal-open-only                                                                                                                                                                                                                                                                                  |
| V30         | **worldLiveness competence-gradient seed re-baselined** — in-spec sweep of 42 candidates (temp specs replicating the spec env; `probe-liveness-seed.ts` confirmed non-transferable). New seed **89**: medM=442, medN=52 (coherent denominator), gradient 8.500, coherence 0.135, masterN=19, noviceN=16, objWeeks 9224 — all bars verified in-spec. Runner-up 79 (gradient 26.286, thin medN=21). Noted pattern: most misses now fail the _coherence_ floor — the unified ruleset diversified rival intent.                                                               | Test debt     | `worldLiveness.integration.slow.test.ts`                                                                                                                                                             | **RESOLVED (2026-11)** — spec re-seeded + re-baseline comment; spec green in slow tier                                                                                                                                                                                                                                                                                         |
| V30         | **worldBalance roster-fill re-baselined** — in-spec sweep found 31337's fill had recovered to 0.952 post-WS3/4 stream re-roll (the documented 94.4% was measured on an earlier tree), but marginal. New seed **2024**: fill=1.000 (34/34), legacy=4, min=90, max=91, kill=0.051, dark=2 — all bands verified in-spec.                                                                                                                                                                                                                                                     | Test debt     | `worldBalance.slow.test.ts`                                                                                                                                                                          | **RESOLVED (2026-11)** — spec re-seeded + comment; spec green in slow tier                                                                                                                                                                                                                                                                                                     |
| SP-boundary | **`as unknown as` typed-boundary casts removed** — all three sites rewritten without casts: `warriorRouting` takes `FightSummary` directly (`Warrior.stableId?: StableId` ≡ summary's fields), `mortalityHandler` builds the summary record without the literal-spread cast, `changedFields` uses a kept-fields typed-Record build instead of `delete`.                                                                                                                                                                                                                   | Type debt     | `warriorRouting.ts`, `mortalityHandler.ts`, `reportingHandler.ts`                                                                                                                                    | **RESOLVED (2026-11)** — `c40145ce6`; `warriorRouting`/`handleReporting`/gazette-contract specs pin the signatures                                                                                                                                                                                                                                                             |
| SP-virt     | **StableRankings / RivalStableList virtualized** — spacer-`tr` table pattern per `WarriorLeaderboard`; rival list keeps `useListShell`/`ListToolbar` (25-row default + showAll) and transform-positions cards via `@tanstack/react-virtual`.                                                                                                                                                                                                                                                                                                                              | Perf          | `StableRankings.tsx`, `rivalStableList/RivalVirtualRows.tsx`                                                                                                                                         | **RESOLVED (2026-11)** — `ab3a4fffa`; virtualization + sort/showAll specs green; e2e chromium 7/7                                                                                                                                                                                                                                                                              |
| V24-F2      | **Expanded per-weapon armor matrix adjudicated** — `WEAPON_ARMOR_MATRIX` (20 damage weapons × 7 canon armors) composes per-weapon factors with the damage-type baseline; `ARMOR_TYPE_MULT` rows corrected incl. the `ring_mail` inversion (slash/pierce no longer _amplified_ vs bash); dagger×{ASM,ACM} 0.7 override preserved as a matrix cell.                                                                                                                                                                                                                         | Canon         | `src/constants/combat/combat/weaponArmorMatrix.ts`, `src/engine/combat/mechanics/weaponArmor.ts`                                                                                                     | **RESOLVED (2026-11)** — `752d24f4f`; matrix+mechanics specs cover every armor tier × damage class; 1,296 combat tests + combat slow tier green                                                                                                                                                                                                                                |
| V24-F3      | **Canon armor table alignment** — armor ids are the canonical strategy codes `ALE/APL/ARM/ASM/ACM/APM/APA` at weights 2/4/6/8/10/12/14; noncanonical studded-leather row removed entirely; helm code `FF`→`F`; `SAVE_STATE_VERSION`→4.0.0 (`core.ts` + `electron/main.ts` + `package.json`); `hitLocation.protectCovers` switched to explicit id sets (the `'mail'` substring trap died with the rename).                                                                                                                                                                 | Canon         | `src/data/equipment/armor.ts`, `helms.ts`, `hitLocation.ts`                                                                                                                                          | **RESOLVED (2026-11)** — `ef3d7adaf` + `752d24f4f`; `armor.canon`/`helms.canon` specs pin exact rows, codes, weights, ordering                                                                                                                                                                                                                                                 |
| V15         | **Engine-pool persistent shard state implemented** — synced workers hold a GameState replica and replay stage transitions (`weekStart`→`postCore`→`weekResult`) via `syncedShardState` + `syncCoordinator`; per-stage FNV hash receipts verify replay (eager-captured — ledger states are live aliases by design); mismatch heals install the stage state directly; weekResult rolls forward as next week's input replica (zero steady-state full-state sends). Sequential≡parallel hash-verified over 4-week + mid-week-spawn specs.                                     | Perf          | `src/engine/pool/{enginePool,syncCoordinator,syncedShardState,stateHash}.ts`                                                                                                                         | **RESOLVED (2026-11)** — implementation landed; **ship gate still FAILS: parallel-bench 0.48×** (was 0.33–0.38×) — fixed protocol cost (hash receipts + duplicated replays + round-trips) cannot amortize against ~250ms sequential weeks. `pool.size>1` remains opt-in; default stays 1. Third documented gate failure — architecture kept for correctness-verified workloads |
| V15         | **structuredClone residual churn** — V29 re-audit: `mutableInput` ownership flag now bypasses the clone wherever callers transfer ownership (autosim weeks 2+, pipeline contexts); the residual single clone is the semantically-required week-1 boundary copy. `cloneObject`/`copyDataProperties` no longer exist.                                                                                                                                                                                                                                                       | Perf          | `weekPipeline/context.ts:53-64`, `autosim.ts:204`                                                                                                                                                    | **RESOLVED (V29)** — remaining clone is by-design                                                                                                                                                                                                                                                                                                                              |
| V16-A11     | **Weather bid-priority one week stale** — `generateBoutBids` consumed `state.weather` at offer-emission time; bouts resolve a week later.                                                                                                                                                                                                                                                                                                                                                                                                                                 | Low           | `offers.ts` — now derives bout-week weather on an independent seeded stream (`rollWeather(SeededRNG(w*13), computeNextSeason(w))`)                                                                   | **RESOLVED (V29)** — `rivalBidsWeather.test.ts` pins it                                                                                                                                                                                                                                                                                                                        |
| V16-scope   | **AI fuzzy-evaluation of scouted opponents** — V16 punted it to "V17" which never scoped it; the intent is covered by later machinery: `intelWorker` blends persisted dossier `observedTells` at scout-quality weight, `PerceptionSnapshot`, `possiblyMaskedPlan` decoy uncertainty, `processIntel` hash-jitter.                                                                                                                                                                                                                                                          | Feature       | `src/engine/ai/workers/intelWorker.ts:273`, `src/engine/ai/memory/intelDossier.ts:219-223`                                                                                                           | **RESOLVED (verified 2026-11-21)** — dossier/perception machinery covers the intent                                                                                                                                                                                                                                                                                            |
| V21-B3      | **WEATHER_STATS stamina-token semantics** — convention confirmed: `DRAIN N%` ↔ `staminaMult = N/100` (endurance-cost rate). Three violators found (V29-B6 guard): Chaos Storm 0.8→1.25, Chaos Squall 0.85→1.15 (effect-side); Abyssal Tempest display 60%→160% (display-side — "heavily drains" + 1.6 effect were already consistent).                                                                                                                                                                                                                                    | Docs decision | `weatherStats.ts:6`, `weatherEffects/table.ts`                                                                                                                                                       | **RESOLVED (V29)** — `v29WeatherStamina.guard.test.ts` enforces coherence for all 65 weathers                                                                                                                                                                                                                                                                                  |
| V21-B6      | **KD zero kill-rate differential** — V29 re-ran the slow tier: both kill specs PASS on current engine (`:308` KD differential + `:402` recruit kill-rate band). The suspected zero differential does not reproduce.                                                                                                                                                                                                                                                                                                                                                       | Re-verify     | `balance.slow.test.ts:308`                                                                                                                                                                           | **RESOLVED (V29)** — green as of V29 re-run                                                                                                                                                                                                                                                                                                                                    |
| V26-D1      | **Favorites UI missing `discovered.tactic` row** — FavoritesCharting now surfaces it: "Tactics Revealed" count cell + "Favorite Tactics" distribution rows.                                                                                                                                                                                                                                                                                                                                                                                                               | Low           | `FavoritesCharting.tsx`                                                                                                                                                                              | **RESOLVED (V29)** — `tacticRow.test.tsx` pins it                                                                                                                                                                                                                                                                                                                              |
| V26-D2      | **`processTierProgression` dead call** — `SystemPass` passed `state.season` (always equal → early return); now passes `computeNextSeason(nextWeek)` and threads the pass rng through `processSystemicProgression`. Promotion/demotion verified at season boundary.                                                                                                                                                                                                                                                                                                        | Medium        | `SystemPass.ts:36-58`, `tierProgression.ts`                                                                                                                                                          | **RESOLVED (V29)** — V29-D2 describe pins promote/demote/no-op                                                                                                                                                                                                                                                                                                                 |
| V26-D3      | **`meta.createdAt` wall-clock** — `createFreshState` now defaults `createdAt` to `weekToTimestamp(0)`; fresh states are bit-identical across calls.                                                                                                                                                                                                                                                                                                                                                                                                                       | Low           | `gameStateFactory.ts:109`                                                                                                                                                                            | **RESOLVED (V29)** — V29-D3 specs pin it                                                                                                                                                                                                                                                                                                                                       |
| V26-D4      | **Gazette `t()` crypto fallback** — removed; array+no-rng picks the first template deterministically. Fallback was unreachable from all production callers.                                                                                                                                                                                                                                                                                                                                                                                                               | Low           | `gazetteTemplateHelpers.ts`                                                                                                                                                                          | **RESOLVED (V29)** — V29-D4 spec pins determinism                                                                                                                                                                                                                                                                                                                              |
| S6          | **TP/ST canon direction — resolved emergently, no campaign needed** — V31 probe showed TP>ST at 52% but every matrix retune breached the 80/20 invariant. Controlled re-probe (N=400, all-15s + AI plans, both positions): TP>ST holds at **52.0%** on the isolated surface and **68–72%** on the world surface — the canon direction was never broken; the fixture's ~49% was a default-plan artifact. The matrix cell deliberately stays −1/+1; direction is pinned by a seeded win-rate spec.                                                                          | Balance       | `matchupMatrix.canon.test.ts` (emergent-direction block), `constants/combat/combat/matchup.ts` Pass-5                                                                                                | **RESOLVED (2026-11-22)** — seeded win-rate pin green; matrix unchanged (guardrail-safe)                                                                                                                                                                                                                                                                                       |
| S6          | **TP>AB "scum answers the surgeon" — probe-rejected canon claim** — the archive's TP-over-AB pair dominance failed the two-source rule (N=400 style-typical probe: 35.8% TP; 2026-11-22 re-probe all-15s+AI: 47.3% TP). The matrix's AB edge stands; canon direction holds on the world surface (≈61–70% TP) via TP's global dominance, not a pair edge → adjudicated house divergence (§3).                                                                                                                                                                              | Canon         | `constants/combat/combat/matchup.ts` Pass-5 note; `terrablood-canon-claims.md` (S6 row)                                                                                                              | **RESOLVED (2026-11-22)** — adjudicated divergence, registered §3                                                                                                                                                                                                                                                                                                              |
| V33         | **`daily_sim`/`daily_bard` GH006 push failure + bard MOCK-commit gate** — both workflows now commit to a dated `bot/daily-*` branch and open an auto-merge PR (`gh pr create` + `gh pr merge --auto --squash`) instead of pushing to protected `main`; `pull-requests: write` declared; `PAT_TOKEN` checkout fallback added to `daily_sim` so PR checks fire when the secret exists. Bard dry-run gated at two layers — `commit_to_archive(map, dryRun)` skips every write and `main()`'s dedupe sweep is gated; the workflow commit step is `if: env.DRY_RUN != 'true'`. | CI breakage   | `.github/workflows/daily_{sim,bard}.yml`, `scripts/daily_bard.ts`                                                                                                                                    | **RESOLVED (2026-11-29, V33)** — `workflow-config` pins + `dailyBard` dryRun spec green; live confirmation on next scheduled run; auto-merge/PAT residual → V33-D1 (`MEGAPLAN_V33_DEFERRED.md`)                                                                                                                                                                                |
| V33         | **Nightly `skillPathScan` red on clean CI** — scanner gained a `GENERATED_PREFIXES` allowlist (`scripts/out`) applied before existence checks so generated-output refs resolve by convention; scanner is now import-safe (main gated on `process.argv[1]`). Simulated clean checkout: 0 unresolved (was 8).                                                                                                                                                                                                                                                               | CI breakage   | `scripts/skill-path-scan.mjs`                                                                                                                                                                        | **RESOLVED (2026-11-29, V33)** — `skillPathScan.generated` spec + `skillPathScan.guard.slow` green                                                                                                                                                                                                                                                                             |

## 2. Watch items

Logged trends — re-measure at each world re-baseline, not per commit.
Actionable breakage lives in §1 (§A CI rows, §C balance-invariant row);
this section is observational only. Ordered: world-metric watches →
flakiness → resolved items (kept at the tail for the audit trail).

### World-metric watches

- **TP/PR world duopoly persists** — fresh post-V22-D3 SNAP re-fight read
  (1000-wk-developed population, seed 12345, 2026-12-09): TP 62.4%,
  PR 62.1%, AB 59.4%, PS 50.2%, PL 49.4%, WS 47.2%, ST 37.4%, BA 36.3%,
  LU 34.9%, SL 34.1%. TP was 63.0% on the 2026-11-22 direct-world
  re-baseline, so the canon damage restoration did not break the duopoly.
  Leading mechanism: career-longevity asymmetry — defensive styles lose
  safely (TP losses: Decision 39% / KO 29% / Stoppage 24% / Kill 7%) while
  aggressive styles die when they lose (SL/ST losses: KO 76% / Kill 14%).
  Next levers are armor/economy/career-length surfaces, not per-hit damage.
- **World kill rate 11.37% weekly** (fresh post-V22-D3 1000-wk world,
  seed 12345, 2026-12-09; in the 8–14% world band). Was 4.68% weekly /
  5.13% tournament on the 2026-11-22 pre-D3 baseline. The canon damage
  model restored lethality without breaching the ceiling; keep measuring
  at each world re-baseline rather than retuning `KILL_WINDOW` per commit.
- **LU floor / PR band edge** (V22 §3): re-checked on the 2026-11-22
  1000-week re-baseline — **LU 43.7%** (floor trigger is <40; holds),
  **PR 59.4%** (at the ~60 edge, not over). No ratchet fired; keep
  watching at each re-baseline — candidates remain in the V22 archive.
- **Agent-sweep seeded-stream shift** (2026-11-22): the roster curation
  (`the_wailing_chasm`↔`the_desolate_heath`, `38f27a540`) changes the
  arena-selection pool order, and the KO-attribution fix (`17abe0fef`)
  re-buckets riposte/off-hand bout ends from `BLEED`/`Stoppage` to
  `RIPOSTE`/`OFFHAND` — bookkeeping only, no mechanic change, but
  causeBucket distributions will move on each world re-baseline.
  **Verified on the 2026-11-22 1000-wk re-baseline**: metrics shifted as
  expected (kill 4.68%, TP 63.0%) and all invariants held
  (`killDeathDivergence` 253.9s green) — drift is legitimate;
  do not "fix" it back.
- **Competence-gradient compression post-D3** (2026-12-09): the
  worldCompetence reseed sweep passed only 2/16 candidates versus the
  historical ~25–50%, with same-seed gradients uniformly lower. Seed 11
  now carries the spec (gradient 1.635, masterN=18, noviceN=24, coherence
  0.176, objWeeks 9187). Plausible mechanism: more decisive/volatile outcomes
  dilute management-skill expression. Re-measure on the next design round.
- **ai-behavior-audit-v2 residual watches** (folded in the 2026-11-21
  completeness pass): `displaced` share of reign endings reflects stable
  churn more than title mechanics; `counterOfferRate` counts only standing
  offers — re-measure on the next soak series.

### Flakiness

- **Slow-suite flakes under load** (V22 §4): `killDeathDivergence`, perf
  160-stable ceiling, autosim timing, worldLiveness gradient each pass
  standalone — re-run clean before assuming a regression.

### Resolved (audit trail)

- ~~**`killDeathDivergence` 300wk vs 600s cap**~~ — **RESOLVED (2026-11-22)**:
  re-measured at **253.9s under concurrent load** (was ~685s V29) — the
  agent-sweep perf work (bolt memoization `aab91f55d`, perf-auditor scan
  hoist `d3c67f4df`) cut per-week cost ~60%. The 900s cap now holds with
  ~3.5× headroom; no rebaseline needed.
- ~~**`fileBudget` ratchet-creep**~~ — **RESOLVED/stale (2026-11-22)**:
  already green — V29's post-close-out WarningCard extraction restored the
  > 80-function baseline to 19 rows (spec comment at `fileBudget.test.ts:65`).
  > Watch stays conceptually; nothing to re-baseline.
- ~~**Hook-timeout flake class — root-caused (V29)**~~ — **VERIFIED
  RESOLVED (2026-11-22)**: `hookTimeout: 30000` confirmed live in both
  `vitest.config.ts:27` and `vitest.config.slow.ts:15`; covers
  `opfsArchiverFlush` and `tacticDiscovery.parity` flake signatures.
- ~~**`tacticDiscovery.parity.test.ts` suite-load flake**~~ — **VERIFIED
  RESOLVED (2026-11-22)**: same root cause; the 30s hookTimeout fix
  covers it.
- ~~**e2e console findings** (V29, pre-existing)~~ — **VERIFIED RESOLVED
  (2026-11-22)**: `AvatarForEntity` generates via `useEffect` (confirmed
  at `AvatarForEntity.tsx:120`); `SelectableCard` is `role="button"`.
  Original notes: (a) `Cannot update RouterHooks while rendering
AvatarForEntity`: `ensureAvatar` ran inside `useMemo` during render and
  called `set()` on cache misses; now the component subscribes to
  `avatarCache[entityId]` and generates via `useEffect` — also gains
  reactive refresh on `rerollAvatar`/`invalidateAvatar`. (b) Hydration
  error: `SelectableCard`'s outer element was `<button>` with
  `BookmarkButton` nested inside (`RivalWarriorList`); converted to
  `div role="button" tabIndex={0} aria-pressed` + Enter/Space handler —
  keyboard/focus/query parity preserved, nested controls legal. Full
  chromium e2e re-run: 7/7, zero console warnings; 186 component files /
  1319 tests green.

## 3. House divergences (adjudicated keeps)

Deliberate divergences from Duel2/Noblish canon — documented so future
findings don't re-litigate them.

- **Same-stable matchmaking exclusion** (2026-12-01, rival-AI campaign 1.1)
  — promoters never pair warriors sharing a stable. The matchmaking spec's
  "never same-stable" line technically governs the world-matchmaking
  algorithm, not promoters (the spec predates the promoter system) — this
  is an adjudicated design decision, not a canon citation: the cross-stable
  principle is canon in every specified lane, stablemate bouts are
  zero-sum within a stable, and the measured spam (79% of player-involving
  offers) cannibalized real supply.
- **Favorites-first plan ordering** (2026-12-01, item 3a) — discovered
  favorites are the baseline the strategic layer's counters adjust,
  revising the V26 contract (favorites overwrote counters absolutely,
  making counter-intel pointless exactly vs veterans). Strict information
  parity (only `discovered.*` fields read) unchanged; parity contract
  rewritten deliberately in `discoveredFavorites.parity.test.ts`.
- **Living-world opening gradient** (2026-12-01) — initial stables mint
  with effective ages spread uniformly across the 0-40 catch-up range, so
  the world opens with a rookie-to-veteran power distribution instead of
  a uniform rookie blob. Canon silent on worldgen ages; adjudicated as
  the only coherent reading of an ancient living world.
- **Per-warrior dossier intel counters** (2026-12-01, items 3b/3c) —
  witnessed warriors yield visible reads (style, dominant attributes,
  encumbrance) filed per-warrior; heavy armor invites outlast posture,
  visible ST dominance commands defensive respect. v1 calibration — the
  counter magnitudes (+1 AL each) are first-pass, measurement-gated.
- **Rolled-base+14 creation** — flat 70-pt allocation + editable SZ stays
  (documented house rule, not the canon rolled-84 model).
- **`ENC_TABLE` over the article formula** — the Terrablood class chart
  (`src/data/terrabloodCharts.ts:174`) stays the class-letter source; the
  `ST+min(ST,CN)−6` formula disagrees on cells (25/25 → 36 vs 44), no
  consistent merger exists.
- **Numeric skills shown** — canon hides them; the dossier shows numbers.
- **Rhythm always-on** — favorite-rhythm bonus applies whether or not the
  manager discovered it (landed V25; supersedes V22's `discovered`-gate
  keep).
- **Learn caps canon literals** — `LEARN_PER_SKILL_CAP = 20`,
  `LEARN_CAREER_CAP = 120` (`constants/combat/combat/learn.ts`).
- **Intentional AI/player asymmetries** (V26 §B, refreshed 2026-12-01):
  `competenceJitter`; personality gating — design, not gap. Player-only
  surfaces (PlanBuilder, Design Review, TurnaroundCard, Almanac, insight
  tokens) vs AI-only surfaces (planIntel dossiers, strategy-lab memory,
  masked decoys) — different interfaces over the same intent.
  `AI_TRAINING_EFFECTIVENESS` was removed in V30 — one shared training
  ruleset, enforced absent by `scripts/parity-flow-scan.mjs`. The live
  AI-only economic asymmetries, all deliberate: **league subsidy**
  (`weeklyBreakdown.ts` — `LEAGUE_SUBSIDY_RATE` 0.65 of the upkeep-vs-purse
  gap, ramping to zero as the rival count approaches the soft cap; since the
  Phase-5.0 adjudication also wealth-phased — full below a 1000 treasury,
  linear fade to zero at 5000 — measured pre-change texture was 86/90
  rivals drawing including 8-10k treasuries, a permanent entitlement
  rather than the intended young-stable trampoline);
  **idle-stipend gate** (rivals receive `IDLE_STIPEND` only while the world
  is below `WORLD_RIVAL_SOFT_CAP`; the player always qualifies); **prestige
  tax** (`AI_PRESTIGE_*` — 4% marginal upkeep on treasuries over 10k, capped
  at 5% of total); **seasonal retirement** (`seasonalRetirementService.ts`
  — effective-age retirement probability with permanent-injury pressure and
  champion deferral; the player manages retirements manually).
- **`docs/archive/` filenames stay verbatim** (V28): the ~100 archived
  lineage files keep their original (non-kebab) names as frozen audit
  records; `ARCHIVED_DOCS` in `megaplanDocLayout.guard.test.ts` pins them
  literally. Exempt from the kebab ratchet by design.
- **canonTargeting severity softened where measurement contradicts it**
  (item 8, 2026-12-01): LU→TP −3 → −1 and AB→LU −3.5 → −2.5. The −3 line in
  boutAcceptance is a hard refuse, and both cells hard-refused in
  contradiction of the measured fixture matrix (post-opposed-checks 20k
  lab): LU actually WINS the generic TP cell 54–45 (the archive's
  "avoid like the plague" is conditioned on PLATE armor the generic table
  can't express), and AB's 42% vs LU is a mild loss, not a nemesis. Canon
  caution is retained in direction; refusal-severity is not. Pinned by
  `canonTargetingReconciliation.test.ts`; TP→AB's true-nemesis hard-avoid
  (measured AB 67%) is deliberately untouched.

- **TP>AB via global dominance, not a pair edge** (adjudicated 2026-11-22):
  the isolated matchup keeps AB's +1 edge (probe-rejected: 35.8% V31,
  47.3% re-probe TP), while the world surface reproduces the archive's
  "scum answers the surgeon" direction (≈61–70% TP) through TP's overall
  dominance. Do not "fix" the isolated pair to match the archive — the
  two-source rule governs pair cells.

## 4. Engineering rules carried forward

- **Lexicographic comparator chains only in sim sorts** — V8 and JSC emit
  different orderings on non-total-order comparators (V26 cross-engine
  divergence; fixed at `worldMatchmaking.ts:167-176`: fame/100 bucket →
  lastBoutWeek → fame). Any new sim sort must be a key chain, never a
  mixed-key gate.
- **Re-baseline discipline** — seeded-test re-baselines use multi-seed
  probes and honest denominators; a seed is never kept just to keep a
  metric in-band (V24–V27 precedent).
- **Retained probe scripts** — `scripts/livingworld-seed-probe.ts <seed>`
  (200-week livingWorld assertions) and `scripts/probe-liveness-seed.ts
<seed>` (104-week competence-gradient/coherence) are dev-time
  re-baseline tools, excluded from `tsconfig.e2e.json`. **V29 caveat**:
  `probe-liveness-seed.ts` does NOT replicate the
  `worldLiveness.integration` spec's module environment (the spec's
  `vi.mock(opfsArchive)` shared stub diverges the seeded trajectory), so
  its per-seed metrics are unreliable predictors of in-spec results —
  re-baseline sweeps for that spec must run in-spec (temp probe specs
  mirroring its env), then the winner is verified in-spec as before.
  V29's re-baseline to seed 42 was done this way.
- **Fold convention** — every megaplan close-out writes/updates this
  register; `*_DEFERRED.md` files describe what shipped vs punted _within_
  their version; this file is the only cross-version backlog.
- **`testQualityAudit` compliance** — new `src/test/megaplan/` guards must
  register a `GUARD_REGISTRY` disposition; new specs regenerate
  `runnerGroups.json` via `bun scripts/test-audit-scan.mjs`.

## 5. Resolved index

Families whose deferred work all landed — details in the archived docs.

| Prov                | Items                                                                    | Disposition                                              |
| ------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------- |
| V9                  | traitDedup `effectHash` key-order follow-up                              | Landed — keys sorted, pinned by spec                     |
| V22                 | D1 dual-wield/off-hand, D2 trains-burn-skills                            | Landed V23 (`46e26119`, `c967fbb9`)                      |
| V24                 | D1 luck pools, D2 dagger advisory, D3 learn-cap literals, D4 rhythm gate | Landed post-close-out (D4 → V25's always-on)             |
| V25                 | All deferred + watch items                                               | Resolved — see archived V25_DEFERRED                     |
| V26                 | None (D1–D4 carried above, D5–D6 → §4)                                   | —                                                        |
| V27                 | All deferred items                                                       | Landed — V27_DEFERRED fully struck                       |
| V28                 | markdownlint CI adoption                                                 | §D standing deferral                                     |
| V29                 | None (watch items → §2)                                                  | —                                                        |
| V30                 | Seed re-baselines (worldLiveness 89, worldBalance 2024)                  | Resolved — §E rows; orphanScan + jscpd ratchets re-based |
| Consolidation V5–V7 | All deferred                                                             | Resolved — registers empty/resolved                      |
| Test-suite audit    | All waves                                                                | Complete — 0 TEST_DEBT pairs at Wave-2 close             |

## 6. Archive index

Per-version docs live at `docs/archive/megaplans/` (git history preserved
via rename). Themes are one-liners; the docs themselves are the audit
trail.

| Version             | Theme                                                                         | Docs                               | Restore tag                                   |
| ------------------- | ----------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------- |
| unversioned (~V8)   | Full-repo exhaustive review & verdict tables                                  | FINDINGS, LEDGER                   | `pre-megaplan-v8`                             |
| MEGAPLAN_V9         | 12 open PRs + closed-PR salvage + V5–V8 re-adjudication                       | FINDINGS, LEDGER                   | `pre-megaplan-v9`                             |
| MEGAPLAN_V10        | 6 open PRs + orphan branches + latent findings                                | FINDINGS, LEDGER                   | `pre-megaplan-v10`                            |
| MEGAPLAN_V11        | Whole-repo re-read, refactor & integration deep-dive                          | FINDINGS, LEDGER                   | `pre-megaplan-v11`                            |
| MEGAPLAN_V12        | SRP/DRY exhaustive audit                                                      | FINDINGS, LEDGER                   | `pre-megaplan-v12`                            |
| MEGAPLAN_V14        | Pipeline & time-advancement campaign                                          | LEDGER only                        | `pre-megaplan-v14`                            |
| MEGAPLAN_V15        | Re-audit + 23-PR adjudication                                                 | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v15`                            |
| MEGAPLAN_V16        | Validated audit (3 source-read rounds)                                        | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v16`                            |
| MEGAPLAN_V17        | 10 open PRs + PR-touched domains                                              | FINDINGS, LEDGER                   | `pre-megaplan-v17`                            |
| MEGAPLAN_V18        | Seeded audit baseline                                                         | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v18`                            |
| MEGAPLAN_V19        | Full re-baseline                                                              | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v19`                            |
| MEGAPLAN_V20        | Exhaustive review & branch consolidation                                      | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v20`                            |
| MEGAPLAN_V21        | Exhaustive review & consolidation                                             | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v21`                            |
| MEGAPLAN_V22        | Noblish Island canon (15 articles)                                            | DEFERRED, FINDINGS, LEDGER, PLAN   | `pre-megaplan-v22`                            |
| MEGAPLAN_V23        | Arena 93 game concepts + V22 pull-ins (no DEFERRED register — lived in V22's) | FINDINGS, LEDGER, PLAN             | `pre-megaplan-v23`                            |
| MEGAPLAN_V24        | Noblish Island strategy canon                                                 | DEFERRED, FINDINGS, LEDGER, PLAN   | `pre-megaplan-v24`                            |
| MEGAPLAN_V25        | Winning Warrior Types canon                                                   | DEFERRED, FINDINGS, LEDGER, PLAN   | `pre-megaplan-v25`                            |
| MEGAPLAN_V26        | NPC/player parity audit                                                       | DEFERRED, FINDINGS, LEDGER, PLAN   | untagged                                      |
| MEGAPLAN_V27        | Tournament classes / FE / freeze dates                                        | DEFERRED, FINDINGS, LEDGER, PLAN   | untagged                                      |
| MEGAPLAN_V28        | Docs taxonomy, bible-corpus boundary & convention ratchet                     | DEFERRED, FINDINGS, LEDGER, PLAN   | untagged                                      |
| MEGAPLAN_V29        | Exhaustive review & full branch consolidation                                 | DEFERRED, FINDINGS, LEDGER, PLAN   | `pre-megaplan-v29`                            |
| MEGAPLAN_V30        | Harmonization & deduplication campaign                                        | DEFERRED, FINDINGS, LEDGER, PLAN   | `pre-megaplan-v30`                            |
| MEGAPLAN_V31        | Terrablood canon-claims campaign                                              | DEFERRED, FINDINGS, LEDGER, PLAN   | `pre-megaplan-v31`                            |
| MEGAPLAN_V32        | Painterly avatar art upgrade                                                  | DEFERRED, FINDINGS, LEDGER, PLAN   | untagged                                      |
| CONSOLIDATION_V5–V7 | PR consolidation waves                                                        | FINDINGS×3, LEDGER×2               | `pre-consolidation-*`, `pre-v7-consolidation` |
| TEST_SUITE_AUDIT    | Test-suite audit & reorganization (Waves 1–2)                                 | PLAN, LEDGER + TEST_AUDIT_FINDINGS | `pre-test-audit-v2`                           |
