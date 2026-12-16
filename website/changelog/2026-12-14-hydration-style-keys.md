---
slug: boss-css-0-0-32
title: Boss CSS 0.0.32
description: Matching contextual style identifiers and optional request-scoped runtime CSS collection.
tags: [changelog]
---

Use escaped custom property identifiers in generated CSS and server style text,
and matching literal identifiers in browser style objects. Preserve contextual
styles containing punctuation through hydration and later updates.

<!-- truncate -->

Apply the same conversion to inline-first, classname-first and runtime-only
strategies, plus compiled dynamic declarations and direct style serialization.
Development React hydration compares matching server/client keys before switching
to the browser representation; custom component targets keep stable wrappers.
Production and React server builds avoid the development-only hydration hook.
Preserve ordinary names and avoid double escaping forwarded style keys.

After upgrading, regenerate the stylesheet and runtime together. Tests cover
CSS-variable key generation, runtime React hydration, custom targets, repeated
updates and compiled contextual declarations.

Add the optional server-only `boss-css/ssr` entry with `withBossSSR(render, { globals? })`.
Await a complete synchronous or async render inside its scope to receive `{ result, css }`.
Collections, root declarations and duplicate checks are request-local; conditional
ordering matches the browser. Preserve generated global files or pass explicit
document globals, and insert the returned CSS before first paint with the normal
CSP policy. The browser export rejects this server-only API without adding Node
dependencies to ordinary browser runtime imports. Existing configurations remain
supported. See [runtime CSS during SSR](/docs/recipes/ssr).

Declare PostCSS in runtime dependencies so the exported PostCSS integration does
not depend on development dependencies or incidental package-manager hoisting.
