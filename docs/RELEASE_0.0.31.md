# Verified Boss CSS 0.0.31 release

The maintainer published 0.0.31. Public npm metadata and its SHA-512/SHA-1-bound
tarball were verified: all 542 shipped files match this checkout's package files.
The final per-API reverse index and Fontsource fixes are present. A fresh isolated
Node 26.15.0 core build from the current source reproduced all 412 core output
files byte-for-byte against the published package. All 743 tests pass again.
The classifier remains the published `@boss-css/is-css-prop@1.0.3`.

Published payload SHA-256:
`0b167a2ca44acef2d01d8c66378fd5710cb591eb55a615c68576a09e205e60e3`.

The matching source checkpoint uses `[skip ci]` so pushing main does not start
automatic CI/release checks. No publication, tag, workflow dispatch or deployment
is part of that checkpoint. The local regenerated devtools `.bo$$/index.d.ts`
contains unrelated CSS catalog churn, is not shipped in npm, and is preserved
untouched outside the source checkpoint.

## Verification

Using Node 26.15.0 from `.nvmrc`:

```sh
npm test -- --run
npm run build
npm pack --ignore-scripts
```

All 743 tests and the core/devtools build passed. Existing Rspack bundle-size
warnings remain. Verification did not run a release lifecycle or publishing command.

The packed candidate was installed in a clean, offline Prups export at 5788e77,
without linking packages or modifying its main checkout. Native generation used
DM Sans and DM Serif Display 5.3.1 files, served by an offline build-time fixture.
Both font orders and both latin/latin-ext orders passed cold generation, fully
offline warm generation, old-cache repair and fully offline repaired generation
(16 generation runs). Cold runs read 14 distinct URLs; warm runs read none. Old
caches needed only the two missing unicode.json files, retaining all original
CSS/font bytes. Generated ranges match the packages' aggregate 400.css exactly.
Four explicitly headless production browser runs loaded four local woff2 files,
without remote CSS/fonts. Individual A, Ā, QW and café metrics matched in all
orders. The final indexed package repeated the four fully offline native
generation/browser orders successfully; 168 isolated Prups renderer/SSR tests
also pass.
DM Serif Display showed a 0.128px kerning difference for a mixed-subset
string when subset order reversed; glyph coverage and individual metrics match.

Optional metadata remains optional: packages without usable unicode.json retain
their prior CSS. This patch does not invent ranges or add a runtime metadata
request. A first offline boot of an old cache cannot repair missing metadata;
a subsequently populated cache can. Multi-subset CDN delivery now performs
build-time CSS/metadata reads and emits absolute CDN font URLs; single-subset
CDN imports and variable-font behavior are unchanged.

## Indexed lookup and mutation contract

The configured browser/runtime-only hot path builds one ordered reverse Map per
API in `onInit`, from the existing serialized `tokenPropGroups` payload. Lookup
normalizes the requested names and reads that Map; no group/alias scan occurs.
No arbitrary property results are cached, and API indexes are weakly held.
Index construction does not use the global configured-name normalization cache,
so HMR/API churn cannot retain old scoped aliases there.

The public server map and no-config browser path remain live, including direct
Map, Set and array mutations (also native prototype method calls). No mutation
proxies or wrappers were added. Configured browser APIs use their own serialized
configuration: direct global mutations do not override it. Re-run `onInit` after
changing that API's groups. Explicit `setTokenPropGroups` resets invalidate all
existing scoped indexes to live fallback until each API reinitializes. Ordinary
API initialization never calls that setter or invalidates other APIs.

Build-time reverse serialization was considered: it would duplicate the forward
alias payload or change the generated configuration format. Building from the
existing payload once at initialization preserves that format and keeps the
public mutable server path unchanged.

## Performance and size

A fresh rotating-order Node 26 microbenchmark (seven rounds, 200,000 property
pairs) measured medians **331ms published / 197ms single-scan / 77.7ms indexed**,
including the same candidate deduplication and raw fallbacks. Initialization of
1,000 APIs per round measured medians **0.0018ms/API** for the prior copying init
and **0.0153ms/API** for index construction (11 groups, 84 aliases). This startup
cost happens once per API/reinitialization, not on each property lookup.

The same built Prups 5788e77 workload (20 Name/Avatar selections, ten posts) was
repeated sequentially with published Boss, the preserved single-scan candidate,
and the indexed candidate. Shared-map scan sampled self time was **371.1ms /
135.2ms / no samples**; the indexed lookup helper used **15.0ms** sampled self
time and canonical string normalization used **47.9ms** separately. Earlier
profiles measured 345.6ms / 179.0ms for the first two versions; they were not an
index. Total selections measured **2444 / 2338 / 2162ms**, median selection frame
**98.7 / 90.6 / 85.9ms**. These are one fresh controlled browser pass per variant,
not a statistical end-to-end speed guarantee. Other render/layout/GC costs
remain. Public query and image/post mutation counts remained zero; focus/value
were retained while typing.

The consuming JS chunk is **4,156,190 bytes raw / 953,784 gzip**, versus published
**4,155,716 / 953,593**: **+474 raw / +191 gzip**. Relative to the single-scan
candidate the change is +433 raw / +176 gzip. Combined package ESM token
browser/runtime-only/shared propMap grows by 2,354 raw / 781 gzip versus
published, before consumer tree shaking. Fontsource server remains unchanged
from the verified candidate (+3022 raw / +781 gzip versus published), build-time
only. The original source candidate and tarball are backed up outside the repo.
