# V24-F1/F4 — Canon challenge-ordering campaign (implementation-ready design)

Opened 2026-12-04. Status: DESIGN — implementation deferred to a fresh session
with full budget (campaign-scale: the claim model does not exist today).
Mirrors the parallel campaign's item-10 discipline: do not start pipeline
migrations late in a session.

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
