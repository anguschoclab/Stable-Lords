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
    `docs/engineering/terrablood-canon-claims.md` C15 row → resolved.
- **Phase 4**: spec-driven docs — `damageCalc.ts` docstring, V22 LEDGER C15 →
  RESOLVED, BACKLOG §C row → §E.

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
- [ ] Phase 1: constants + rework
- [ ] Phase 2: green battery + legacy spec repair
- [ ] Phase 3: distribution re-ratchet
- [ ] Phase 4: docs + backlog close
- [ ] V31: re-measure cells post-D3 + retune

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

