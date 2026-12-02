import { simulateFight, defaultPlanForWarrior } from '@/engine/simulate';
import { loadCombatNarrative } from '@/data/narrative';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/game';

const STD = { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 };
await loadCombatNarrative();

function cell(a: FightingStyle, d: FightingStyle, n = 200) {
  let winsA = 0, endA = 0, endD = 0, hitsA = 0, hitsD = 0, attA = 0, attD = 0, parryD = 0, parryA = 0;
  let mins = 0;
  for (let i = 0; i < n; i++) {
    const wA = makeComputedWarrior(STD, a, { id: 'A' as never, name: 'A', fame: 0, age: 20 });
    const wD = makeComputedWarrior(STD, d, { id: 'D' as never, name: 'D', fame: 0, age: 20 });
    const out = simulateFight({ planA: defaultPlanForWarrior(wA), planD: defaultPlanForWarrior(wD), warriorA: wA, warriorD: wD, providedRng: 1000 + i, deathRateMult: 0 });
    const log = out.exchangeLog ?? [];
    mins = out.minutes ?? 0;
    if (out.winner === 'A') winsA++;
    for (const e of log) {
      if ((e as never as { type?: string }).type !== 'EXCHANGE') continue;
      const x = e as never as { attacker?: string; hit?: boolean; parried?: boolean; endA?: number; endD?: number };
      if (x.attacker === 'A') { attA++; if (x.hit) hitsA++; if (x.parry) parryD++; }
    }
    const last = log[log.length - 1] as never as { endA?: number; endD?: number } | undefined;
    if (last?.endA !== undefined) { endA += last.endA; endD += last.endD ?? 0; }
  }
  console.log(`${a} vs ${d}: winA ${(100*winsA/n).toFixed(1)}%  hitA/att ${(100*hitsA/Math.max(1,attA)).toFixed(0)}%  attA/fight ${(attA/n).toFixed(1)}  endA ${(endA/n).toFixed(0)} endD ${(endD/n).toFixed(0)} mins ${mins}`);
}
const A = FightingStyle.WallOfSteel, D = FightingStyle.TotalParry;
await cell(A, D);
await cell(D, A);
