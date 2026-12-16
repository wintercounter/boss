# AI Workflows

This document is a practical playbook for common repository changes.

## Change checklist (always)

Before opening a PR:
1. Update or add docs for behavior changes.
2. Add/update tests in the relevant module.
3. Run the smallest meaningful verification commands.
4. Keep generated outputs out of manual edits.

Minimum verification commands:
- `npm test`
- `npm run build`
- `npm run prepublishOnly` (release validation: builds core + devtools app and runs `npm pack --dry-run`)

Use targeted tests when possible (example: `vitest src/prop/css/runtime-only.test.ts`).

## Add or update a prop plugin

1. Implement server plugin logic in `src/prop/<name>/server.ts` (`onBoot`, `onProp`, optional helpers).
2. Add runtime-only/browser handlers when required in `src/prop/<name>/runtime-only.ts` or browser module.
3. Register dictionary metadata and generated type output updates.
4. Add plugin to config (sample reference: `test/sample/nextjs/.bo$$/config.js`).
5. Add tests under `src/prop/<name>/`.
6. Update docs:
- `docs/AI_ARCHITECTURE.md` if hooks/dataflow changed.
- `docs/AI_WORKFLOWS.md` if contributor workflow changed.

## Add or update a parser

1. Implement parser in `src/parser/<name>/server.ts` with `onParse`.
2. Emit prop trees compatible with `src/api/propTree.ts`.
3. Ensure parser ordering with strategy/prop plugins is correct.
4. Add parser tests.
5. If publicly exported, update `package.json` `exports` and `tsdown.config.mjs`.

## Add or update a strategy

1. Update server behavior in `src/strategy/<name>/server.ts` (`onPropTree`).
2. Update browser/runtime behavior in paired browser/runtime-only files.
3. Ensure runtime-only CSS behavior still matches strategy intent.
4. Add/adjust strategy tests.
5. Update docs where users choose strategy (`README.md`, `docs/COMPILE.md`, AI docs as needed).

## Work on compile pipeline

Primary files: `src/compile/*`.

When changing compile:
1. Keep transformations deterministic and stable across files.
2. Validate runtime pruning behavior.
3. Validate CSS output behavior in temp mode.
4. Update compile tests (`src/compile/test.ts` and related test files).
5. Update `docs/COMPILE.md` and AI docs for behavior changes.

## Work on CLI or task behavior

Primary files:
- CLI: `src/cli/*`
- Tasks: `src/tasks/*`

When changing CLI/task behavior:
1. Confirm command/flag behavior through task entry files.
2. Verify config interactions (`loadConfig`, path resolution, defaults).
3. Update docs (`docs/INIT.md`, `docs/BUILD.md`, `docs/COMPILE.md`, AI docs as needed).

## Work on ESLint plugin

Primary files:
- `src/eslint-plugin/*`

When changing ESLint plugin behavior:
1. Add/update focused rule tests under `src/eslint-plugin/**`.
2. Run the ESLint API integration test (`src/eslint-plugin/eslint10.integration.test.ts`) to verify flat-config compatibility.
3. Update user-facing docs (`docs/ESLINT_PLUGIN.md`, `website/docs/tooling/eslint.md`) when rule behavior or compatibility changes.

## Work on Fontsource plugin

Primary files:

- `src/fontsource/server.ts`
- `src/fontsource/test.ts`

When changing font loading:

1. Fontsource subset CSS (`latin-400.css`) has no `unicode-range`; ranges come from the version-specific `unicode.json`
   and are attached at emit time, so old local caches are repaired without refetching CSS or font files.
2. Keep metadata failures non-fatal and uncached, keep existing ranges, and keep font downloads deduped by URL.
3. Mock `fetch` in tests (no network) and use a distinct package version per test because CSS/version/metadata caches
   are module-level.
4. Update `website/docs/usage/fonts.md`.

## Work on AI plugin

Primary files:
- `src/ai/server.ts`
- `src/ai/skills.ts`

When changing AI outputs:
1. Keep LLMS section generation idempotent (marker block updates).
2. Keep skill names/spec valid and stable.
3. Add/update tests in `src/ai/test.ts`.
4. Update AI docs to reflect new sections, metadata contracts, or settings.

## Dev server and devtools workflow

Primary files:
- `src/dev/*`
- `src/dev/plugin/*`
- `src/packages/devtools-app/*`

When changing devtools:
1. Validate websocket message compatibility.
2. Validate config/runtime port update behavior.
3. Build devtools app (`npm run build:devtools-app`) when UI bundle changes.
4. Document protocol or UX changes in docs.

## Release and publish workflow

Use this flow before publishing:
1. Install root dependencies (`npm ci`).
2. Run release validation (`npm run prepublishOnly`).
3. Confirm `npm pack --dry-run` includes `dist/devtools-app/index.mjs` when `boss-css/devtools-app` export is present.
4. Confirm public exports ship declaration siblings in `dist/` (for example `dist/cx/index.d.mts` and `dist/cx/index.d.cts`). If you add a new public subpath export, keep its source entry in `tsdown.config.mjs` so JS and types are emitted together.

