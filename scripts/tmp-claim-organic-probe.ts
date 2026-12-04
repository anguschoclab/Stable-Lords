/** Temporary probe: organic claim texture post-C3 wiring (bloodfeud path — the only organic source headless). */
import { runSimulation } from './simulation-harness';
import type { GameState } from '@/types/state.types';

const weeklyClaims: number[] = [];
let marksPeak = 0;
let signedTotal = 0;
const seenOfferIds = new Set<string>();

const result = await runSimulation({
  weeks: 40,
  seed: 12345,
  onWeek: (state: GameState) => {
    marksPeak = Math.max(marksPeak, (state.bloodfeudMarks ?? []).length);
    let thisWeek = 0;
    for (const offer of Object.values(state.boutOffers ?? {})) {
      const o = offer as { id: string; status: string };
      if (o.id.startsWith('chal_')) {
        thisWeek++;
        if (o.status === 'Signed' && !seenOfferIds.has(o.id)) {
          seenOfferIds.add(o.id);
          signedTotal++;
        }
      }
    }
    weeklyClaims.push(thisWeek);
  },
});

const kills = ((result.finalState as unknown as { killEvents?: unknown[] }).killEvents ?? []).length;
const bouts = ((result.finalState as unknown as { lifetimeStats?: { bouts?: number } }).lifetimeStats?.bouts) ?? 'n/a';

console.log(JSON.stringify({
  weeks: 40,
  signedClaimBookingsTotal: signedTotal,
  weeksWithAnyClaimOffer: weeklyClaims.filter((c) => c > 0).length,
  bloodfeudMarksPeakLive: marksPeak,
  killsAccumulated: kills,
  lifetimeBouts: bouts,
  note: 'headless: player never marks challenges (UI-only) — bloodfeuds are the sole organic claim source',
}, null, 1));
