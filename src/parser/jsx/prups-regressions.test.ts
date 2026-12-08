import { expect } from 'vitest'
import { extractCode } from './extractCode'
import { extractPropTrees } from './extractProps'
import { contextToCSSVariable } from '@/api/names'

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

test('Prups: context variables use names shared by CSSOM and CSS source', () => {
    const name = contextToCSSVariable('padding', null, ['at', '@container (max-width: 480px)'])
    expect(name).toMatch(/^--[a-zA-Z0-9_-]+$/)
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
