import { expect } from 'vitest'
import { extractCode } from './extractCode'
import { extractPropTrees } from './extractProps'
import { contextToCSSVariable, escapeCSSVariable } from '@/api/names'

test('Prups: nested render JSX stays inside its owning opening element', async () => {
    const opening = '<$$ as={Button} render={<Button size={size} variant={variant} />} padding={8} />'
    expect(extractCode(opening + '<$$ color="red" />')).toEqual([opening, '<$$ color="red" />'])
    const trees = await extractPropTrees(extractCode(opening + '<$$ color="red" />'))
    expect(trees).toHaveLength(2)
    expect(trees[0].padding.value).toBe(8)
    expect(trees[1].color.value).toBe('red')
})

test('Prups: TypeScript generics are not Boss JSX', () => {
    expect(extractCode('type Props = Omit<$$FinalProps, keyof ButtonPrimitive.Props>; <$$ padding={8} />')).toEqual(['<$$ padding={8} />'])
})

test('Prups: component render objects and disabled booleans survive the browser parser', async ({ $ }) => {
    const api = await $.createBrowserApi({ plugins: [...$.essentialsBrowser, $.prop.pseudoRuntimeOnly, $.strategy.inlineFirstBrowser] })
    const render = { $$typeof: Symbol.for('react.transitional.element'), type: 'span', props: {} }
    const output = {}
    api.trigger('onBrowserObjectStart', { input: { render, disabled: true, padding: 8 }, tag: 'div', output })
    expect(output).toMatchObject({ render, disabled: true, style: { padding: '8px' } })
})

test('Prups: grouped numeric unitless tokens keep their CSS property units', async ({ $ }) => {
    const api = await $.createServerApi({ tokens: { fontWeight: { medium: '500' }, lineHeight: { normal: '1.5' } }, emitAllTokens: true, plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
    await api.trigger('onParse', { content: '<$$ fontWeight="medium" lineHeight="normal" />' })
    expect(api.css.text).toContain('--fontWeight-medium: 500;')
    expect(api.css.text).toContain('--lineHeight-normal: 1.5;')
})

test('Prups: context variables are escaped in CSS text and raw for DOM style keys', () => {
    const contexts = ['at', '@container (max-width: 480px)']
    expect(contextToCSSVariable('padding', null, contexts)).toBe('--at-\\@container-\\(max-width\\:-480px\\)-padding')
    expect(contextToCSSVariable('padding', null, contexts, '', false)).toBe('--at-@container-(max-width:-480px)-padding')
    expect(contextToCSSVariable('padding', null, ['[&>div]'], 'x-', false)).toBe('--x-[&>div]-padding')
    // Escaping happens once; a literal backslash stays a literal backslash.
    expect(escapeCSSVariable('--a\\:b')).toBe('--a\\\\\\:b')
})

test('Prups: media and supports contexts nest without losing either condition', async ({ $ }) => {
    const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
    await api.trigger('onParse', { content: `<$$ at={{ '@media (hover: hover)': { at: { '@supports (color: color-mix(in lab, red, red))': { color: 'red', padding: 8 } } } }} />` })
    expect(api.css.text.match(/@media \(hover: hover\) \{ @supports/g)).toHaveLength(2)
})


test('Prups: emitAllTokens survives removal of the first parsed source', async ({ $ }) => {
    const api = await $.createServerApi({ tokens: { color: { tomato: 'tomato' } }, emitAllTokens: true, plugins: [...$.essentialsServer, $.strategy.classnameFirstServer] })
    await api.trigger('onParse', { path: '/first.tsx', content: '<$$ color="tomato" padding={8} />' })
    api.css.removeSource('/first.tsx')
    await api.trigger('onParse', { path: '/first.tsx', content: '<$$ padding={12} />' })
    expect(api.css.text).toContain('--color-tomato: tomato;')
})

test('JSX comments do not swallow query declarations after event handlers', () => {
    const event = `<$$.div onClick={() => {
        // Don't close the panel yet }
        /* " } > */
        action('https://example.test')
    }} />`
    const query = '<$$.div at={{ mobile: { padding: 8 } }} />'
    expect(extractCode(event + query)).toEqual([event, query])
})

test('optional query objects retain the declarations from both arms', async ({ $ }) => {
    const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
    await api.trigger('onParse', { content: `<$$ at={nested ? undefined : {
        container_prups: { mobile: active ? { gridColumn: column } : { gap: 8 } }
    }} />` })
    expect(api.css.text).toContain('@container prups')
    expect(api.css.text).toContain('grid-column: var(')
    expect(api.css.text).toContain('gap: var(')
})

test('optional children and queries do not emit classes for missing variables', async ({ $ }) => {
    const api = await $.createBrowserApi({ plugins: [...$.essentialsBrowser, $.strategy.inlineFirstBrowser] })
    const output = {}
    api.trigger('onBrowserObjectStart', { tag: 'div', output, input: {
        gap: 8, child: { '&[data-open]': { display: undefined } },
        at: { mobile: { gap: null, padding: 0 } },
    } })
    expect(output).toMatchObject({ className: 'at:mobile:padding', style: { '--at-mobile-padding': expect.anything() } })
})

test('nested named container variables agree between generated and runtime CSS', async ({ $ }) => {
    const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
    const container = '@container (max-width: 600px)'
    await api.trigger('onParse', { content: `<$$ at={{ '${container}': {
        container_prups: { 'tablet+': { gridColumn: column } }
    } }} />` })
    const variable = contextToCSSVariable('gridColumn', null, ['at', container, 'container_prups', 'tablet+'])
    expect(api.css.text).toContain(`var(${variable})`)
})

test('child animation may override its own static fallback', async ({ $ }) => {
    const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
    await api.trigger('onParse', { content: `<$$ child={{ '&[data-running] > span': {
        backgroundPosition: '0 0', animation: 'slide 2s linear infinite',
        keyframes_slide: { from: { backgroundPosition: '100% 0' }, to: { backgroundPosition: '0 0' } },
    } }} />` })
    expect(api.css.text).toContain('@keyframes slide')
    expect(api.css.text).not.toMatch(/background-position: var\([^)]+\) !important/)
})
