# Boss CSS 0.0.32 published release

Public npm metadata verified on 2026-12-16 serves `boss-css@0.0.32` and records
source commit `fcc7804c80654da228366065ed996ea881736bd5`, the pushed
release-source checkpoint on `main`. The published archive is identified below. Normal source CI runs
tests and packaging checks; it contains no package-publication step.

## Changes

Match contextual custom property identifiers across generated CSS, SSR style
text, React hydration and browser style objects. Apply the same naming contract
to inline-first, classname-first, runtime-only and compiled dynamic output.
Preserve ordinary identifiers and avoid double escaping forwarded style keys.
Development React hydration temporarily compares the server representation;
custom component targets retain stable wrappers. Production and React server
builds skip the development-only hook. Consumers regenerate CSS and runtime
together after adopting the published release.

Include the optional server-only `boss-css/ssr` entry introduced in source commit
`bdc1ab4`. `withBossSSR(render, { globals? })` awaits a complete render and returns
`{ result, css }`. Runtime rules, root declarations and duplicate checks belong
to the request; conditional ordering matches the browser. The consumer inserts
CSS before first paint, preserves CSP/cancellation and supplies document globals
explicitly or loads the generated global file. Earlier imports are not replayed.
Browser imports reject the server-only API; ordinary browser imports acquire no
Node async-context dependency. No framework adapter, static registry or HTML
transformation is added.

The classifier remains the published `@boss-css/is-css-prop@1.0.3`; there is no
new helper release. SSR usage is documented in the README, website recipe and
navigation, AI architecture/workflow guidance and generated SSR skill. Blog and
changelog entries are in:

- `website/blog/2026-12-14-boss-css-0-0-32.md`
- `website/changelog/2026-12-14-hydration-style-keys.md`

## Runtime dependency correction

This release declares `postcss` as a runtime dependency because the exported
PostCSS entry's runtime graph imports it. PostCSS and its `nanoid` child are
production entries in the lockfile, so production-only installations retain them.
A strict isolated dependency forest exposed the missing declaration; a fresh
Bun install could mask it by hoisting PostCSS from another dependency. No application workaround is required.

The earlier `abb717e114b6` candidate is superseded. The corrected local archive
described below passed the consuming application's fresh Bun install and clean Vite production
build with Boss loaded from this exact archive. Only its separately authorized
Gridla development link remains in that disposable consumer; Boss is not linked.
The built application's public profile route returns HTTP 200.

## Verification

Using Node 26.15.0 from `.nvmrc`, with builds isolated from linked development
consumers:

- All **771 tests** pass across **56 files**, including SSR and generated AI
  guidance checks.
- Core, devtools and website builds pass. Existing Rspack performance-size and
  Browserslist age warnings do not prevent those builds.
- `npm pack --dry-run --ignore-scripts --json` and an actual
  `npm pack --ignore-scripts` inspect **554 files**. All package export/bin
  targets exist, including SSR ESM/CJS entry points, adjacent type declarations,
  browser rejection target, ordering helper and server bridge.
- An extracted packed consumer passes public SSR ESM/CJS imports with actual
  React rendering/runtime CSS writes, repeated collection and explicit globals.
  Public TypeScript imports compile; ordinary browser runtime bundling contains
  no Node/async-hooks dependency, and importing the SSR API for a browser is
  rejected.
- A dependency-graph regression checks that the exported PostCSS runtime graph
  declares its externals and that production lock entries retain PostCSS/nanoid.
  An AST audit of 276 shipped core modules found no other missing mandatory
  tooling dependency; selected framework adapters still require their framework.
- No environment files, private keys or unrelated generated devtools type
  catalog are shipped. Existing dirty source was included in the release scope;
  the unrelated generated catalog remains excluded and retains its original
  **8207 added / 5296 removed** line counts.

## Published registry artifact

Registry metadata: <https://registry.npmjs.org/boss-css/0.0.32>.

Tarball: <https://registry.npmjs.org/boss-css/-/boss-css-0.0.32.tgz>.

- SHA-256: `342670368aa7f7b441035e3ba413a42097803aa2319330697e80359c7ad0b2ee`.
- Registry SHA-1: `a7540208bde12962430f902f8e85467afef0bb92`.
- Registry integrity: `sha512-iR2h+8N7M5hwSOnLo2C2cyJgS5whzSf49MiKQoHXGegZRJyeXTHWJXGVv7p+Vxp7B4fCp6C1QZx/Tkw3Kiomlg==`.
- Contents: **554 files**.

The installed registry package in Prups was compared against all 554 archive
files: no missing files or byte differences. The real Prups development server
and clean production build both pass explicit-headless SSR/hydration checks:
the public profile delivers 73 collected head CSS rules and 10 posts before
JavaScript, retains its DOM/text/computed styling after hydration, and reports
no browser exceptions or hydration warnings. The ordinary homepage remains
unchanged and passes the same DOM/styling checks.

## Comparison with the locally tested archive

The corrected local archive was
`/tmp/prups-release-artifacts/boss-css-0.0.32.tgz`, with SHA-256
`6340615d5228f8ff080f82495c6afdd0b4cf8f4836dfb484b7723ccab8141c91`.
It is a preparation artifact, not the registry archive identified above.

Both archives contain the same 554 paths. Only
`dist/devtools-app/index.mjs` differs. All core JavaScript, runtime SSR entries,
server bridge, browser rejection entry and generated type declarations are
byte-identical. The devtools bundle's parsed JavaScript AST is identical after
normalizing its 38 bundler module IDs, 51 corresponding lexical require-call
references and source locations. No functional difference was found.

Earlier local archives with digest prefixes `abb717e114b6` (before the PostCSS
runtime-dependency correction) and `c4919b944d44` (before SSR) are superseded
preparation artifacts. The registry release and integrity above are the
consumer verification targets.
