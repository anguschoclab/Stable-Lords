/**
 * Gazette Factory - Main factory functions for gazette generation
 * Extracted from gazetteNarrative.ts to follow SRP
 */
import type { FightSummary } from '@/types/combat.types';
import type { CrowdMoodType } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';
import type { GazetteStory } from '@/types/state.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { resolveRng } from '@/utils/random';
import { MOOD_TONE, resolveCrowdMood } from './gazetteTemplateHelpers';
import {
  computeFightAnalysis,
  detectRivalryMatchup,
  detectGazetteTags,
  detectHotStreakers,
  detectRisingStars,
  detectUpsets,
  detectDebuts,
  buildNamesByFightId,
  type GazetteDetections,
} from './gazetteDetections';
import { generateGazetteHeadline, generateGazetteBody } from './gazetteNarrative';
import type { StyleMeta } from '@/engine/analytics/metaDrift';
import { STYLE_DISPLAY_NAMES, FightingStyle } from '@/types/shared.types';

interface GenerateWeeklyGazetteArgs {
  fights: FightSummary[];
  mood: CrowdMoodType;
  week: number;
  graveyard: Warrior[];
  allFights?: FightSummary[];
  rng?: IRNGService;
  /** Style meta-drift snapshot — surfaces rising/declining styles (item 6c). */
  meta?: StyleMeta;
}

/** First drift band the AI adaptation coefficients react to meaningfully. */
const META_COMMENT_THRESHOLD = 2;

/**
 * Crowd-talk meta commentary — names what the arena is learning. Purely
 * deterministic in the meta input (fixed enum order, no rng draws) so the
 * bout/narration streams are untouched.
 */
function metaTrendLine(meta: StyleMeta): string {
  const rising: string[] = [];
  const declining: string[] = [];
  for (const style of Object.values(FightingStyle)) {
    const drift = meta[style] ?? 0;
    const name = STYLE_DISPLAY_NAMES[style] ?? style;
    if (drift >= META_COMMENT_THRESHOLD) rising.push(name);
    else if (drift <= -META_COMMENT_THRESHOLD) declining.push(name);
  }
  if (rising.length === 0 && declining.length === 0) return '';
  const parts: string[] = [];
  if (rising.length > 0) {
    parts.push(`${rising.join(' and ')} ${rising.length > 1 ? 'are' : 'is'} on the rise`);
  }
  if (declining.length > 0) {
    parts.push(
      `${declining.join(' and ')} ${declining.length > 1 ? 'have' : 'has'} fallen out of favor`
    );
  }
  return ` The talk of the arena: ${parts.join(', while ')}.`;
}

/**
 * Generates a weekly gazette from fight data.
 */
export function generateWeeklyGazette(args: GenerateWeeklyGazetteArgs): GazetteStory {
  const { fights, mood, week, graveyard, allFights, meta } = args;
  const { rng } = args;
  const rngService = resolveRng(rng, week * 7919 + 55);
  const storyId = rngService.uuid();
  const resolvedMood = resolveCrowdMood(mood);
  const tone = MOOD_TONE[resolvedMood];

  // Run all detections — single pass over allFights via computeFightAnalysis
  const ctx = allFights ? computeFightAnalysis(fights, allFights) : null;
  const hotStreakers = ctx ? detectHotStreakers(fights, ctx) : [];
  const rivalryPair = ctx ? detectRivalryMatchup(fights, ctx) : null;
  const risingStars = ctx ? detectRisingStars(fights, ctx) : [];
  const upsets = detectUpsets(fights, ctx?.namesByFightId ?? buildNamesByFightId(fights));
  const debuts = ctx ? detectDebuts(fights, ctx) : [];

  const detections: GazetteDetections = {
    tags: [],
    hotStreakers,
    rivalryPair,
    risingStars,
    upsets,
    debuts,
  };

  // Generate tags from detections
  detections.tags = detectGazetteTags(fights, detections);

  // Generate headline and body using helper functions
  const headline = generateGazetteHeadline({
    detections: detections,
    fights: fights,
    week: week,
    _mood: resolvedMood,
    rngService: rngService,
    tone: tone,
  });
  const body = generateGazetteBody({
    detections: detections,
    fights: fights,
    mood: resolvedMood,
    week: week,
    graveyard: graveyard,
    rngService: rngService,
    tone: tone,
  });

  const bodyWithMeta = meta ? body + metaTrendLine(meta) : body;

  return {
    id: storyId as import('@/types/shared.types').NewsId,
    headline,
    body: bodyWithMeta,
    mood: resolvedMood,
    tags: detections.tags,
    week,
  };
}
