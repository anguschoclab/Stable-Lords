/**
 * Comprehensive Zod schema for GameState validation
 * Provides strict validation for all state deserialization operations
 * to prevent insecure deserialization attacks and state corruption.
 *
 * SRP split:
 * - schemaEnums.ts: All z.enum() schemas
 * - warriorSchemas.ts / fightSchemas.ts / economySchemas.ts:
 *   domain z.object() schemas for sub-entities
 * - gameStateSchema.ts: Main GameStateSchema, SaveSlotMetaSchema, and exported types
 */
import { z } from 'zod';
import {
  SeasonSchema,
  WeatherTypeSchema,
  CrowdMoodTypeSchema,
  WorldDifficultySchema,
} from './schemaEnums';
import { AvatarDataSchema } from './avatarSchemas';
import { EntityNameSchema } from './entityNameSchema';
import {
  WarriorSchema,
  RestStateSchema,
  RivalrySchema,
  MatchRecordSchema,
  InsightTokenSchema,
  PoolWarriorSchema,
  AnnualAwardSchema,
} from './warriorSchemas';
import {
  NewsletterItemSchema,
  FightSummarySchema,
  GazetteStorySchema,
  HallEntrySchema,
  TournamentEntrySchema,
  BoutOfferSchema,
  RankingEntrySchema,
  ArenaTitleSchema,
  GrandChampionEntrySchema,
  StewardReportSchema,
  BoutResultSchema,
  PendingResolutionDataSchema,
  WarriorRefSchema,
} from './fightSchemas';
import {
  LedgerEntrySchema,
  TrainerSchema,
  TrainingAssignmentSchema,
  SeasonalGrowthSchema,
  RivalStableDataSchema,
  ScoutReportDataSchema,
  OwnerGrudgeSchema,
  OwnerSchema,
  PromoterSchema,
  DeferredBoutLogSchema,
  BookmarkSchema,
  ProgressionStateSchema,
} from './economySchemas';

// ─── Main GameState Schema ─────────────────────────────────────────────────────

/**
 * Complete GameState schema with strict validation
 * Uses .strict() to reject unknown fields
 * Uses .passthrough() for Map fields that are stripped before serialization
 */
