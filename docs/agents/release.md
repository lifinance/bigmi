# Release

Releases use **[Changesets](https://github.com/changesets/changesets)** (independent versioning). Lerna and standard-version have been removed.

The pipeline is on **Changesets v3** (`@changesets/cli` 3.x) + **`changesets/action@v2`**. Notes that bite when editing `publish.yaml`:
- Action inputs/outputs are kebab-case: `pr-title`, `commit-message`, `version-script`, `publish-script`, `create-github-releases`; outputs `has-changesets` / `published-packages`. A stale camelCase reference fails **silently** (the `release` job just never runs).
- v2 ignores the `GITHUB_TOKEN` env var — `github-token` defaults to `${{ github.token }}`, so no env is set. Release commits/tags are pushed via the GitHub API (set `push-with-git-cli: true` to go back to the Git CLI).
- Published packages come from the `CHANGESETS_OUTPUT` file, not stdout. Custom publish scripts must let that env var reach the `changeset publish` call (plain `pnpm run` chains do).
- `changeset version` **exits 1 when there are no changesets**. `preview-publish` checks for `.changeset/*.md` before versioning, so a PR without a changeset reports a warning instead of failing.
- `changeset tag` is now `changeset git-tag`; `--sinceMaster` is now `--since <branch>`.
- `format: false` in `.changeset/config.json`: Changesets does not format the changelogs. `changeset:version` runs `pnpm check:write` after the version step.

**Flow (all automated on push to `main` via `publish.yaml`):**
1. PRs land with changeset files.
2. Changesets opens/updates a **"chore: version packages"** PR that consumes the changesets, bumps versions, refreshes internal `workspace:*` pins, and writes per-package `CHANGELOG.md`.
3. Merging that PR triggers `release`, which runs `pnpm changeset:publish` and creates GitHub Releases.
4. On a successful publish that includes `@bigmi/react`, the **Linear "Bigmi"** pipeline is synced (issues attached + release completed).

**Preview releases (per-PR, opt-in):** add the **`release-preview`** label to a PR to publish a throwaway `0.0.0-preview-<sha>` build of the changed packages to npm under the **`preview`** dist-tag, for sharing an unmerged build with other teams / externally. The `preview` job comments the exact install command and removes the label after publishing (one-shot — re-add to repeat). Install the exact version it prints (e.g. `npm i @bigmi/react@0.0.0-preview-<sha>`); the `<sha>` is the PR head's short commit hash (traceable), and `0.0.0` can never become `latest`. bigmi is on a stable line, so it snapshots directly (no pre-mode exit needed). Guardrails: applying a label requires Triage+ on the repo (external people / fork-PR authors can't trigger it), the same-repo guard means the published code was pushed by someone with Write access (forks excluded), and the job is isolated (no extra secrets). This is GitHub's native label-permission gate — no in-workflow role check.

**Root scripts:**
- `pnpm changeset:version` — `changeset version` + `pnpm version:sync` + lockfile refresh (`pnpm install --lockfile-only`) + `pnpm check:write`.
- `pnpm changeset:prepublish` — `pnpm build` then per-package `build:prerelease`. **This is where `scripts/formatPackageJson.js` runs** (via each package's `build:prerelease`), synthesizing the real publishable `package.json` (`main: ./dist/esm/index.js`, `exports` map; `@bigmi/core` gets a dual CJS+ESM `exports`). `changeset publish` does NOT run `build:prerelease`, so the transform MUST live here.
- `pnpm changeset:publish` — `pnpm changeset:prepublish && changeset publish`.

**Versioning / channels:** latest is stable (each release publishes to the `latest` dist-tag). There is **no pre-mode** (`.changeset/pre.json` does not exist). For alpha/beta, enter pre-mode explicitly with `pnpm changeset pre enter alpha` (or `beta`), version/publish, then `pnpm changeset pre exit`.

**npm auth:** OIDC trusted publishing (no `NPM_TOKEN`); the trusted publisher on npmjs.com is bound to this repo **and** the `publish.yaml` filename (PR #52). Do not rename `publish.yaml`. Provenance is enabled via `NPM_CONFIG_PROVENANCE: true` in `publish.yaml` and the `preview-publish` action (works under pnpm 11 and later; the repo has no `.npmrc` — pnpm settings live in `pnpm-workspace.yaml`).

**Linear anchor:** the release is synced when `@bigmi/react` is among the published packages — it sits atop the dependency graph (publishes nearly every cycle) and is what consumers install, giving maximum coverage. A cycle that publishes only `@bigmi/core`/`@bigmi/client` without a react bump is **skipped**; reconcile that release in Linear manually if it ever happens.

