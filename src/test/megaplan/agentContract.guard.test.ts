import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileText } from './_probeHelpers';

/**
 * Agent-contract guard — more-better consolidation ratchet.
 *
 * `.claude/agent-contract.md` is the single owner of the shared sections
 * the 20 boilerplate agents used to restate (Repo Commands, Boundaries,
 * journal mechanics, VERIFY, PRESENT). Agent files may carry only their
 * persona, mission, domain pointers, and domain-specific boundary extras.
 *
 * Fails when: the contract is missing, an agent stops pointing at it, an
 * agent re-inlines the shared boilerplate, or a journal file goes missing.
 */

const REPO = path.resolve(__dirname, '../../..');
const CONTRACT = '.claude/agent-contract.md';
const AGENTS_DIR = path.join(REPO, '.claude', 'agents');
const JOURNALS_DIR = path.join(REPO, '.claude', 'agent-journals');

const agentFiles = () =>
  readdirSync(AGENTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort();

/** Phrases the contract owns — restating them in an agent file is drift. */
const BOILERPLATE: { label: string; re: RegExp }[] = [
  { label: '## Repo Commands heading', re: /^## Repo Commands\s*$/m },
  { label: '## Boundaries heading', re: /^## Boundaries\s*$/m },
  { label: 'commit-to-main boilerplate', re: /Commit directly to `main`/ },
  { label: 'journal-boilerplate', re: /agent-journals\/ is tracked agent memory/ },
  { label: 'conventional-commit boilerplate', re: /conventional-commit title/ },
];

describe('agent-contract guard', () => {
  it('the shared contract file exists', () => {
    expect(existsSync(path.join(REPO, CONTRACT)), `${CONTRACT} missing`).toBe(true);
  });

  it('every agent file references the shared contract', () => {
    const missing = agentFiles().filter((f) => !fileText(`.claude/agents/${f}`).includes(CONTRACT));
    expect(missing, `agents missing a ${CONTRACT} pointer:\n${missing.join('\n')}`).toEqual([]);
  });

  it('the contract forbids blanket staging', () => {
    const text = fileText(CONTRACT);
    expect(text).toContain('git add -A');
    expect(text).toContain('stage only files you changed');
  });

  it('no agent file restates shared boilerplate', () => {
    const offenders: string[] = [];
    for (const f of agentFiles()) {
      const text = fileText(`.claude/agents/${f}`);
      for (const b of BOILERPLATE) {
        if (b.re.test(text)) offenders.push(`${f} — ${b.label}`);
      }
    }
    expect(
      offenders,
      `boilerplate restated in agent files (belongs in ${CONTRACT}):\n${offenders.join('\n')}`
    ).toEqual([]);
  });

  it('every agent has a journal file', () => {
    const missing = agentFiles().filter((f) => !existsSync(path.join(JOURNALS_DIR, f)));
    expect(
      missing,
      `agents without a .claude/agent-journals/<name>.md journal:\n${missing.join('\n')}`
    ).toEqual([]);
  });
});
