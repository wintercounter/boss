# Prepared Boss CSS 0.0.32 release

This is a local, unpublished candidate. The maintainer alone publishes it.
Public npm metadata checked on 2026-12-16 reports latest `0.0.31` and returns
404 for `0.0.32`. Preparation did not publish a package, create a tag, inspect
credentials, log in or deploy anything. Normal source CI checks tests and a
packaging dry-run; it contains no package-publication step.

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

## Packaging follow-up

Declare `postcss` as a runtime dependency because the exported PostCSS entry's
runtime graph imports it. Promote PostCSS and its `nanoid` child in the lockfile
so production-only installations retain them. A strict isolated dependency
forest exposed the missing declaration; a fresh Bun install could mask it by
hoisting PostCSS from another dependency. No application workaround is required.

The earlier `abb717e114b6` candidate is superseded. The corrected archive below
passes the consuming application's fresh Bun install and clean Vite production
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

## Verified archive

The refreshed verified tarball, including SSR and the declared PostCSS runtime dependency, is:

`/tmp/prups-release-artifacts/boss-css-0.0.32.tgz`

SHA-256: `6340615d5228f8ff080f82495c6afdd0b4cf8f4836dfb484b7723ccab8141c91`.

The superseded SSR candidate was retained as
`/tmp/prups-release-artifacts/boss-css-0.0.32-before-postcss-abb717e114b6.tgz`.
Do not publish that archive.

The older pre-SSR candidate was retained separately as
`/tmp/prups-release-artifacts/boss-css-0.0.32-before-ssr-c4919b944d44.tgz`.
Its old digest starts `c4919b944d44`; it is not the verified release candidate.

The maintainer can publish the exact verified payload with:

```sh
npm publish /tmp/prups-release-artifacts/boss-css-0.0.32.tgz --access public
```

That command has not been run during preparation. Publishing from the repository
root instead invokes the existing prepublish lifecycle and rebuilds the payload;
the tarball command avoids changing the verified bytes. Do not use `pub` or
`prepublishOnly` to inspect a candidate. Safe local package inspection uses
`npm pack --ignore-scripts`, with an optional `--dry-run`.
