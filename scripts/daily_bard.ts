import { promises as fs } from 'fs';
import path from 'path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';

import { logger } from '@/utils/logger';

const NARRATIVE_DIR = path.join(process.cwd(), 'src/data/narrative');
const REPORT_FILE = path.join(process.cwd(), 'docs/reports/daily-bard-report.md');

// Domain file → keys mapping (must match src/data/narrative/index.ts)
const DOMAIN_FILES: Record<string, string[]> = {
  combatPbp: ['pbp', 'crowd_reactions'],
  combatStrikes: ['strikes'],
  combatKillText: ['kill_text'],
  combatConclusions: ['conclusions'],
  combatPassives: ['passives'],
  gazette: ['gazette', 'ux_metadata'],
  recruitment: ['recruitment'],
  offseason: ['offseason_events', 'events'],
  announcer: ['blurbs', 'commentary', 'recap'],
  uiMeta: ['fanfare', 'meta', 'persona', 'memorials'],
};

async function readMergedNarrative(): Promise<Record<string, unknown>> {
  const merged: Record<string, unknown> = {};
  for (const [file, keys] of Object.entries(DOMAIN_FILES)) {
    const filePath = path.join(NARRATIVE_DIR, `${file}.json`);
    const raw = JSON.parse((await fs.readFile(filePath, 'utf-8')).toString());
    for (const key of keys) {
      if (raw[key] !== undefined) merged[key] = raw[key];
    }
  }
  return merged;
}

async function writeSplitNarrative(data: Record<string, unknown>): Promise<void> {
  for (const [file, keys] of Object.entries(DOMAIN_FILES)) {
    const filePath = path.join(NARRATIVE_DIR, `${file}.json`);
    const existing = JSON.parse((await fs.readFile(filePath, 'utf-8')).toString());
    for (const key of keys) {
      if (data[key] !== undefined) existing[key] = data[key];
    }
    await fs.writeFile(filePath, JSON.stringify(existing, null, 2), 'utf-8');
  }
}

const VALID_VARIABLES = ['%A', '%D', '%W', '%BP', '%H'];

/**
 * Strict Zod Schema for Narrative Templates.
 * Enforces allowed variables using .refine().
 */
export const templateStringSchema = z.string().refine(
  (str) => {
    const foundVars = str.match(/%\w+/g) || [];
    return foundVars.every((v) => VALID_VARIABLES.includes(v));
  },
  { message: 'String contains unauthorized % variables. Only %A, %D, %W, %BP, %H are allowed.' }
);

const CategorySchema = z.object({
  glancing: z.array(templateStringSchema),
  solid: z.array(templateStringSchema),
  mastery: z.array(templateStringSchema), // Flashy (Always for Favorite Weapon)
  critical_human: z.array(templateStringSchema), // Super Flashy (Low Skill)
  critical_supernatural: z.array(templateStringSchema), // Super Flashy (Legendary)
  fatal: z.array(templateStringSchema), // Killer (The blow itself)
});

const DefenseSchema = z.object({
  success: z.array(templateStringSchema),
  stumbling: z.array(templateStringSchema),
});

/**
 * Narrative schema.
 */
export const NarrativeSchema = z
  .object({
    strikes: z.record(z.string(), z.union([CategorySchema, z.array(templateStringSchema)])),
    defenses: z.record(z.string(), DefenseSchema).optional(),
    attacks: z.record(z.string(), z.array(templateStringSchema)).optional(),
    passives: z.record(z.string(), z.array(templateStringSchema)),
    conclusions: z.record(z.string(), z.array(templateStringSchema)),
    insights: z.record(z.string(), z.array(templateStringSchema)).optional(),
    promoters: z.record(z.string(), z.record(z.string(), z.array(templateStringSchema))).optional(),
    media: z.record(z.string(), z.array(templateStringSchema)).optional(),
    persona: z.record(z.string(), z.any()),
    recruitment: z.record(z.string(), z.any()),
    memorials: z.record(z.string(), z.array(templateStringSchema)),
    fanfare: z.record(z.string(), z.any()),
    meta: z.record(z.string(), z.any()),
    recap: z.array(templateStringSchema),
    commentary: z.record(z.string(), z.array(templateStringSchema)),
    blurbs: z.record(z.string(), z.array(templateStringSchema)),
  })
  .passthrough();

