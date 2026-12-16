---
title: Collecting runtime CSS during SSR
---

Available from Boss CSS 0.0.32. Boss can optionally collect runtime-generated
rules while rendering on the server.
This covers conditional rules that were not present in build output, and full
`runtime.only` configurations. Existing generated stylesheets remain useful; no
registry or comparison against static CSS is required.

## Server-only API

```tsx
import { withBossSSR } from 'boss-css/ssr'
import { renderToReadableStream } from 'react-dom/server'

const { result: html, css } = await withBossSSR(async () => {
  const stream = await renderToReadableStream(<App />)
  await stream.allReady
  return new Response(stream).text()
})
```

The return type is `{ result: T, css: string }`. Synchronous callbacks also work;
`withBossSSR` always returns a Promise. The API uses `AsyncLocalStorage` from
`node:async_hooks` and requires a supporting server runtime such as Node or Bun.
The `boss-css/ssr` browser target deliberately has no collector export and
rejects loading the server-only entry. Normal
browser runtime imports do not import `async_hooks` or allocate request state.

Await the entire render, including Suspense, **inside** the callback. Returning
a live stream immediately ends collection too early. Rendering and then invoking
the helper afterward cannot recover those earlier rules. Lazy component loading
can happen inside this scope without rebuilding the host stylesheet.

Put `css` in a `<style>` element in the document head before the rendered content
can paint. For React document construction, use
`<style dangerouslySetInnerHTML={{ __html: css }} />`; preserve your application's
CSP nonce where required. For an HTML response, insert the same CSS in a normal
style element. The library returns strings and does not rewrite a document head,
transform HTML, or choose a framework integration for you.

Use a normal style element or an application-owned marker such as
`data-boss-ssr`. **Do not** use `data-boss-runtime`, `data-boss-runtime-at` or
`data-boss-globals`; those identify sheets owned by the browser runtime. On
hydration the browser may insert duplicate rules into its own sheets. This is
intentional and does not require sharing a static registry with the server.

## Scope and ordering

Each call owns its own rule collection. Overlapping async requests, nested scopes
and later renders do not share collected CSS. Rules rendered without this opt-in
are not recorded, and do not suppress a later request's collection. Render with
one compatible Boss runtime configuration; this helper does not isolate mutable
runtime configuration or make it safe to reconfigure Boss during concurrent work.

Within a request, duplicate runtime rule keys retain their first encounter, just
as the browser runtime does. Rules already present in an external stylesheet may
still be repeated. Base rules precede conditional rules, and conditional rules
use the browser's existing query ordering, with encounter order preserved for
equal ordering groups. This also keeps overlapping query cascades consistent
when a later browser render introduces another rule.

The returned CSS guards actual HTML `</style>` raw-text terminators using CSS
escaping. Ordinary `<` comparisons in range queries are preserved. This protects
style-element serialization; it is **not** sanitization of untrusted CSS, URLs or
executable components. Validate authored inputs and trust boundaries separately.

## Reset, tokens and other globals

`runtime.globals: 'file'` continues to work normally: load the generated global
stylesheet before first paint. The collector does not need to duplicate it.

With `runtime.globals: 'inline'`, generated modules normally call `applyGlobals`
when imported. If that happens inside an active collection, its global CSS is
captured. If it happened before the request, it is not replayed automatically.
No process-wide CSS payload registry is retained across unrelated tenants.

You may supply the document's own global CSS explicitly on every call:

```ts
const { result, css } = await withBossSSR(renderDocument, {
  globals: documentGlobalCSS,
})
```

This explicit CSS is placed before the collected component rules. Supply the
correct reset/token/font declarations for that document, or keep the existing
`globals: 'file'` path. Do not rely on the first cold request importing a runtime
module to make later warm requests complete. Root declarations produced during
the render are also request-local and are collected again for later requests.

## Cost and limits

Without opt-in, no server collection buffer is allocated. Existing token
bookkeeping remains unchanged. The browser continues to use
its normal CSSOM insertion and deduplication; its normal graph has no mandatory
server dependencies. Opting in adds request-local rule storage, duplicate checks,
conditional-rule ordering and final serialization. The work scales with the
rules actually rendered; it does not scan a static stylesheet or all registered
components. Existing hybrid and runtime-only configurations remain supported.

The helper does not implement a render timeout or abort arbitrary component
execution. Keep your framework's request cancellation, public-read budgets and
error handling. It also does not collect ordinary inline declarations as rules:
those already live on the rendered element.
