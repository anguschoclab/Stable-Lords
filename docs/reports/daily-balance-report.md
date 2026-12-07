# Daily Balance Report

## Simulation Results
- **Weeks Simulated:** 1000
- **Total Bouts:** 215388 (209078 weekly / 6310 tournament)
- **Kill Outcomes:** 23669 (22927 weekly / 742 tournament)
- **Unique Deaths:** 23669
- **Weekly Kill Rate:** 10.97% (design target 8–15%)
- **Rival Stable Gold:** mean 16560 / median 14084 (final week)

## Style Win Rates
- **TOTAL PARRY:** 61.31%
- **PARRY-RIPOSTE:** 60.99%
- **PARRY-LUNGE:** 52.51%
- **AIMED BLOW:** 51.89%
- **PARRY-STRIKE:** 49.90%
- **WALL OF STEEL:** 47.11%
- **STRIKING ATTACK:** 40.72%
- **SLASHING ATTACK:** 38.82%
- **LUNGING ATTACK:** 38.64%
- **BASHING ATTACK:** 33.58%

## Suggested Variable Tweaks (For Product Owner Approval)
- **Meta Anomaly**: BASHING ATTACK win rate is too low (33.58%). Check what its warriors actually carry and roll first (scripts/style-probe.ts: weapon fit, effective skills); the world-only lever is STYLE_SKILL_FLOORS, since penalties do not reach skills already on the floor.

