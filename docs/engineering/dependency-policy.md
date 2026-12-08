# Dependency and toolchain policy

Stable Lords is a desktop/web game with a seeded simulation engine. Dependency policy optimizes for reproducible builds first, then current maintenance, then supply-chain caution. The lockfile is the source of truth for exact resolved bits; semver ranges in `package.json` express update intent rather than reproducibility.

## Runtime pins

- **Bun** is pinned by the root `packageManager` field and CI reads it through `oven-sh/setup-bun`'s `bun-version-file: package.json` option. Upgrade Bun deliberately; do not let local installs drift ahead of CI.
- **Node** is pinned in `.node-version` because several repository scripts invoke `node` directly even though dependencies are installed with Bun. CI installs that version through `actions/setup-node`.
- **Electron** is exact-pinned because it is the shipped desktop runtime, not just a build tool.
- **React and React DOM** are exact-pinned as a lockstep pair, with matching exact React type packages. Upgrade runtime and types together.
- **TypeScript is deliberately split.** `typescript` remains on the 6.x line for scripts that consume the stable compiler API. `typescript7` is an alias to TypeScript 7 and supplies the fast `node_modules/typescript7/bin/tsc` binary used by `bun run type-check`. Do not "fix" this by moving the `typescript` package to 7.x; TS7 does not expose the same compiler-API compatibility surface.
- **`@tanstack/router-cli`** is exact-pinned. A previous floating `bun x @tanstack/router-cli` invocation resolved a broken latest release and took down type-check; regenerate `routeTree.gen.ts` and diff it before deliberately bumping this pin.
- **`jscpd` and `knip`** are exact-pinned because their output feeds repository audit scans and ratchet tests. Bump them with the corresponding scanner snapshots/schema (`knip.json`'s schema URL included).
- **`@google/genai`** is exact-pinned because the Google model API is evolving quickly and is only used by automation scripts. The deprecated `@google/generative-ai` package must not return.

Everything else generally uses a caret range. Caret does **not** mean uncontrolled drift: `bun.lock` freezes the tested resolution, CI uses `bun install --frozen-lockfile`, and updates are made by explicit PRs.

## Supply-chain controls

`bunfig.toml` sets `minimumReleaseAge = "7d"`. Newly published npm releases are invisible to normal installs/updates until they have existed for seven days. This is a cooldown against the common pattern where malicious releases are discovered and pulled within their first few days. If an urgent security release must be installed inside the cooldown, install it deliberately with Bun's per-command override rather than weakening the repository policy.

Dependabot uses the `bun` ecosystem, not `npm`, so it understands the text `bun.lock` format. It has a matching seven-day cooldown, longer cooldowns for majors, and groups for dependency families that must move together (Electron Forge, React, TanStack Router, Radix, testing, and lint tooling). Security updates are not delayed by Dependabot cooldowns; use judgment because a same-day security release can still be worth taking.

## Security audit gate

`bun run audit` is the CI gate. `bun run audit:raw` shows the unfiltered advisory list.

The raw audit currently has five upstream-bound advisories in development-only packaging/PWA transitive dependencies:

- `image-size` via `appdmg`/`electron-installer-dmg` (high). The only fixed `image-size` line removed the callback API that `appdmg` requires, so forcing it would break DMG creation rather than fix production behavior.
- two `glob` advisories across incompatible glob majors used by `workbox-build`, `@electron/asar`, and legacy optional packaging helpers. Forcing one modern major across those consumers breaks callback-era consumers such as `rimraf@2`.
- two `minimatch` advisories across incompatible minimatch majors. Modern minimatch is no longer directly callable in the way minimatch 3/5 consumers require.

Those five advisories are explicitly ignored in the `audit` script so the CI gate remains useful for **new** vulnerabilities. They are development/build-chain exposure, not bundled game runtime dependencies. Revisit them whenever Electron Forge, `workbox-build`, or the platform installer packages release compatible fixes; remove an ignore when the upstream chain is fixed rather than forcing incompatible majors.

## Deprecated packages intentionally removed

- `@google/generative-ai` was replaced by `@google/genai`.
- `tailwindcss-animate` was replaced by `tw-animate-css` and Tailwind v4 CSS-first `@import 'tw-animate-css';` usage.

## Upgrade cadence

- Patch/minor updates: weekly through grouped Dependabot PRs after cooldown.
- Runtime majors (React/Electron/router/test environment): manual, with migration notes and the focused packaging/e2e lanes.
- TypeScript/compiler/router codegen: manual only, because generated output and compiler API compatibility matter more than freshness.
- After any dependency batch, run at least lint, type-check, fast tests, web build, and `bun run audit`. Electron toolchain changes also require `electron:compile` and `electron:pack`; UI dependency changes require Chromium fast e2e evidence when feasible.
