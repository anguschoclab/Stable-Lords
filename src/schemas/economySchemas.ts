/**
 * Economy, progression, and miscellaneous Zod schemas (owners, AI, training, ledger, arena config).
 */
import { z } from 'zod';
import {
  FightingStyleSchema,
  SeasonSchema,
  TrainerTierSchema,
  TrainerFocusSchema,
  TrainerSpecialtySchema,
  ScoutQualitySchema,
  PromoterPersonalitySchema,
  PromoterTierSchema,
  OwnerPersonalitySchema,
  MetaAdaptationSchema,
  OwnerCompetenceSchema,
  ShieldShapeSchema,
  FieldTypeSchema,
  MetalColorSchema,
  ChargeTypeSchema,
  BeastPostureSchema,
  AIIntentSchema,
} from './schemaEnums';
import { WarriorSchema } from './warriorSchemas';
import { EntityNameSchema } from './entityNameSchema';

/**
 * CrestCharge schema
 */
const CrestChargeSchema = z.object({
  type: ChargeTypeSchema,
  name: z.string(),
  posture: BeastPostureSchema.optional(),
  count: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

/**
 * CrestData schema
 */
const CrestDataSchema = z.object({
  shieldShape: ShieldShapeSchema,
  fieldType: FieldTypeSchema,
  primaryColor: z.string(),
  secondaryColor: z.string().optional(),
  metalColor: MetalColorSchema,
  charge: CrestChargeSchema,
  generation: z.number(),
  parentCrest: z.lazy((): z.ZodTypeAny => CrestDataSchema).optional(),
});

/**
 * Owner schema
 */
export const OwnerSchema = z.object({
  id: z.string(),
  name: EntityNameSchema,
  stableName: EntityNameSchema,
  fame: z.number(),
  renown: z.number(),
  titles: z.number(),
  personality: OwnerPersonalitySchema.optional(),
  metaAdaptation: MetaAdaptationSchema.optional(),
  competence: OwnerCompetenceSchema.optional(),
  favoredStyles: z.array(FightingStyleSchema).optional(),
  generation: z.number().optional(),
  crest: CrestDataSchema.optional(),
  backstoryId: z.string().optional(),
  foundedByWarriorId: z.string().optional(),
  foundedByWarriorName: EntityNameSchema.optional(),
  parentStableId: z.string().optional(),
  age: z.number().optional(),
  ageRetired: z.number().optional(),
  avatarSeed: z.number().optional(),
  gender: z.enum(['masc', 'fem', 'neutral']).optional(),
  tier: z.enum(['Minor', 'Established', 'Major', 'Legendary']).optional(),
});

/**
 * Promoter schema
 */
export const PromoterSchema = z.object({
  id: z.string(),
  name: EntityNameSchema,
  age: z.number(),
  personality: PromoterPersonalitySchema,
  tier: PromoterTierSchema,
  capacity: z.number(),
  biases: z.array(FightingStyleSchema),
  history: z.object({
    totalPursePaid: z.number(),
    notableBouts: z.array(z.string()),
    mentorId: z.string().optional(),
    legacyFame: z.number(),
  }),
  avatarSeed: z.number().optional(),
  gender: z.enum(['masc', 'fem', 'neutral']).optional(),
});

/**
 * TrainingAssignment schema
 */
export const TrainingAssignmentSchema = z.object({
  warriorId: z.string(),
  type: z.enum(['attribute', 'recovery', 'skillDrill', 'trait']),
  attribute: z.enum(['ST', 'CN', 'SZ', 'WT', 'WL', 'SP', 'DF']).optional(),
  skill: z.enum(['ATT', 'PAR', 'DEF', 'INI', 'RIP', 'DEC']).optional(),
  trainerId: z.string().optional(),
  weeksRemaining: z.number().optional(),
});

/**
 * SeasonalGrowth schema
 */
export const SeasonalGrowthSchema = z.object({
  warriorId: z.string(),
  season: SeasonSchema,
  gains: z.record(z.string(), z.number()),
});

/**
 * LedgerEntry schema
 */
export const LedgerEntrySchema = z.object({
  id: z.string(),
  week: z.number(),
  label: z.string(),
  amount: z.number(),
  category: z.enum(['fight', 'training', 'recruit', 'trainer', 'upkeep', 'prize', 'other']),
});

/**
 * AIStrategy schema
 */
export const AIStrategySchema = z.object({
  intent: AIIntentSchema,
  targetStableId: z.string().optional(),
  targetArenaId: z.string().optional(),
  planWeeksRemaining: z.number(),
  reason: z.string().optional(),
});

/**
 * AIEvent schema
 */
export const AIEventSchema = z.object({
  id: z.string(),
  week: z.number(),
  type: z.enum(['STRATEGY', 'FINANCE', 'ROSTER', 'STAFF', 'BOUT', 'INTEL']),
  description: z.string(),
  riskTier: z.enum(['Low', 'Medium', 'High']),
  cause: z
    .union([
      AIIntentSchema,
      z.enum([
        'BOUT_OUTCOME',
        'INTEL_UPDATE',
        'MAINTENANCE',
        'TOURNAMENT_PREP',
        'CROWN_DEFENSE',
        'CROWN_RELINQUISH',
        'CROWN_PREP',
      ]),
    ])
    .optional(),
});

const SeasonRecordSchema = z.object({
  wins: z.number(),
  losses: z.number(),
  kills: z.number(),
  rosterSizeAtSeasonStart: z.number(),
});

/**
 * OpponentDossier schema
 */
const OpponentDossierSchema = z.object({
  lastSeenWeek: z.number(),
  knownStyles: z.array(FightingStyleSchema),
  estimatedThreat: z.number().min(0).max(1),
  recordVs: z.object({
    w: z.number(),
    l: z.number(),
    k: z.number(),
  }),
  planIntel: z
    .object({
      suspectedOE: z.number().optional(),
      suspectedAL: z.number().optional(),
      lastPlanWeek: z.number().optional(),
    })
    .optional(),
  suspectedCompetence: OwnerCompetenceSchema.optional(),
  observedTells: z
    .object({
      oe: z.number().min(0).max(1),
      al: z.number().min(0).max(1),
      samples: z.number().int().nonnegative(),
      lastSeenWeek: z.number(),
    })
    .optional(),
  // Per-warrior intel (3b) — the visible read on witnessed enemy warriors.
  warriorIntel: z
    .record(
      z.string(),
      z.object({
        style: FightingStyleSchema,
        topAttrs: z.array(z.enum(['ST', 'CN', 'SZ', 'WT', 'WL', 'SP', 'DF'])),
        encumbranceTier: z.enum(['NONE', 'LIGHT', 'MEDIUM', 'HEAVY', 'OVER']),
        lastSeenWeek: z.number(),
      })
    )
    .optional(),
});

/**
 * AIAgentMemory schema
 */
export const AIAgentMemorySchema = z.object({
  lastTreasury: z.number(),
  burnRate: z.number(),
  metaAwareness: z.record(z.string(), z.number()),
  knownRivals: z.array(z.string()),
  currentIntent: AIIntentSchema.optional(),
  seasonRecord: SeasonRecordSchema.optional(),
  lastSeasonRecord: SeasonRecordSchema.optional(),
  opponentDossiers: z.record(z.string(), OpponentDossierSchema),
  scoutReports: z.array(z.lazy(() => ScoutReportDataSchema)).optional(),
  lastLossFactors: z.array(z.string()).max(3).optional(),
  crownAssessment: z
    .object({
      arenaId: z.string(),
      warriorId: z.string(),
      score: z.number(),
      reason: z.string(),
    })
    .optional(),
  pendingRelinquish: z.string().optional(),
  seasonObjective: z
    .object({
      kind: z.enum(['CROWN', 'TOURNAMENT', 'TREASURY', 'REBUILD']),
      targetArenaId: z.string().optional(),
      targetStableId: z.string().optional(),
      treasuryTarget: z.number().optional(),
      weeksRemaining: z.number(),
      reason: z.string(),
    })
    .optional(),
});

/**
 * RivalStableData schema
 */
export const RivalStableDataSchema = z.object({
  id: z.string(),
  owner: OwnerSchema,
  fame: z.number(),
  roster: z.array(WarriorSchema),
  trainers: z.array(z.lazy(() => TrainerSchema)).optional(),
  treasury: z.number(),
  strategy: AIStrategySchema.optional(),
  agentMemory: AIAgentMemorySchema.optional(),
  actionHistory: z.array(AIEventSchema).optional(),
  motto: z.string().optional(),
  origin: z.string().optional(),
  philosophy: z.string().optional(),
  tier: z.enum(['Minor', 'Established', 'Major', 'Legendary']).optional(),
  crest: CrestDataSchema.optional(),
  seasonalGrowth: z.array(SeasonalGrowthSchema).optional(),
  ledger: z.array(LedgerEntrySchema),
  trainingAssignments: z.array(TrainingAssignmentSchema),
  needsRecruit: z.boolean().optional(),
  weeksBelowMin: z.number().int().nonnegative().optional(),
  lastPoachSeason: z.number().int().nonnegative().optional(),
  tournamentEntryIds: z.array(z.string()).optional(),
});

/**
 * ScoutReportData schema
 */
export const ScoutReportDataSchema = z.object({
  id: z.string(),
  warriorId: z.string(),
  warriorName: EntityNameSchema,
  style: z.string(),
  quality: ScoutQualitySchema,
  week: z.number(),
  attributeRanges: z.record(z.string(), z.string()),
  record: z.string(),
  knownInjuries: z.array(z.string()),
  suspectedOE: z.string().optional(),
  suspectedAL: z.string().optional(),
  suspectedTraits: z.array(z.string()).optional(),
  possiblyMaskedPlan: z.boolean().optional(),
  suspectedCompetence: OwnerCompetenceSchema.optional(),
  notes: z.string(),
});

/**
 * OwnerGrudge schema
 */
export const OwnerGrudgeSchema = z.object({
  id: z.string(),
  ownerIdA: z.string(),
  ownerIdB: z.string(),
  intensity: z.number(),
  reason: z.string(),
  startWeek: z.number(),
  lastEscalation: z.number(),
});

const ProgressionObjectiveSchema = z.object({
  id: z.enum([
    'TOP_10_STABLE',
    'TOP_3_STABLE',
    'FIRST_TOURNAMENT_WIN',
    'HALL_OF_FAMER',
    'REALM_CHAMPION',
    'ARENA_TITLE',
    'CIRCUIT_LORD',
    'GRAND_CHAMPION',
  ]),
  label: z.string(),
  description: z.string(),
  completed: z.boolean(),
  completedWeek: z.number().optional(),
  completedYear: z.number().optional(),
});

export const ProgressionStateSchema = z.object({
  status: z.enum(['active', 'won', 'continued']),
  stableStanding: z.number(),
  totalStables: z.number(),
  objectives: z.array(ProgressionObjectiveSchema),
  wonYear: z.number().optional(),
  wonWeek: z.number().optional(),
  acknowledgedWin: z.boolean().optional(),
});

/**
 * DeferredBoutLog schema
 */
export const DeferredBoutLogSchema = z.object({
  year: z.number(),
  season: z.number(),
  boutId: z.string(),
  transcript: z.array(z.string()),
});

/**
 * Bookmark schema
 */
const BookmarkEntityTypeSchema = z.enum([
  'warrior',
  'rival',
  'promoter',
  'trainer',
  'tournament',
  'boutOffer',
  'scoutReport',
]);

export const BookmarkSchema = z.object({
  entityType: BookmarkEntityTypeSchema,
  entityId: z.string(),
  createdAt: z.string(),
});

/**
 * Trainer schema
 */
export const TrainerSchema = z.object({
  id: z.string(),
  name: EntityNameSchema,
  tier: TrainerTierSchema,
  focus: TrainerFocusSchema,
  fame: z.number(),
  age: z.number(),
  contractWeeksLeft: z.number(),
  retiredFromWarrior: z.string().optional(),
  retiredFromStyle: FightingStyleSchema.optional(),
  styleBonusStyle: FightingStyleSchema.optional(),
  legacyWins: z.number().optional(),
  legacyKills: z.number().optional(),
  specialty: TrainerSpecialtySchema.optional(),
  avatarSeed: z.number().optional(),
  gender: z.enum(['masc', 'fem', 'neutral']).optional(),
});
