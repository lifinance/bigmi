# AGENTS.md

This file gives guidance to AI coding agents that work in this repository.

## Project Overview

Bigmi ("Bitcoin Is Gonna Make It") is a TypeScript library providing reactive primitives for Bitcoin apps. It's a pnpm monorepo with three packages:

- **`@bigmi/core`** — Core Bitcoin actions, transports (Ankr, Mempool, Blockcypher, Blockchair), chain definitions, utilities
- **`@bigmi/client`** — Wallet connectors (Binance, Unisat, OKX, Xverse, Phantom, Ctrl, etc.), state management via zustand
- **`@bigmi/react`** — React hooks (`useAccount`, `useConnect`, `useConnectors`), context provider, SSR hydration

Dependency chain: `core` ← `client` ← `react` (react also depends directly on core).

## Commands

```bash
pnpm build                    # Build all packages in parallel (tsdown)
pnpm check                    # Oxlint + Oxfmt check
pnpm check:write              # Oxlint fix + Oxfmt write
pnpm check:types              # tsc --noEmit across all packages
pnpm check:circular-deps      # Fallow import-cycle check
pnpm test                     # vitest
pnpm test:affected            # vitest run --since-last-run (only tests affected by changes since the last run)
pnpm fallow:check             # Fallow unused deps/files check
pnpm fallow:all               # Full Fallow dead-code report
cd packages/core && pnpm check:circular-deps-graph  # Package import-cycle graph (graph.svg, needs jq + Graphviz)

# Single package
cd packages/core && pnpm build
cd packages/core && pnpm test
cd packages/core && vitest run src/transports/ankr/ankr.spec.ts  # single test file
```

`.fallowrc.json` ignores `packages/*/tsdown.config.ts` on purpose: the unbundled tsdown entry glob would make every `src` file an entry point and hide orphaned files. Entry points come from each package's `src/index.ts` instead, which is the only published export.

Pre-commit hook runs: `check` → `check:types` → `check:circular-deps` → `fallow:check`
Pre-push hook runs: `test`

Run `pnpm check:write` before committing — the pre-commit hook runs `pnpm check` (read-only) and will reject unformatted code.

After a change, run `pnpm test:affected` (`vitest run --since-last-run`) to test only what the change affects.
Before you finish, run `vitest run` once for the whole suite (`pnpm test`).

## Build System

Uses **tsdown** (powered by Rolldown/OXC) for all packages. Each package has a `tsdown.config.ts` producing dual ESM (`dist/esm/`) and CJS (`dist/cjs/`) outputs with source maps and `.d.ts` files.

`isolatedDeclarations: true` in root tsconfig — all exported functions, variables, and class overrides **must** have explicit type annotations. OXC's declaration emitter requires this.

`scripts/version.js` generates `src/version.ts` in each package at build time. `scripts/build.js` wraps tsdown with per-package timing.

## Release

**Per-PR rule: every PR with a publishable change MUST include a changeset.** The `changeset` skill (`.claude/skills/changeset/SKILL.md`) gives the steps. If your agent does not load skills, read that file. Run `pnpm changeset`, pick the affected packages (`@bigmi/core` / `@bigmi/client` / `@bigmi/react`) and bump level (patch/minor/major), and commit the generated `.changeset/*.md`. `changeset-bot` comments a reminder on any PR that touches publishable source without one (a nudge, not a hard block — the maintainer-reviewed Version PR is the real gate). Docs-only / chore-only PRs (markdown, `.github/`, dotfiles, lockfile) are exempt; for a deliberately release-less change use `pnpm changeset --empty`.

Before changing the release pipeline (`publish.yaml`, `.changeset/config.json`, preview releases, npm publishing or the Linear sync), read [docs/agents/release.md](docs/agents/release.md).

## Code Style

- **Oxlint** and **Oxfmt** for linting and formatting (not ESLint/Prettier). `pnpm check:write:unsafe` removes unused imports.
- Single quotes, no semicolons, 2-space indent, trailing commas (es5)
- `console.log`/`console.info` are errors — use `console.warn`/`console.error` only
- Imports use `.js` extensions for all local imports (Node ESM convention)
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) — enforced by commitlint

## Architecture Notes

- **Connectors** (`client/src/connectors/`) follow a factory pattern via `createConnector<Provider, Properties>()`. Each connector function has a `declare namespace` + `.type = 'UTXO'` pattern for `isolatedDeclarations` compatibility.
- **Transports** (`core/src/transports/`) wrap Bitcoin RPC endpoints. Each transport (ankr, mempool, etc.) uses the `utxo()` factory from `core/src/transports/utxo.ts`.
- **State management** uses zustand internally. `getAccount()` and `getConnectors()` use module-level caching with `deepEqual` for referential stability (critical for `useSyncExternalStore` SSR).
- **Publishing** uses `scripts/formatPackageJson.js` (run via each package's `build:prerelease`, invoked by `changeset:prepublish` — see **## Release**) to synthesize the published `package.json`: injects `exports`, rewrites `main`/`types` to `./dist/esm/...`, and removes `scripts`/`devDependencies`. `@bigmi/core` is special-cased to a **dual CJS+ESM `exports`** (`import` → `dist/esm`, `default` → `dist/cjs`) with `module` deleted; the other two packages get ESM-only exports. The dev-time `main`/`types` fields point to `./src/index.ts`.
- **Dev-time package.json has no `exports` field** — pnpm resolves workspace packages via `main: ./src/index.ts` directly. The `exports` map only exists ephemerally during publish (synthesized by `changeset:prepublish`, never committed).
- **React package** has `'use client'` directives on hook files for Next.js App Router compatibility.