export const GameStateSchema = z
  .object({
    meta: z
      .object({
        gameName: z.string(),
        version: z.string(),
        createdAt: z.string(),
      })
      .strict(),
    pendingResolutionData: PendingResolutionDataSchema.optional(),
    lastWeekBoutDisplay: z
      .object({
        results: z.array(BoutResultSchema),
        deaths: z.array(WarriorRefSchema),
        injuries: z.array(WarriorRefSchema),
      })
      .optional(),
    ftueComplete: z.boolean(),
    ftueStep: z.number().optional(),
    coachDismissed: z.array(z.string()),
    houseRules: z
      .object({
        deathRateMult: z.number().min(0).max(1),
        severeInjuryInsteadOfDeath: z.boolean(),
      })
      .optional(),
    worldOptions: z.object({ difficulty: WorldDifficultySchema.optional() }).optional(),
    contentPacks: z
      .array(
        z.object({
          id: z.string().min(1),
          name: EntityNameSchema,
          arenaLore: z
            .array(
              z.object({
                id: z.string().min(1),
                arenaId: z.string().min(1),
                type: z.enum([
                  'historical_battle',
                  'famous_death',
                  'architectural_quirk',
                  'hazard',
                ]),
                title: z.string().min(1),
                narrative: z.string().min(1),
              })
            )
            .optional(),
          recruitQuotes: z.record(z.string(), z.string()).optional(),
        })
      )
      .optional(),
    lifetimeStats: z
      .object({
        bouts: z.number().int().nonnegative(),
        kills: z.number().int().nonnegative(),
        retirements: z.number().int().nonnegative(),
      })
      .optional(),
    player: OwnerSchema,
    fame: z.number(),
    popularity: z.number(),
    treasury: z.number(),
    ledger: z.array(LedgerEntrySchema),
    week: z.number(),
    year: z.number(),
    absoluteWeek: z.number(),
    phase: z.enum(['planning', 'resolution']),
    season: SeasonSchema,
    weather: WeatherTypeSchema,
    roster: z.array(WarriorSchema),
    graveyard: z.array(WarriorSchema),
    retired: z.array(WarriorSchema),
    /** Persistent registry of every warrior id that has ever died. */
    deadWarriorIds: z.array(z.string()).default([]),
    /** Every kill recorded at resolution time. */
    killEvents: z
      .array(
        z.object({
          id: z.string().min(1),
          victimId: z.string(),
          killerId: z.string(),
          week: z.number(),
          tournamentId: z.string().nullish(),
        })
      )
      .default([]),
    arenaHistory: z.array(FightSummarySchema),
    newsletter: z.array(NewsletterItemSchema),
    gazettes: z.array(GazetteStorySchema),
    hallOfFame: z.array(HallEntrySchema),
    crowdMood: CrowdMoodTypeSchema,
    tournaments: z.array(TournamentEntrySchema),
    trainers: z.array(TrainerSchema),
    hiringPool: z.array(TrainerSchema),
    trainingAssignments: z.array(TrainingAssignmentSchema),
    seasonalGrowth: z.array(SeasonalGrowthSchema),
    rivals: z.array(RivalStableDataSchema),
    legacyFounderQueue: z.array(WarriorSchema).default([]),
    freeAgents: z.array(PoolWarriorSchema).default([]),
    scoutReports: z.array(ScoutReportDataSchema),
    restStates: z.array(RestStateSchema),
    rivalries: z.array(RivalrySchema),
    matchHistory: z.array(MatchRecordSchema),
    playerChallenges: z.array(z.string()),
    playerAvoids: z.array(z.string()),
    playerStableAvoids: z.array(z.string()).default([]),
    bloodfeudMarks: z
      .array(
        z.object({
          killerWarriorId: z.string(),
          killerStableId: z.string().optional(),
          owedStableId: z.string(),
          expiresWeek: z.number(),
        })
      )
      .optional(),
    playerAds: z.array(z.string()).default([]),
    playerSpotlights: z.array(z.object({ warriorId: z.string(), text: z.string() })).default([]),
    recruitPool: z.array(PoolWarriorSchema),
    rosterBonus: z.number(),
    ownerGrudges: z.array(OwnerGrudgeSchema),
    insightTokens: z.array(InsightTokenSchema),
    moodHistory: z.array(z.object({ week: z.number(), mood: CrowdMoodTypeSchema })),
    isFTUE: z.boolean(),
    unacknowledgedDeaths: z.array(z.string()),
    day: z.number(),
    isTournamentWeek: z.boolean(),
    activeTournamentId: z.string().optional(),
    tournamentCycle: z
      .object({
        forWeek: z.number(),
        season: SeasonSchema,
        frozenAtAbsWeek: z.number(),
        feByWarrior: z.record(z.string(), z.number()),
        invited: z.record(z.string(), z.array(z.string())),
        declared: z.record(z.string(), z.array(z.string())),
        scratched: z.array(z.string()),
        elevated: z.array(z.string()),
      })
      .optional(),
    promoters: z.record(z.string(), PromoterSchema),
    boutOffers: z.record(z.string(), BoutOfferSchema),
    arenaChampions: z.record(z.string(), ArenaTitleSchema).optional(),
    grandChampions: z.array(GrandChampionEntrySchema).optional(),
    realmRankings: z.record(z.string(), RankingEntrySchema),
    awards: z.array(AnnualAwardSchema),
    stewardReport: StewardReportSchema.optional(),
    cachedMetaDrift: z.any().optional(), // Passthrough for computed field
    cachedLaggedMeta: z.any().optional(), // Passthrough for computed field
    warriorMap: z.any().optional(), // Passthrough for Map field
    warriorToStableMap: z.any().optional(), // Passthrough for Map field
    rivalMap: z.any().optional(), // Passthrough for Map field
    warriorToOfferIds: z.any().optional(), // Passthrough for Map field
    rivalryMap: z.any().optional(), // Passthrough for Map field
    grudgeMap: z.any().optional(), // Passthrough for Map field
    deferredBoutLogs: z.array(DeferredBoutLogSchema).optional(),
    bookmarks: z.array(BookmarkSchema),
    progression: ProgressionStateSchema.optional(),
    avatarCache: z.record(z.string(), AvatarDataSchema).optional(),
  })
  .strict();

// ─── Supporting Schemas ───────────────────────────────────────────────────────

/**
 * SaveSlotMeta schema for metadata validation
 */
export const SaveSlotMetaSchema = z.object({
  id: z.string(),
  name: EntityNameSchema,
  week: z.number(),
  year: z.number(),
  timestamp: z.string(),
  version: z.string(),
});
