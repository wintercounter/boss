---
slug: boss-css-0-0-31
title: Boss CSS 0.0.31
description: Indexed browser token lookup and reliable Fontsource subset ranges.
tags: [changelog]
---

Browser and runtime-only token shorthand resolution now uses a per-API reverse index for serialized property groups.
Repeated lookups no longer scan every group. Group priority, raw-name fallbacks and custom normalizers are preserved;
reinitialization rebuilds only the affected API's index.

<!-- truncate -->

Static Fontsource subset styles now gain their package version's known Unicode ranges when the source CSS omits them.
Existing ranges stay intact. Local generation applies this after reading cached CSS, so older font caches can be reused
without downloading their CSS or font binaries again. Successful metadata is retained beside the local font files for
subsequent offline generation.

CDN configurations with multiple static subsets emit ranged `@font-face` rules at build time, with absolute CDN font
URLs, instead of importing range-less subset stylesheets at runtime. Default single-subset CDN imports remain unchanged.
Default subset, weight and style selection, variable font behavior and token declarations are preserved. Unknown or
unavailable range metadata keeps the previous source behavior rather than fabricating a Unicode range.

The public server map and no-config browser path still observe direct Map/Set/array mutations without proxies.
Configured browser APIs use their own serialized groups; global direct mutations do not override that configuration.
Explicit `setTokenPropGroups` calls invalidate scoped indexes to live fallback until their next `onInit`. Unknown
property lookups cannot grow the index.