type ValidatedJSON = z.infer<typeof NarrativeSchema>;

/**
 * Runtime guard: true when the value is an array containing only strings.
 */
export function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

/**
 * Walks a dot-delimited path through a narrative record tree and returns the
 * parent record, leaf key, and the existing template array at that path.
 * Throws a descriptive error when an intermediate segment is not a record
 * or when the leaf is not a string array.
 */
export function resolveNarrativeArray(
  root: Record<string, unknown>,
  path: string
): { parent: Record<string, unknown>; leaf: string; existing: string[] } {
  const segments = path.split('.');
  let node: Record<string, unknown> = root;
  for (const seg of segments.slice(0, -1)) {
    const next = node[seg];
    if (typeof next !== 'object' || next === null || Array.isArray(next)) {
      throw new Error(`Invalid narrative path "${path}": "${seg}" is not a record`);
    }
    node = next as Record<string, unknown>;
  }
  const leaf = segments[segments.length - 1]!;
  const existing = node[leaf];
  if (!isStringArray(existing)) {
    throw new Error(`Invalid narrative path "${path}": leaf is not a string array`);
  }
  return { parent: node, leaf, existing };
}

export const DRY_RUN = process.env.DRY_RUN === 'true';

let model: ReturnType<GoogleGenerativeAI['getGenerativeModel']> | null = null;
if (!DRY_RUN && process.env.GEMINI_API_KEY) {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  model = genAI.getGenerativeModel({
    model: 'gemini-3-flash',
    generationConfig: { responseMimeType: 'application/json' },
  });
}

/**
 * Traverses the JSON and identifies paths where variety is low.
 */
export function fetch_narrative_deficits(data: ValidatedJSON): string[] {
  const deficits: string[] = [];

  for (const [type, severities] of Object.entries(data.strikes)) {
    if (Array.isArray(severities)) {
      if (severities.length < 15) {
        deficits.push(`strikes.${type}`);
      }
      continue;
    }
    for (const [sev, templates] of Object.entries(severities)) {
      if (templates.length < 15) {
        deficits.push(`strikes.${type}.${sev}`);
      }
    }
  }

  if (data.defenses) {
    for (const [type, outcomes] of Object.entries(data.defenses)) {
      for (const [outcome, templates] of Object.entries(outcomes)) {
        if (templates.length < 12) {
          deficits.push(`defenses.${type}.${outcome}`);
        }
      }
    }
  }

  const extraCategories: (keyof ValidatedJSON)[] = [
    'attacks',
    'passives',
    'conclusions',
    'insights',
    'promoters',
    'media',
    'persona',
    'recruitment',
    'memorials',
    'fanfare',
    'meta',
    'blurbs',
    'commentary',
  ];
  for (const cat of extraCategories) {
    const category = data[cat];
    if (typeof category !== 'object' || category === null) continue;
    for (const [subCat, templates] of Object.entries(category as Record<string, unknown>)) {
      if (isStringArray(templates)) {
        if (templates.length < 12) deficits.push(`${cat}.${subCat}`);
      } else if (typeof templates === 'object' && templates !== null) {
        // Handle nested (e.g., promoters.[personality].pitch)
        for (const [key, tps] of Object.entries(templates as Record<string, unknown>)) {
          if (isStringArray(tps) && tps.length < 12) deficits.push(`${cat}.${subCat}.${key}`);
        }
      }
    }
  }

  // Handle flat array categories (recap)
  if (data.recap.length < 12) {
    deficits.push('recap');
  }

  return deficits;
}

