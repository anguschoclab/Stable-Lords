# Tiered recruit-potential scouting + retire hardcoded costs (validated)

The recruit-page "Scout Potential" action charges a hardcoded `25` in three places and reveals exact attribute ceilings, while the exported `SCOUT_COST` in `src/constants/economy/economy.ts:46` is dead. Opponent scouting (`src/engine/scouting/scouting.ts`) and rival intel (`src/engine/ai/workers/intelWorker.ts`) already share a `ScoutQuality` tier model (Basic/Detailed/Expert at 25/50/100, fuzz ±5/±3/±1). This change makes the recruit scout purchasable at those same tiers via `getScoutCost(quality)`, scales the potential reveal — number of ceilings shown AND their precision — by the purchased tier, and retires the parallel `BONUS_COST` hardcode drift found during validation.

## Validation results (all claims re-checked against the codebase)

- ✅ **Confirmed**: three hardcoded `25`s — `useRecruitActions.ts:16` (local shadow), `ScoutMarket.tsx:117` (`canTransact(treasury, 25)`), `RecruitCard.tsx:95` (`Scout [25G]` label); plus `25g` strings at `useRecruitActions.ts:47,72,79`.
- ✅ **Confirmed**: `economy.ts` `SCOUT_COST` has zero consumers (knip-flagged drift in `MEGAPLAN_V18_LEDGER.md`).
- ✅ **Confirmed**: `revealRecruitPotential` callers are UI-only — `useRecruitActions.ts:77` plus tests; no pipeline/engine callers, so no week-determinism impact.
- ✅ **Confirmed**: `RecruitCard` has exactly one consumer (`ScoutMarket`); `treasury` already flows into `ScoutMarket` (`index.tsx:163`); `handleScout` passes through `useRecruit` → `index.tsx` untransformed — signature change is mechanically safe.
- ✅ **Confirmed**: no import cycle — `recruitScouting.ts` may import `getScoutAttributeVariance`/`ScoutQuality` from `@/engine/scouting/scouting` (precedent: `intelWorker.ts` does exactly this); `scouting.ts` may import `@/constants/economy` (precedent: 15+ engine files).
- ✅ **Confirmed**: no e2e spec or doc hardcodes the recruit-scout `25G` label — no doc/e2e updates required.
- ➕ **Added (validation finding)**: `BONUS_COST = 50` is module-private at `recruitSigning.ts:18` while `ScoutMarket.tsx:118` hardcodes `w.cost + 50` and the toast at `recruitSigning.ts:65` hardcodes `50g` — same drift class; fixed in scope.
- ⚠ **Noted, out of scope**: `REFRESH_COST = 50` is _duplicated_ across `src/engine/recruitment/recruitment/types.ts:129` and `src/constants/recruitment/recruitment.ts:25` — pre-existing drift, flag only (bigger barrel-convention cleanup, not this change).
- ⚠ **Corrected**: `RecruitCard` does not currently import `canTransact`/`getScoutCost` — both need the `eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import` pattern (same as `NoReportState.tsx`, `ScoutMarket.tsx`).

## Phase 1 — Tests first (write all, run, confirm RED)

Update these three existing test files to the new API **before touching source** — every edit must fail against the old implementation:

### `src/test/engine/recruitScouting.test.ts`

- Add `quality` arg to all `revealRecruitPotential` calls.
- New cases: `Basic` → exactly 1 revealed ceiling; `Detailed` → 2; `Expert` → 3.
- Fuzz bound: `|revealed[k] − potential[k]| ≤ getScoutAttributeVariance(quality)` for all three tiers.
- Floor: when `currentAttributes` passed, `revealed[k] ≥ currentAttributes[k]` (fuzzed ceiling never below the known stat).
- Determinism: same `(id, week, quality)` → identical report; keep the existing different-week/different-id cases.
- Keep the undefined-potential early-return case (now with a quality arg).
- Report literal gains `quality` field — assert it echoes the purchased tier.

### `src/test/pages/Recruit/hooks/useRecruit.test.ts`

- Import `getScoutCost` (test files may import engine directly).
- `handleScout(w, 'Basic')` → `deductFunds` called with `getScoutCost('Basic')` (retires the `with 25g` title/assertion); add a second-tier case, e.g. `handleScout(w, 'Expert')` → `getScoutCost('Expert')`.
- `scoutedIds`/`scoutReports` assertions unchanged except the quality arg; failure path (`deductFunds → false`) unchanged.

### `src/test/components/stable/RecruitCard.test.tsx`

