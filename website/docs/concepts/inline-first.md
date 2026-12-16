---
title: Inline-first Strategy
---

## 1) What this strategy is

`inline-first` is the default JSX-oriented strategy. It keeps as much base styling as possible on the element and emits CSS rules only where selectors or shared rules are needed.

## 2) What you author

Use this strategy when your main authoring input is `$$` JSX props.

You can also keep the classname parser enabled for static `className` / `class` tokens elsewhere in the app, but the core `inline-first` path is JSX authoring.

## 3) What files are generated

In build/watch/PostCSS flows, `inline-first` typically generates:

- `.bo$$/index.js`
- `.bo$$/index.d.ts`
- `.bo$$/styles.css`
- optional `*.boss.css` boundary files

If you later use compile, it follows this strategy and can rewrite supported JSX into plain elements. Compile is separate from the strategy itself.

## 4) What lands in CSS

- Nested selectors such as `hover`, `focus`, `child`, and `at`
- Token declarations and any global CSS from plugins
- Static className token rules if the classname parser is enabled

Base props like `display`, `gap`, or `backgroundColor` usually stay inline instead of becoming standalone class rules.

## 5) What runs in the browser

The generated runtime in `.bo$$/index.js` handles `$$` JSX at render time.

Typical browser work:

- turn JSX props into DOM props
- attach inline styles for base values
- attach CSS variables for nested contexts
- evaluate browser-evaluated values such as function props when present

### Context variable names

Nested context variables keep readable names. Punctuation is escaped with normal CSS backslash escapes
only where the name is CSS text: generated and runtime-injected rules (including keyframes), server-rendered
style attributes, and string styles. Client style objects use the raw name, because the browser stores
`style.setProperty` names literally.

```tsx
<$$ at={{ 'mobile+': { color: tone } }} />
// CSS:            .at\:mobile\+\:color { color: var(--at-mobile\+-color) }
// Server markup:  style="--at-mobile\+-color:red"
// Client style:   { '--at-mobile+-color': 'red' }
```

With React, development hydration briefly renders the escaped spelling so React's style comparison matches
the server markup, then rerenders with raw keys. Production uses raw keys on the client from the first render.

This covers `$$` host elements and custom `as` components (for example `as={ButtonPrimitive}`): in development a
custom target renders inside a small, stable wrapper that applies the same step and forwards every prop,
including `ref` and `children`. Production renders the custom target directly. A name escaped this way is not
escaped again when the custom component forwards its style into another `$$` element.

Limits: spreading `$$.style()` or `$$.$()` output onto a plain element can show a development hydration warning
for punctuated names. React Server Components render the
escaped spelling only, so a client update of such an element keeps the server value.

## 6) Constraints / caveats

- Nested contexts still need CSS output, so this is not “inline only”.
- Function values still need a generated runtime path.
- Compile currently supports JSX with `inline-first`, but compile is optional and not a requirement for using this strategy.

## 7) When to choose it

Choose `inline-first` when:

- you want the default Boss setup
- you prefer small stylesheet output
- your team likes JSX props as the main authoring surface
- most values are static or simple enough to stay on the element
