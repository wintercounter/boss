---
title: Composition and Variants
---

Use `cx`, `cv`, `scv`, and `sv` for reusable class and style patterns.

## `cx` for conditional class tokens

```ts
const className = $$.cx('display:flex gap:12', isActive && 'color:blue', isMuted && 'opacity:0.6')
```

## `cv` for variant classes

```ts
import { cv } from 'boss-css/variants'

const button = cv({
    base: 'display:inline-flex align-items:center',
    variants: {
        tone: {
            primary: 'color:white background:blue',
            subtle: 'color:blue background:transparent',
        },
    },
    defaultVariants: { tone: 'primary' },
})

button({ tone: 'subtle' })
```

## `scv` for slot variants

```ts
import { scv } from 'boss-css/variants'

const card = scv({
    slots: ['root', 'title', 'body'],
    base: {
        root: 'border:1_solid border-color:gray-200',
        title: 'font-weight:600',
        body: 'color:gray-600',
    },
})
```

## `sv` for style objects

```ts
import { sv } from 'boss-css/variants'

const panel = sv({
    base: { padding: 12, borderRadius: 10 },
    variants: { tone: { primary: { backgroundColor: 'blue', color: 'white' } } },
})
```

Style variants also accept native Boss contexts and custom plugin properties. Keep their definitions marked for static
extraction and spread the returned property map onto Boss JSX:

```tsx
const panel = $$.sv({
  base: $$.$({ padding: 12, child: { '& h2': { fontWeight: 'medium' } } }),
  variants: {
    tone: { primary: $$.$({ hover: { backgroundColor: 'primary' } }) },
  },
})

<$$.section {...panel({ tone: 'primary' })}>Content</$$.section>
```

## Caller styles override component defaults

A styled component should forward its normal props to its Boss root:

```tsx
function Button(props) {
    return <$$.button backgroundColor="blue" fontSize={14} {...props} />
}

;<$$ as={Button} backgroundColor="tomato" fontSize={20} />
```

The caller's tomato background and 20px font win. Boss applies forwarded `style` and `className` after resolving the
inner defaults. This also applies to the same property inside matching pseudo, child-selector and query contexts; other
defaults remain intact. Inline-first and classname-first work in extracted and runtime modes, including function values
where the strategy supports them. Classic runtime composes the forwarded Boss authoring data before generating its
hashed class. Its metadata follows the ordinary `style` object through wrappers; forward that object unchanged to keep
classic composition intact.

This works across multiple forwarding components. Native state, children, refs, events and opaque component props are
still forwarded normally. Explicit incoming `style` and conflicting Boss `className` tokens also override a root's Boss
props. Arbitrary external CSS, mismatched selector specificity, explicit `!important` rules and different query
conditions still follow the CSS cascade. Components that drop or replace incoming props cannot receive these overrides.