- `baseProps`: `canAffordScout: true` → `treasury: <ample>`; `onScout` becomes `(w, quality)`.
- `disables Scout button when canAffordScout is false` → rewrite as `treasury={0}` (all tier buttons disabled).
- New assertions: three tier buttons render, labels show `getScoutCost`-derived prices; clicking a tier calls `onScout(warrior, <quality>)`.
- `PotentialScoutReport` literals gain `quality` field.

Then run `bun x vitest run src/test/engine/recruitScouting.test.ts src/test/pages/Recruit/hooks/useRecruit.test.ts src/test/components/stable/RecruitCard.test.tsx` — must be RED before Phase 2.

## Phase 2 — Implementation

### 1. `src/engine/scouting/scouting.ts` — revive the dead constant

- `import { SCOUT_COST as BASE_SCOUT_COST } from '@/constants/economy'` (alias required — collides with the local record name).
- `const SCOUT_COST: Record<ScoutQuality, number> = { Basic: BASE_SCOUT_COST, Detailed: 50, Expert: 100 }` — `getScoutCost('Basic')` still returns 25; behavior unchanged. Note: Basic-tier price for _both_ recruit and opponent scouting now shares this constant — documented intent of `economy.ts` ("parity between Player and AI economic calculations").

### 2. `src/engine/recruitment/recruitScouting.ts` — tier-scaled reveal

- Imports: `type ScoutQuality` + `getScoutAttributeVariance` from `@/engine/scouting/scouting`; `clamp` from `@/utils/math`; `ATTRIBUTE_MAX`, `type Attributes` from shared types.
- `const REVEAL_COUNT: Record<ScoutQuality, number> = { Basic: 1, Detailed: 2, Expert: 3 }` replaces `rng.next() < 0.5 ? 2 : 3` (drops the count draw — shifts later draws vs. old saves; acceptable, UI-side report only).
- Signature: `revealRecruitPotential(recruitId, week, potential, quality, currentAttributes?)`; `PotentialScoutReport` gains `quality: ScoutQuality`.
- Per revealed attr: `jitter = Math.round((rng.next() * 2 - 1) * getScoutAttributeVariance(quality))`; `revealed[k] = clamp(potential[k] + jitter, currentAttributes?.[k] ?? 1, ATTRIBUTE_MAX)`.
- Keep seeded `(week, recruitId)` RNG + Fisher–Yates — deterministic per `(id, week, quality)`.
- Update module docstring (`SCOUT [25G] button` mention → tiered model); keep `quality` in the returned report.

### 3. `src/pages/Recruit/hooks/recruitActions/recruitSigning.ts` — bonus-cost drift fix

- `const BONUS_COST` → `export const BONUS_COST = 50`; interpolate `` `A ${BONUS_COST}g signing bonus sealed the deal…` `` in the toast at line 65.

### 4. `src/pages/Recruit/hooks/useRecruitActions.ts`

- Delete local `const SCOUT_COST = 25`; add disabled-boundary imports: `getScoutCost`/`type ScoutQuality` from `@/engine/scouting/scouting`.
- `handleScout(w: PoolWarrior, quality: ScoutQuality)`: `const cost = getScoutCost(quality)`; `chargeOrToast(deductFunds, cost, \`Scout Potential: ${w.name}\`, 'other', \`Not enough gold to scout potential (need ${cost}g).\`)`; `revealRecruitPotential(w.id, week, w.potential, quality, w.attributes)`; success toast `` `Scouted potential for ${w.name}! (-${cost}g)` ``; fix `(25g)` JSDoc on line 47.

### 5. `src/pages/Recruit/components/ScoutMarket.tsx`

- `canAffordScout={canTransact(treasury, 25)}` → `treasury={treasury}` on `RecruitCard`; `canAffordBonus={canTransact(treasury, w.cost + 50)}` → `w.cost + BONUS_COST` (import `{ BONUS_COST } from '../hooks/recruitActions/recruitSigning'`).
- `handleScout` prop type → `(w: PoolWarrior, quality: ScoutQuality) => void`.

### 6. `src/components/stable/RecruitCard.tsx` — `IntelPanel` un-scouted branch

