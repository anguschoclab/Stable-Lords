import type { CommitLevel } from '@/types/shared.types';

// ─── Parry-Riposte (PR) — per-style balance knobs ───────────────────────────
/** Parry-Riposte counter-on-parry: riposte-chance bonus after a successful parry. Balance knob. */
export const PR_COUNTER_ON_PARRY = 4;
/** Parry-Riposte punish-commitment: riposte damage bonus by the attacker's commitment level. */
export const PR_COMMIT_PUNISH: Record<CommitLevel, number> = {
  Cautious: 0,
  Standard: 1,
  Full: 2,
};
/** Parry-Riposte light chain: riposte damage per consecutive prior riposte, and its cap. */
export const PR_CHAIN_STEP = 0.5;
export const PR_CHAIN_CAP = 1.5;

/** Parry-Riposte low-KD shell: a defender at or below this kill desire passes
 *  up riposte opportunities — canon (Blackhawk, Arena 93): "more often than
 *  not made him pass up attack, via riposte, opportunities" at KD 2 vs KD 5. */
export const PR_LOW_KD_THRESHOLD = 3;
/** Skill-check penalty applied to a low-KD Parry-Riposte defender's riposte
 *  check (both whiff-riposte and post-parry riposte call sites). Balance knob. */
export const PR_LOW_KD_RIPOSTE_PENALTY = 2;

// ─── Passive ────────────────────────────────────────────────────────────────
/** Parry-Riposte passive: opening-phase ATT drag — the style gives up the first exchange. */
export const PR_PASSIVE_OPENING_ATT = -1;
/** Parry-Riposte passive: flat parry and base riposte bonuses. Kept small so
 *  developed-world riposte craft comes from skills and reads rather than a flat
 *  shell bonus; the fixture is re-ratcheted through STYLE_PENALTIES. */
export const PR_PASSIVE_PAR = 1;
export const PR_PASSIVE_RIP = 1;
/** Parry-Riposte passive: extra riposte once prior ripostes reach the streak. */
export const PR_PASSIVE_RIP_STREAK_ADD = 1;
export const PR_PASSIVE_RIP_STREAK_COUNT = 2;
/** Parry-Riposte passive narrative: fires at this many ripostes. */
export const PR_PASSIVE_NARRATIVE_RIPOSTES = 3;

/** Parry-Riposte opposition resistance: fraction of the opposed-check
 *  penalty (attacker ATT × OPPOSE_SKILL_COEFF) the ripper ignores when
 *  parrying. Canon: the ripper's craft IS reading attacks — a master
 *  attacker does not neutralize the counter. Style-blind opposition stays
 *  at full strength for shell styles (the anti-saturation lever is
 *  untouched); only the counter-puncher reads through it. Dose-calibrated
 *  against the BA/SL/WS hard-lock cells (item 7 remainder). */
export const PR_OPPOSITION_RESIST = 0.5;

// ─── Kill mechanic ──────────────────────────────────────────────────────────
/** Parry-Riposte kill mechanic: modest kill bonus and decise edge. */
export const PR_KILL_BONUS = 0.03;
export const PR_KILL_DEC = 2;
/** Parry-Riposte kill mechanic: kill-window HP multiplier. */
export const PR_KILL_WINDOW_HP_MULT = 0.4;

// ─── Anti-synergy ───────────────────────────────────────────────────────────
/** Parry-Riposte anti-synergy: finesse frame — weak bash, dulled decise. */
export const PR_ANTISYNERGY_BASH_MULT = 0.5;
export const PR_ANTISYNERGY_DECISE_MULT = 0.7;

// ─── Tempo ──────────────────────────────────────────────────────────────────
/** Parry-Riposte tempo: phase bonuses — builds through the mid-fight. */
export const PR_TEMPO_OPENING = 0;
export const PR_TEMPO_MID = 1;
export const PR_TEMPO_LATE = 0;
/** Canon burn: low endurance burn is a headline PR advantage (Arena 93 ripper
 *  articles; STYLE_IDENTITY.fatigueBurn = 'Low'). Was 1.04 — the highest burn
 *  in the game — now below 1.0 to match. */
export const PR_ENDURANCE_MULT = 0.96;