/**
 * Calls Gemini 1.5 Flash to generate new templates for a specific deficit path.
 */
export async function request_bardic_inspiration(
  deficitPath: string,
  context: string = ''
): Promise<string> {
  const systemPrompt = `You are the Bard of the Blood Sands, a brutal arena announcer.
You generate high-fantasy combat and world descriptions for a text-based game.

STRICT RULE: You MUST ONLY use the following variables:
- %A: The Attacker / Active Subject
- %D: The Defender / Passive Subject
- %W: The Weapon / Tool / Entity
- %BP: The Body Part (e.g., "head", "left arm", "chest")

TIER DEFINITIONS:
- Standard (glancing/solid): Practical, gritty, and dirt-covered.
- Flashy (mastery): Masterful, fluid, and rehearsed. Effortless grace.
- Super Flashy - Human (critical_human): Explosive, cinematic impact. Peak physical feat.
- Super Flashy - Supernatural (critical_supernatural): Mythic, hyper-real effects (spectral light, blade-singing, reality-tearing).
- Killer (fatal): Final, visceral, and gruesome terminal strikes.

Format your response as a JSON object with a single key "new_templates" which is an array of 5 unique strings.
Context: You are writing for ${deficitPath}. ${context}`;

  if (!DRY_RUN && model) {
    try {
      const result = await model.generateContent(
        `${systemPrompt}\n\nGenerate 3 new templates for ${deficitPath}.`
      );
      return result.response.text();
    } catch (error: unknown) {
      logger.error('Gemini API Error:', error instanceof Error ? error.message : String(error));
      return '{}';
    }
  } else {
    // Mock for local testing
    logger.log(`[MOCK] Generating for ${deficitPath}`);
    return JSON.stringify({
      new_templates: [
        `%A drives their %W into %D's %BP with a sickening crunch. (Mock 1)`,
        `A spray of crimson follows as %A's %W bites deep into the %BP. (Mock 2)`,
        `%D gasps as %A's %W finds a gap, punishing the %BP. (Mock 3)`,
      ],
    });
  }
}

/**
 * The Agentic Loop: Validates LLM output and retries with errors if necessary.
 */
export async function validate_with_retry(
  deficitPath: string,
  retries = 3
): Promise<string[] | null> {
  let errorContext = '';
  for (let i = 0; i < retries; i++) {
    const rawResponse = await request_bardic_inspiration(deficitPath, errorContext);
    try {
      const parsed = JSON.parse(rawResponse);
      const templates = parsed.new_templates;
      if (!Array.isArray(templates)) throw new Error('Missing new_templates array');

      // Validate each template individually to pinpoint errors
      for (const t of templates) {
        templateStringSchema.parse(t);
      }

      return templates;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.warn(`Validation failed for ${deficitPath} (Attempt ${i + 1}/${retries}): ${errMsg}`);
      errorContext = `Your previous response failed validation: ${errMsg}. Fix the variables and regenerate. Ensure you only use %A, %D, %W, %BP.`;
    }
  }
  return null;
}

/**
 * Atomic merge and write to the archive.
 */
export async function commit_to_archive(
  newTemplatesMap: Record<string, string[]>,
  dryRun: boolean = DRY_RUN
) {
  const rawData = await readMergedNarrative();
  const data: ValidatedJSON = JSON.parse(JSON.stringify(rawData));

  let report = '# Daily Bard Report\n\n';
  let addedCount = 0;

  for (const [path, items] of Object.entries(newTemplatesMap)) {
    const { parent, leaf, existing } = resolveNarrativeArray(data, path);

    // Merge and Deduplicate
    const uniqueTemplates = [...new Set([...existing, ...items])];
    const newItemsCount = uniqueTemplates.length - existing.length;

    parent[leaf] = uniqueTemplates;

    report += `### Added to ${path} (${newItemsCount} new unique templates)\n`;
    items.forEach((it) => (report += `- ${it}\n`));
    addedCount += newItemsCount;
  }

  if (addedCount > 0) {
    if (dryRun) {
      logger.log(`[DRY_RUN] Would commit ${addedCount} new templates — skipping writes.`);
      return;
    }
    await writeSplitNarrative(data);
    await fs.writeFile(REPORT_FILE, report, 'utf-8');
    logger.log(`Successfully added ${addedCount} new templates.`);
  } else {
    logger.log('No new templates were added.');
  }
}