- Replace `Scout [25G]` button with three compact tier buttons over `SCOUT_QUALITIES` (from `@/types/enumSources`): label `{quality} [{cost}G]` via `getScoutCost(q)`, `disabled={!canTransact(treasury, cost)}`, `onClick={() => onScout(warrior, q)}`. Style to match the existing `Button`/`badge` system (compact, `rounded-none`, matching `NoReportState`'s cost-display idiom).
- Props: `onScout: (w, q: ScoutQuality) => void`; `canAffordScout: boolean` → `treasury: number` (thread through `IntelPanel` ~line 66-77 and outer `RecruitCard` props ~lines 222-226/273/293-294).
- Optional: render `scoutReport.quality` as a tier tag beside "Scouted" (honest which-tier-was-bought display).

## Files to Modify

- `src/engine/scouting/scouting.ts` — Basic tier price ← economy `SCOUT_COST`
- `src/engine/recruitment/recruitScouting.ts` — `quality`/`currentAttributes` params; count+fuzz scaling; `quality` on report
- `src/pages/Recruit/hooks/recruitActions/recruitSigning.ts` — export `BONUS_COST`; interpolate toast
- `src/pages/Recruit/hooks/useRecruitActions.ts` — remove local const; tier-param `handleScout`; interpolated copy
- `src/pages/Recruit/components/ScoutMarket.tsx` — `treasury` pass-through; `BONUS_COST`; prop type
- `src/components/stable/RecruitCard.tsx` — three tier buttons; `canAffordScout` → `treasury`
- Tests (Phase 1): `src/test/engine/recruitScouting.test.ts`, `src/test/pages/Recruit/hooks/useRecruit.test.ts`, `src/test/components/stable/RecruitCard.test.tsx`

## Verification

- [ ] Phase 1 RED: `bun x vitest run` on the three test files fails before implementation
- [ ] Phase 2 GREEN: same three files pass
- [ ] `bun run test` — full fast tier (catches prop/signature regressions elsewhere)
- [ ] `bun run type-check` (includes `tsr generate` + tsc build) and `bun run lint`
- [ ] `bun run dead-code` (knip) — `SCOUT_COST` drops off the dead-export list
- [ ] Manual/e2e sanity optional: Recruit → Scout Market tab shows three priced tier buttons; purchase reveals count+precision matching tier

## Risks/Considerations

- **Name collision**: economy `SCOUT_COST` (scalar) vs `scouting.ts` `SCOUT_COST` (record) — aliased import is mandatory.
- **One scout per recruit**: `isScouted` stays boolean; no upgrade path (opponent scouting has `UpgradeButton`; recruits don't — flag as possible follow-up).
- **Reveal-count ladder is a tuning knob**: `{1,2,3}` preserves the original ≤3 reveal ceiling; raising Expert to full coverage is a design decision for later.
- **Summary copy**: fuzzed values keep "ceiling of X" phrasing — now an estimate; a `~`/qualifier is optional polish.
- **Shared Basic price**: `SCOUT_COST` now prices Basic tier for both recruit and opponent scouting — intended per the constant's parity docstring; changing it moves both surfaces together.
- **Asymmetry stays**: rivals scout via personality quality (0.4–0.9 → `toScoutQuality`) — adjudicated house rule (`docs/MEGAPLAN_BACKLOG.md` §3); untouched.
- **Pre-existing drift flagged, not fixed**: `REFRESH_COST` duplicated in `types.ts` vs `constants/recruitment/recruitment.ts`.
- **testQualityAudit filing**: all test edits land in existing correctly-filed files — no new test files needed.

## Completion status — LANDED 2026-12-01

All items implemented, verified, committed, and pushed:

- `006c222dc feat(recruitment): add tiered potential scouting` — main body (engine tiers, hook, ScoutMarket, RecruitCard tier buttons, tests)
- `ad32d11a0 feat(tiers): evaluate player stable on shared tier ladder` — parallel session commit that swept in the `UnscoutedPanel` extraction

### Deviations from the approved plan

1. **`BONUS_COST` lives in `src/constants/recruitment/recruitment.ts`**, not exported from `recruitSigning.ts` — `RecruitCard` is a shared component (`src/components/stable`) and should not import from a page's hooks dir; the constants barrel matches the `REFRESH_COST` precedent.
2. **`UnscoutedPanel` extraction** (unplanned, required): `IntelPanel` hit exactly 81 lines after the tier buttons landed, tripping the `fileBudget` ratchet (19→20). Extracted the un-scouted branch into its own component per the ratchet's V29/WarningCard precedent — back to 19 without rebaselining.
3. **Commits authored by user/parallel session** — the work was committed mid-implementation by the parallel session; no separate Devin commit exists.

### Verification results

- Targeted suite: 72/72 GREEN (`recruitScouting`, `useRecruit`, `RecruitCard`, `fileBudget`)
- Full fast suite: 11,275 passed — failures confined to the parallel session's in-progress `tierProgression` work + one combat equipment flake that passes in isolation (no causal path to this change)
- `type-check`: errors exclusively in parallel work (`tierProgression.ts`); none in touched files
- `lint`: 0 errors (1 pre-existing JSDoc warning on untouched `CustomCreateData`)
- `bun run dead-code` (knip): `SCOUT_COST` no longer listed — the dead export is live