Notes:
- The devtools app depends on the local package via `file:../../..`, so `prepublishOnly` runs `npm run setup:devtools-app` first.
- CI mirrors this check in `.github/workflows/ci.yml`.

The root `pub` script runs `npm publish`; it does not increment a version. Prepare package and lockfile versions before
running it. The CSS-property classifier is a separate published package, `@boss-css/is-css-prop`, and stays external in
the root bundles. For classifier changes, publish its prepared version first from `src/packages/is-css-prop` using
`npm publish --access public`, then run `bun run pub` from the repository root with its exact dependency version aligned.
Publishing only the root package cannot deliver a classifier change. Run package dry runs with `--ignore-scripts` when
inspecting artifacts without executing lifecycle hooks.

Boss 0.0.30 and 0.0.31 pin `@boss-css/is-css-prop@1.0.3`. The classifier's Node and default exports use a
generated set of CSS property accessors. The browser export checks an element's native style
object. Both reserve WebKit-prefixed names. Never import the set from the browser entry.
JSDOM 31.2.0 is a development dependency of the classifier. Keep it aligned with the root lock.
The root package still uses its own JSDOM 28.1.0 for unrelated tools.

To verify a clean build without publishing, run these commands from the repository root.
The repository's `.nvmrc` selects Node 26.15.0. With nvm loaded, use `nvm install` once if needed.
Changing a global default is unnecessary.

```sh
nvm use
npm ci
(cd src/packages/is-css-prop && npm ci && npm pack && npm test)
npm run setup:devtools-app
npm run build
npm pack --dry-run --ignore-scripts
```

The classifier's prepack and Boss's prebuild:core regenerate `src/packages/is-css-prop/properties.js`
from a JSDOM element. Check in the sorted output with generator changes. Inspect the diff after
a JSDOM upgrade for newly recognized native attribute names. The published classifier includes
the generated file and has no runtime dependencies. Verify both the browser and the server
exports in a consumer with dev dependencies omitted. For local Boss tests install the root tarball
with an override for the classifier tarball. Verify optional selector values, animated fallbacks and
named containers with generated CSS before hydration and with runtime CSS after hydration.
Classifier 1.0.3 is available and is the required dependency of released Boss 0.0.30 and 0.0.31.

For native attribute changes, verify the generated `index.d.ts` in a consumer, not only helper types in source. Cover
intrinsic tags, both polymorphic forms, required custom-component props and invalid attributes. Test SSR/hydration with
native image dimensions independent of computed CSS, native `translate`, dialog `open`, event handlers and collision
precedence. Check SVG path commands separately from CSS path values, and verify text and tspan positions after
hydration and updates. Compiled dynamic path data defers routing to the runtime. Cover `compile.spread: true` with an explicit top-level dynamic `attrs` bag; ordinary opaque spreads retain the
existing DOM-ready contract and must not hide a bag. Runtime paths process the merged JSX props normally. Browser checks must use an explicitly headless launch when required by the consuming repository.

## Checkpoint matching published source

After the maintainer publishes, verify the public npm metadata and tarball integrity,
then compare the shipped modules with the prepared source build. Source commits do
not authorize another publication, tags or deployment. When the user requests a
source-only main checkpoint without workflow execution, use `[skip ci]`; inspect
all workflow event triggers first and never dispatch a workflow manually.
Preserve unrelated generated outputs and user edits outside the checkpoint.

## SSR collector changes and release checks

The optional `boss-css/ssr` entry starts in 0.0.32. Keep its Node async-context
implementation separate from ordinary browser imports and retain the explicit
browser rejection export. Test the public ESM and CJS entries from a packed
consumer, including actual React output, concurrent/nested calls, Suspense,
repeated requests, inactive root bookkeeping, globals and CSS raw-text safety.
Await the complete render inside collection; no framework adapter belongs in the
library. Keep request cancellation in the consumer.

For release readiness, run the focused SSR/runtime tests and the complete suite,
build core and devtools, then inspect an `--ignore-scripts` package dry-run and
actual archive. Verify all export/type targets, browser isolation and generated
AI guidance in the archive. Never use `pub`, `prepublishOnly` or publication as a
way to inspect a candidate. A release archive prepared before a feature was added
is stale: retain it separately, rebuild the candidate and record the new digest.
Package publication, tags and release workflows remain maintainer operations.

## Documentation placement guide

Use the right doc to avoid fragmentation:
- `docs/AI_OVERVIEW.md`: stable orientation and entry points.
- `docs/AI_ARCHITECTURE.md`: runtime and plugin dataflow.
- `docs/AI_WORKFLOWS.md`: contributor change recipes and checklists.
- Task-specific docs (`docs/COMPILE.md`, `docs/INIT.md`, etc.): user-facing command details.

If a new topic does not fit any existing doc, add a focused doc and link it from `docs/AI_OVERVIEW.md`.