/**
 * Global deduplication sweep for the entire archive.
 */
export function deduplicate_full_archive(data: ValidatedJSON) {
  for (const severities of Object.values(data.strikes)) {
    if (isStringArray(severities)) {
      const deduped = [...new Set(severities)];
      severities.length = 0;
      severities.push(...deduped);
      continue;
    }
    for (const sev of Object.keys(severities) as (keyof typeof severities)[]) {
      const list = severities[sev];
      if (isStringArray(list)) severities[sev] = [...new Set(list)];
    }
  }
  if (data.defenses) {
    for (const outcomes of Object.values(data.defenses)) {
      for (const outcome of Object.keys(outcomes) as (keyof typeof outcomes)[]) {
        const list = outcomes[outcome];
        if (isStringArray(list)) outcomes[outcome] = [...new Set(list)];
      }
    }
  }
  const extraCategories: (keyof ValidatedJSON)[] = [
    'attacks',
    'passives',
    'conclusions',
    'insights',
    'media',
    'persona',
    'recruitment',
    'memorials',
    'fanfare',
    'meta',
    'promoters',
    'blurbs',
    'commentary',
  ];
  for (const cat of extraCategories) {
    const category = data[cat];
    if (typeof category !== 'object' || category === null) continue;
    const subMap = category as Record<string, unknown>;
    for (const [subCat, val] of Object.entries(subMap)) {
      if (isStringArray(val)) {
        subMap[subCat] = [...new Set(val)];
      } else if (typeof val === 'object' && val !== null) {
        const leafMap = val as Record<string, unknown>;
        for (const [leaf, leafVal] of Object.entries(leafMap)) {
          if (isStringArray(leafVal)) {
            leafMap[leaf] = [...new Set(leafVal)];
          }
        }
      }
    }
  }

  // Deduplicate flat array categories (recap)
  if (data.recap) {
    data.recap = [...new Set(data.recap)];
  }
}

async function main() {
  if (!DRY_RUN && !process.env.GEMINI_API_KEY) {
    logger.error('GEMINI_API_KEY environment variable is required.');
    process.exit(1);
  }

  logger.log('📜 The Bard of the Blood Sands is waking up...');

  const rawData = await readMergedNarrative();
  const data: ValidatedJSON = NarrativeSchema.parse(rawData);

  // 1. Deficit Detection
  const deficits = fetch_narrative_deficits(data);
  logger.log(`Found ${deficits.length} deficit paths.`);

  // 2. Generation Loop
  const newTemplatesMap: Record<string, string[]> = {};
  const targetDeficits = deficits.slice(0, 5);

  logger.log(`Processing ${targetDeficits.length} paths in parallel...`);
  const results = await Promise.all(
    targetDeficits.map(async (path) => {
      const validated = await validate_with_retry(path);
      return { path, validated };
    })
  );

  for (const { path, validated } of results) {
    if (validated) {
      newTemplatesMap[path] = validated;
    }
  }

  // 3. Commit & Deduplicate
  await commit_to_archive(newTemplatesMap);

  // 4. Final Full-Sweep Cleanup (ensures even static/legacy duplicates are purged)
  if (!DRY_RUN) {
    const freshRaw = await readMergedNarrative();
    const freshData = JSON.parse(JSON.stringify(freshRaw));
    deduplicate_full_archive(freshData);
    await writeSplitNarrative(freshData);
  }

  logger.log('✅ Bardic duties complete.');
}

if (!process.env.VITEST) {
  main().catch(console.error);
}
