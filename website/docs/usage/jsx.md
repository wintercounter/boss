---
title: JSX Usage
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

Boss CSS exposes a `$$` proxy that lets you use CSS props directly in JSX.

Qwik note: refs must be Signals. Pass `ref` as a prop (for example `ref={mySignal}`); Boss does not forward a React-style ref argument for Qwik. `$$` elements also participate in Qwik’s click-to-source inspector in dev.

## Basic usage

```tsx
<$$ display="flex" gap={12} alignItems="center">
  Flex row
</$$>
```

```tsx
<$$.a href="https://example.com" fontSize={12}>
  Link with CSS props
</$$.a>
```

`$$.a`, `$$.img`, and other DOM tags are all supported through the proxy.

Non-CSS props (for example `to`, `data-*`, `aria-*`) are forwarded to the rendered element/component.

WebKit-prefixed properties such as `WebkitTextFillColor`, `webkitTextFillColor`, and `-webkit-text-fill-color` are CSS props
on both the server and in the browser, even when the engine does not expose the name on its native `style` object.
Camel-case names need an uppercase letter after `Webkit` or `webkit`; dashed names need a suffix after `-webkit-`.

For other names, the browser checks the native `style` object. The server uses a set generated from
JSDOM 31.2.0 at build time, including camel-case and dashed names and the `cssFloat` alias.
The server excludes methods, internal fields and CSSOM metadata such as `length`, `parentRule` and
`cssText`, even when these exist on browser style objects. Property support can vary between browser
versions and the server. Boss keeps `src` and `size` as native props even when a style object exposes them.
Classification does not add browser support for a property or change React's normal style-name requirements.

When a prop name exists both as a native element prop and a Boss pseudo prop (for example `disabled` on `button`), both
forms are accepted:

```tsx
<$$.button disabled={isLoading} />
<$$.button disabled={{ opacity: 0.5 }} />
```

## SVG path and text data

On `$$.path`, raw SVG path commands beginning with `M` or `m` use the native `d` attribute.
CSS values such as `path(...)` and `none` stay in the style channel. With a dynamic `d` expression,
the compiler retains the runtime component to distinguish these values after evaluation.
Use `attrs={{ d: data }}` when the value is always native path data. On `$$.text` and `$$.tspan`,
`x` and `y` remain native coordinates, including lists of positions.

```tsx
<$$.svg viewBox="0 0 100 100">
  <$$.path d="M1 1L20 20" stroke="currentColor" />
  <$$.text x="35%" y="80%">Hello</$$.text>
</$$.svg>
```

## Native attributes with `attrs`

Top-level CSS property names always style the element. Use `attrs` when an HTML attribute has the same name as a CSS property,
so the browser receives the native attribute independently of the style:

```tsx
<$$.img
  src="/portrait.jpg"
  alt="Portrait"
  width={160}
  height={120}
  attrs={{ width: 640, height: 480 }}
/>
<$$.div translate="0 10px" attrs={{ translate: 'no' }}>Keep this text unchanged</$$.div>
```

The image has CSS dimensions of 160 by 120 pixels and native `width="640" height="480"` attributes. The second example
sets the CSS `translate` property and the HTML translation hint separately. `attrs` is never parsed as CSS, so it does
not generate styles or classes. Ordinary attributes and handlers remain ordinary props. This includes `src`, input
`size`, and audio/video `volume`, even where a CSSOM implementation exposes an unrelated descriptor or obsolete CSS name:

```tsx
<$$.a href="/about" aria-label="About" onClick={handleClick}>About</$$.a>
<$$.dialog open attrs={{ 'aria-label': 'Preferences' }}>Preferences</$$.dialog>
```

`attrs` takes precedence when a native prop is supplied both ways, regardless of JSX spread order. This includes an
explicit `undefined` member, just like object spread. A `null` or `undefined` bag acts as an empty bag. CSS props with the
same name stay independent; `attrs={{ width: 640 }}` does not replace top-level CSS `width={160}`.

The bag is applied after generated props. Native `style` or `className` inside `attrs` therefore replaces the generated
value instead of merging it. Keep styling in top-level Boss props when you want normal composition.

The generated types infer `attrs` from the selected intrinsic tag. Regenerate your Boss runtime and types after upgrading.
Existing top-level CSS props keep their meaning; move intended native dimensions or other CSS-colliding attributes into
`attrs`.

## Polymorphic `as`

```tsx
<$$ as="button" padding={12} borderRadius={10}>
  Button via `as`
</$$>
<$$ as="img" width={160} attrs={{ src: '/portrait.jpg', alt: 'Portrait', width: 640, height: 480 }} />
<$$.div as="button" attrs={{ type: 'submit', disabled: true }}>Save</$$.div>
```

Selecting `as` changes the allowed native attributes, including those inside `attrs`. CSS remains at the top level.
Named intrinsic tags infer handler event parameters; generic polymorphic `as` calls may need an explicit annotation:

```tsx
<$$ as="input" attrs={{ onChange: (event: React.ChangeEvent<HTMLInputElement>) => handleValue(event.target.value) }} />
```

Custom component props remain at the top level; `attrs` contains native attributes. An opaque custom component defaults
to native `div` attributes because TypeScript cannot infer its eventual DOM root from a JSX element or `render` prop.
Use the generated type-only `BossAttrs` helper when you know that root:

```tsx
import $$, { type BossAttrs } from './.bo$$'
const inputAttrs: BossAttrs<'input'> = { size: 12, checked: true }
<$$ as={InputControl} requiredCustomProp="value" attrs={inputAttrs} />
```

This witness supplies type information, not runtime validation or a different rendered tag. Custom components receive
flattened native props; a custom wrapper that feeds them back through Boss must put CSS-colliding attributes into an
explicit `attrs` bag again:

```tsx
function Photo({ width, height, ...props }: React.ComponentProps<'img'>) {
  return <$$.img {...props} attrs={{ width, height }} />
}
const dimensions: BossAttrs<'img'> = { width: 640, height: 480 }
<$$ as={Photo} src="/portrait.jpg" alt="Portrait" width={160} height={120} attrs={dimensions} />
```

With `compile.spread: true`, put the native bag in an explicit top-level `attrs` prop. It may be dynamic; the compiler
emits its contents after generated props. Ordinary opaque spreads keep the existing compile-spread contract: they must
already contain DOM-ready props, and Boss does not inspect them for a hidden `attrs` bag.

```tsx
const nativeAttrs = { width: 640, height: 480 }
const domProps = { src: '/portrait.jpg', alt: 'Portrait' }
<$$.img {...domProps} width={160} height={120} attrs={nativeAttrs} />
```

Do not hide the bag in `{...props}` when opting into compile-spread. In runtime paths, Boss receives the merged JSX props
and routes their `attrs` bag normally. With `compile.spread: false`, opaque spreads continue to retain the Boss runtime.
Known Boss targets such as `as={$$.img}` or prepared components also retain the runtime to preserve defaults and attribute
routing. Raw intrinsic strings such as `as="img"` remain eligible for compilation.

## Nested props (pseudo + media)

```tsx
<$$
  color="blue"
  hover={{ color: 'purple', focus: { color: 'black' } }}
  at={{ 'mobile+': { fontStyle: 'italic' } }}
>
  Nested props
</$$>
```

With inline-first, an optional query or child value of `undefined` or `null` omits
that declaration. Zero is still a value. Both arms of an `at` conditional can
contain object literals. Keep the keys visible in source so static generation
can collect both possibilities.

```tsx
<$$.div display="grid" gap={8}
  at={{ mobile: compact ? { gap: 4 } : {} }}
  child={{ "&[data-open]": { display: fill ? "flex" : undefined } }}
/>
```

## Arbitrary selectors with `child`

Use the `child` prop to target any selector relative to the component:

```tsx
<$$
  child={{
    '&>div': { color: 'red' },
    '& .title': { fontWeight: 700 },
  }}
>
  <div className="title">Nested title</div>
</$$>
```

`&` is optional. If you omit it, the selector is treated as a descendant. You can also place `&` anywhere in the selector:

```tsx
<$$
  child={{
    '.title': { color: 'blue' },
    '.title &': { color: 'red' },
  }}
>
  <span className="title">Title</span>
</$$>
```

## Dynamic values

Functions are browser-evaluated values, so you can compute them at render time:

```tsx
<$$ textTransform={() => 'uppercase'} margin={() => [1, 2, 3]}>
  Dynamic values
</$$>
```

Notes:
- In `classname-first`, dynamic values **must** be functions (non-function dynamics are skipped).
- In `classname-first`, dynamic token values should return `$$.token.*` from the function (string tokens are not resolved).
- `inline-first`, `classname-first`, and `runtime` all provide a browser path for function values because they generate runtime files.
- `classname-only` does not support function values because it has no generated runtime.

## Custom CSS blocks (`$$.css`)

Use `$$.css` to append raw CSS to Boss CSS output.

```tsx
$$.css`
.banner { background: linear-gradient(#fff, #eee); }
`
```

```tsx
$$.css({
  ".card": {
    padding: 12,
    "&:hover": { color: "red" },
    "@media screen and (min-width: 640px)": { padding: 16 },
  },
})
```

Notes:
- Template literals must be static (no `${}` expressions).
- Object values must be static; nested objects are treated as selectors or `@` rules.
- Top-level declarations without a selector are wrapped in `:root`.
- Tokens are not resolved; use CSS variables (for example `var(--color-white)`) if needed.
- In PostCSS / build / watch flows, `$$.css` is written into generated CSS files.
- In compile temp mode, `$$.css` is mirrored into the generated CSS output under `compile.tempOutDir`.
- In `runtime.only`, `$$.css` follows `runtime.globals`:
  - `inline`: injected in the browser
  - `file`: written to `.bo$$/styles.css`
  - `none`: skipped

## Arrays and units

Arrays are joined with spaces and numbers use the configured unit (`px` by default):

```tsx
<$$ margin={[20, 0]} padding={[8, 16]}>
  Array values
</$$>
```

## Mixing className and props

<Tabs>
<TabItem value="react" label="React / Next.js">

```tsx
<$$ className="display:flex color:red" fontWeight="bold">
  ClassName + props
</$$>
```

</TabItem>
<TabItem value="solid" label="Solid">

```tsx
<$$ class="display:flex color:red" fontWeight="bold">
  Class + props
</$$>
```

</TabItem>
</Tabs>

`className` inputs use `cx` semantics, so objects/arrays/conditionals are supported.

## Style helper (`$$.style`)

`$$.style` takes Boss style objects and returns the generated props for the current strategy, so you can spread them onto any element.
It merges multiple inputs using the same deep-merge logic as `$$.merge`.

```tsx
const base = { display: "flex", gap: 12 }
const interactive = { hover: { color: "purple" } }

<div {...$$.style(base, interactive)} />
```

## No-op marker (`$$.$`)

`$$.$` returns the input unchanged at runtime and marks it for Boss parsing/compile. Use it for spreads or prepared definitions:

```tsx
const props = $$.$({ color: 'red', padding: 12 })
const className = $$.$("display:flex hover:color:red")

<div {...props} className={className} />
```

For prepared components, see [Prepared Components](/docs/usage/prepared-components).
For spread patterns and non-`$$` elements, see [Spreads and Markers](/docs/usage/spreads-and-markers).
