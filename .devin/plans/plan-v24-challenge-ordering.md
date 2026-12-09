# V24-F1/F4 — Canon challenge-ordering campaign (implementation-ready design)

Opened 2026-12-04. Status: PARTIALLY LANDED — claim derivation, victor
persistence, and PromoterPass enforcement for player normal/bloodfeud claims
are live. Residual work: victor-directed targeting (TV claims), the C4
funnel/determinism verification, and any future DA-anchor decision.

## Canon (M1, terrablood-canon-claims)

Challenge resolution ordering: **DA warriors → bloodfeuds → tournament-victor
challenges → normal challenges (first, then second) → random** (MAKING YOUR
CHALLENGES GO THROUGH + Hoser #9). Currently: bloodfeud entitlement/priority
exists (bloodfeud.ts + offerMatchmaking.ts:183); CHALLENGE_BONUS×N multiplicity
exists; strict ordering + TV leg unbuilt.

## Current-state architecture (verified 2026-12-04)

- `state.playerChallenges` is a flat warrior-id array. PromoterPass:35/172
  builds `challengeSet: new Set(state.playerChallenges)` — consumed in
  offerMatchmaking.ts:286-291 purely as a probability boost (CHALLENGE_BONUS×N
  for multiplicity). **Challenges are weights, not claims.**
- Rival stables never issue challenges in this sense — their targeting flows
  through boutBidding/competitionWorker machinery instead (separate channel).
- No tournament-victor state field exists anywhere (`victor`/`reigning` grep
  negative in tournamentSelection + types). Resolution crowns `champion` on the
  tournament entry but nothing persists victor status per warrior.
- Duelmaster/DA-adjacent concepts exist only in advisor surfaces
  (boutOfferAdvisor, stableCouncil cards) — no engine-level arena-champion
  tracking. The DA leg of the canon ordering needs an anchor decision.

## Design — the claim model

### F4a: challenge claims as first-class state

New state: `state.challengeClaims: ChallengeClaim[]` — replacing the flat
playerChallenges array (migration: existing saves' arrays convert 1:1 to
normal-class claims).

```ts
interface ChallengeClaim {
  challengerId: WarriorId;
  targetId: WarriorId;
  class: 'da' | 'bloodfeud' | 'tournament-victor' | 'normal';
  /** canon ordering within normal class — first vs second weekly challenge */
  ordinal: 1 | 2;
  weekIssued: number;
}
```

- Player UI issues up to 2 challenges/warrior/week (ordinal 1 then 2) — same
  surface as today, now recorded as claims.
- Bloodfeud claims auto-mint from bloodfeudMarksFromOutcome (entitlement
  already exists — this makes it a claim rather than a matchmaking weight).
- Tournament-victor claims: see F4b.
- DA leg: OPEN QUESTION below.

### F4b: tournament-victor persistence

`warrior.tournamentVictorUntil?: { tournamentId, week, year }` — stamped at
resolution when a warrior wins a tier final. Victor status entitles challenge
claims to the tournament-victor precedence class for one season (canon
interpolated — Hoser doesn't specify duration; one season = until the next
same-tier tournament cycle, adjudicable). Emergency: if the victor retires/
dies, status lapses silently (field simply stops being read).

### F1: canon ordering resolution

Resolution point: inside PromoterPass before matchmaking scan. For each
target warrior with multiple competing claims, precedence walks:
`da → bloodfeud → tournament-victor → normal(first) → normal(second) → random
fallback`. The winning claim becomes a matched bout directly (bypasses the
score-window scan — canon: challenges transcend random matchmaking); losing
claims fall back to ordinary matchmaking eligibility for their challengers.

Determinism: resolution iterates claims in a seeded stable order
(sort by challengerId), never insertion order from UI events. rng consumed
only for random-fallback pairing.

## Open questions to resolve in RED design (not user gates unless noted)

1. **DA anchor**: does Stable Lords have an arena-champion concept that maps
   to canon DA? Advisor surfaces reference duelmaster-adjacent ideas — decide
   whether the DA leg is (a) the realm's top-ranked warrior's stable, (b)
   deferred as vacuous until such a concept exists (RECOMMENDED — canon
   ordering works without it; the class slot exists in the enum for when it
   lands), or (c) user adjudication.
2. **Victor duration**: one season vs until next same-tier tournament —
   adjudicate in RED spec design; document decision.
3. **Rival claims**: do rival stables issue normal-class claims? Their
   targeting already flows through the bidding channel — adding rival
   challenge claims would double-book them. RECOMMENDED v1: player-only
   claims + bloodfeud/TV auto-claims; rival challenge behavior stays in the
   bidding channel (asymmetry documented as deliberate, adjudicable later).
4. **Claim expiry**: claims die at week end unresolved (canon-implied) —
   no carryover.

## Implementation phases (next session, full budget)

- **C1-RED**: claim-type + state-field specs; migration spec for
  playerChallenges arrays; victor-stamping specs at tournament resolution.
- **C2-GREEN**: F4a+F4b land behind the existing probability-boost behavior
  (claims recorded, ordering NOT yet enforced — observability first).
- **C3-RED/GREEN**: canon ordering resolution in PromoterPass; funnel
  before/after (challenge-fulfillment rate is a new funnel dimension —
  extend offerFunnel with `challengeClass` on offer records).
- **C4-VERIFY**: determinism regression + multi-seed funnel comparison;
  slow-tier organic ratchet that TV challenges actually precede normal ones.

## PROGRESS log

- F4b victor stamping LANDED (2026-12-04) — champion carries tournamentVictorUntil; the initial failure was placement inside the V27 classId conditional instead of the general completion path.
- C1/C2 partial LANDED (2026-12-04): ChallengeClaim type + CHALLENGE_CLASS_PRECEDENCE + deriveClaims/deriveVictorEntitlements (observability-only, pure). 8/8 spec green. VICTOR_REIGN_WEEKS 13 (one season, adjudicable). DESIGN REFINEMENT: no state persistence — measurement runs through the slow-tier probe instead of adding schema/serialization/truncation plumbing ahead of need; persistence lands with enforcement in C3.
- TYPE-DISCIPLINE CATCH: resolveChampion's declared return type was narrower than runtime ({name,epithet} vs full warrior objects) — vitest strips types so the F4b stamp worked in tests while tsc correctly errored. Widened resolveChampion AND FinalizeRoundArgs honestly. Same trap family as the 3.3 wiring break: type-narrowing lies are invisible to tests.

## C3 enforcement LANDED in-flight (2026-12-04, verifying)

- C3a resolveChallengeClaims pure core: canon precedence walk (class → ordinal → week-rotated stable hash — zero rng consumed, no stable systematically favored), fulfiller = closest-score bookable stablemate, recent-pair exclusion, resource consumption across bookings. 9/9 spec green first pass.
- C3b PromoterPass wiring: claims resolve BEFORE promoter scans against the weather-suitable pool; winners born as SIGNED offers (CHALLENGE_MATCHMAKING virtual promoter, both responses pre-Accepted — canon literal: challenges go through, no decline gauntlet; avoid-counterplay sharpening registered as follow-up). Consumed warriors filtered out of scan pools. Lapsed claims keep their ordinary matchmaking weight (canon random fallback — challengeSet/challengeCounts texture unchanged).
- CANON STING documented: bloodfeud claims AGAINST the player bypass player decline — canon-correct (feuds are dangerous) but a real gameplay sting; registered deliberate.
- rng note: claim offer uuid draws consume rng before promoter scans — downstream seeded outputs shift; re-baseline deliberately.
- Type trap (fixed): selectArenaForMatchup lives in matchmaking/arenaFit.ts, NOT promoters/offerMatchmaking.

## C3 verification discipline catches (2026-12-04)

- fileBudget guard caught TWO of mine: (1) runPromoterPass hit 129 lines inline — extracted `assembleScanPool` (bookable→available→weather→claim-consumed, one genuine unit); (2) finalizeRound crossed 80 via the F4b stamping block — extracted `stampTournamentVictor` helper. Count restored to baseline 22. NOTE: the 86-line finalizeRound regression actually landed in F4b commit 61aaa351a but went unnoticed because budget-critical commits skipped the full fast tier — the guard is the backstop, run it even when rushed.
- testQualityAudit caught a local mkWarrior factory in promoterPassWiring.test.ts — migrated to direct makeWarrior passthrough (attrs spread).
- Extraction refactor hazard: an early-return `return consumed` survived the signature change (Set→pool) and broke the no-claims path — caught instantly by the Clear-weather control pin. The control pin (no-claims world unchanged) earns its keep.
- rng-consumption shift is deliberate: claim uuid draws happen before promoter scans; no-claims worlds consume ZERO additional rng (early return before any draw) — verified by the control pin passing byte-for-byte.

## PROBE-DRIVEN DESIGN REVISION + pre-existing defect fix (2026-12-04)

### Defect found: bloodfeudMarks never survived mergeImpacts (pre-existing, whole mechanic dead)

The post-C3 organic probe (40wk, seed 12345): 500 kills, **zero live bloodfeud marks at any week boundary**. Root cause: `mergeImpacts` iterates impact fields and silently drops any key absent from MERGE_CONFIG (`if (!config) continue`) — bloodfeudMarks was never registered there. The apply-side custom handler in impacts/warriors.ts existed but never received anything. Consequence: the entire bloodfeud mechanic — marks, emitBloodfeudBid (priority-10 killer-targeted bids), the V24 feud texture — has been inert in production since introduction. Fixed with a one-line MERGE_CONFIG registration (append; dedupe-by-key stays the apply-side contract). RED-pinned in src/test/engine/impacts/bloodfeudMarksMerge.test.ts (killEvents sibling control passes — it was registered, marks weren't).

### Design revision: entitlement-upgrade, not auto-generation

Post-fix probe with auto-generating deriveClaims: **1599 Signed claim bookings in 40 weeks (~40/wk)** — a feud-flood. Two fatal flaws measured, not theorized:

1. Marks never consume → every kill produces 4 weekly bookings; killers fight a parade of avengers and can't take normal fights.
2. Player-agency violation: when a rival kills a PLAYER warrior, the player-owed mark auto-booked a player warrior into a fight the player never chose.

REVISED semantics (matches the original v1 plan decision — rival claims stay in the bid channel): bloodfeud marks NEVER mint claims alone. Player explicit challenge on a warrior the player stable holds a live feud mark against UPGRADES to bloodfeud class (canon precedence). Rival feuds express through emitBloodfeudBid — now actually live thanks to the merge fix. Deliberate spec migration: 3 auto-generation pins rewritten to upgrade pins + inversion pin (mark alone mints nothing).

Follow-ups registered: (a) UI surfacing of feud entitlements so the player knows to challenge the killer; (b) feud-bid texture measurement (bids live post-fix, unmeasured); (c) avoid-counterplay sharpening stands.

## PRE-EXISTING GATE BREAKAGE found: tsconfig.e2e TS6307 (2026-12-04, NOT mine, documented not fixed)

While verifying the merge fix, `bun run type-check` began failing with TS6307: state.types.ts (and transitively most of src) "not listed within the file list" of tsconfig.e2e.json. Forensics: scripts/** are in the e2e composite project; simulation-harness.ts has imported deep src types since before Dec 1 (verified at 6e63c57b0~1); composite projects require every program file be include-listed. The violation is WEEKS+ old but cache-masked — TS6307 only fires on project-graph reconstruction, and the incremental tsbuildinfo almost never invalidates. My tmp probe (scripts/**) invalidated the graph and exposed it. Proven pre-existing: current scripts/ == HEAD content, error reproduces on it; app-project build (`tsc --build tsconfig.app.json` — the project covering ALL engine/test code) is fully clean. Fix attempts measured: src/types/** cascades into constants→engine; src/**/* pulls JSX app code (no jsx flag in e2e). Correct fix is project restructuring — owner decision, flagged to user. Verification workard: vitest tiers + tsconfig.app build.

## CLAIM TEXTURE measurement (26wk elite seed 12345, week-27 snapshot)

- reigningVictors: 3 — the victor class has real standing population; TV precedence is worth enforcing once victors can direct challenges
- playerChallengeMarks: 0 — autonomous sims never issue player challenges (interactive-only UX); organic player-claim texture is UNMEASURABLE through sim harnesses. C3 design must not depend on it.
- liveBloodfeudMarks: 0 at snapshot — thin at any single week (4-week expiry), but the only ORGANIC claim source in v1.
- C3 DESIGN IMPLICATION: enforcement value concentrates on bloodfeud claims vs ordinary matchmaking + rival bids. Multiple simultaneous feuds on one killer are the organic competition the canon ordering resolves. TV claims need a victor-targeting decision surface that doesn't exist yet — v1 enforcement should cover bloodfeud→normal ordering and leave TV recording-only.

## Constraints

- Test-first throughout; narrow commits (parallel combat campaign active).
- `bun run type-check` is the real lane (bare tsc is a no-op shell).
- rng consumption-order shifts are expected — re-baseline deliberately,
  never silently.
