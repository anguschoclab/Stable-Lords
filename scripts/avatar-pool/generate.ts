/**
 * V32 portrait-pool generator.
 *
 * Emits the committed spec ledger (planMatrix → spec-ledger.json), then calls
 * the Gemini image API once per spec and writes raw PNGs to out/raw/. The run
 * is resumable — completed ids are skipped — and DRY_RUN emits the ledger
 * without any API calls.
 *
 *   bunx tsx scripts/avatar-pool/generate.ts            # full run
 *   DRY_RUN=true bunx tsx scripts/avatar-pool/generate.ts
 *
 * Env: GEMINI_API_KEY (required unless DRY_RUN), AVATAR_IMAGE_MODEL
 * (default gemini-2.5-flash-image), AVATAR_POOL_COUNT (default 600),
 * AVATAR_POOL_SEED (default 20261124).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { format as prettierFormat, resolveConfig as resolvePrettierConfig } from 'prettier';

import { planPortraitSpecs, type PortraitSpec } from './planMatrix';
import { logger } from '@/utils/logger';
import { cryptoRandom } from '@/utils/cryptoRandom';

const DIR = import.meta.dirname;
const LEDGER_PATH = path.join(DIR, 'spec-ledger.json');
const RAW_DIR = path.join(DIR, 'out', 'raw');
const DRY_RUN = process.env.DRY_RUN === 'true';
const COUNT = Number(process.env.AVATAR_POOL_COUNT ?? 600);
const SEED = Number(process.env.AVATAR_POOL_SEED ?? 20261124);
const MODEL = process.env.AVATAR_IMAGE_MODEL ?? 'gemini-2.5-flash-image';
const LIMIT = Number(process.env.AVATAR_POOL_LIMIT ?? 0); // 0 = no cap (pilot runs)
const MAX_RETRIES = 6;
const INTER_REQUEST_MS = 350;

/** Minimal .env loader — one key, no dependency. */
function loadDotEnv(): void {
  const envPath = path.resolve(DIR, '../../.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
  }
}

/** Writes JSON through the repo Prettier config so regeneration is format-stable. */
async function writeStableJson(file: string, value: unknown): Promise<void> {
  writeFileSync(
    file,
    await prettierFormat(JSON.stringify(value, null, 2), {
      ...(await resolvePrettierConfig(file)),
      parser: 'json',
      filepath: file,
    })
  );
}

async function loadLedger(): Promise<PortraitSpec[]> {
  if (existsSync(LEDGER_PATH)) {
    return JSON.parse(readFileSync(LEDGER_PATH, 'utf-8')) as PortraitSpec[];
  }
  const specs = planPortraitSpecs({ count: COUNT, seed: SEED });
  await writeStableJson(LEDGER_PATH, specs);
  logger.log(`Wrote spec ledger: ${specs.length} specs → ${LEDGER_PATH}`);
  return specs;
}

interface ImageResponse {
  candidates?: {
    content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] };
  }[];
}

async function generateOne(key: string, spec: PortraitSpec): Promise<Buffer> {
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}` +
    `:generateContent?key=${key}`;
  const body = {
    contents: [{ parts: [{ text: spec.prompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: '1:1' },
    },
  };

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 429 || res.status >= 500) {
      // Paid-tier RPM limits need real backoff, not the free-tier 1-8s ladder.
      const backoff = Math.min(90_000, 5000 * 2 ** attempt) + Math.floor(cryptoRandom() * 1000);
      logger.warn(`${spec.id}: HTTP ${res.status} — retry in ${backoff}ms`);
      await new Promise((r) => setTimeout(r, backoff));
      continue;
    }
    if (!res.ok) throw new Error(`${spec.id}: HTTP ${res.status} ${await res.text()}`);
    const json = (await res.json()) as ImageResponse;
    const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (!part?.inlineData?.data) throw new Error(`${spec.id}: no image in response`);
    return Buffer.from(part.inlineData.data, 'base64');
  }
  throw new Error(`${spec.id}: exhausted ${MAX_RETRIES} retries`);
}

async function main(): Promise<void> {
  loadDotEnv();
  mkdirSync(RAW_DIR, { recursive: true });
  const specs = await loadLedger();

  if (DRY_RUN) {
    logger.log(`DRY_RUN: ${specs.length} specs in ledger; no API calls made.`);
    return;
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY required (set env or .env)');

  const pending = specs
    .filter((s) => !existsSync(path.join(RAW_DIR, `${s.id}.png`)))
    .slice(0, LIMIT > 0 ? LIMIT : undefined);
  logger.log(`${pending.length}/${specs.length} portraits to generate (${MODEL}).`);

  let done = 0;
  const failed: string[] = [];
  for (const spec of pending) {
    try {
      const png = await generateOne(key, spec);
      writeFileSync(path.join(RAW_DIR, `${spec.id}.png`), png);
    } catch (err) {
      logger.error(
        `${spec.id}: ${err instanceof Error ? err.message : err} — skipped, rerun resumes`
      );
      failed.push(spec.id);
    }
    if (++done % 25 === 0) logger.log(`  ${done}/${pending.length}`);
    await new Promise((r) => setTimeout(r, INTER_REQUEST_MS));
  }
  logger.log(
    `Portrait generation complete: ${done - failed.length} new images in ${RAW_DIR}` +
      (failed.length ? ` (${failed.length} failed: ${failed.join(', ')})` : '')
  );
}

main().catch((err) => {
  logger.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
