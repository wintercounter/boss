import { describe, expect } from 'vitest'
import { transformSync } from '@swc/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformSource } from '@/compile/transform'
import { proxy as $$ } from '@/runtime'

const evaluateCompiled = (code: string, values: Record<string, unknown> = {}) => {
    const js = transformSync(code, { jsc: { parser: { syntax: 'typescript', tsx: true },
        transform: { react: { runtime: 'classic', pragma: 'createElement' } } } }).code
    return new Function('createElement', ...Object.keys(values), `${js};return Example();`)(createElement, ...Object.values(values))
}

const renderCompiled = (code: string, values: Record<string, unknown> = {}) => renderToStaticMarkup(evaluateCompiled(code, values))

describe('compiled native attrs', () => {
    test.for(['inline-first', 'classname-first'])('%s keeps CSS/native collision channels in SSR', async (strategy, { $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer,
            strategy === 'inline-first' ? $.strategy.inlineFirstServer : $.strategy.classnameFirstServer] })
        const { code, replacedElements } = await transformSource(`const Example = () => <$$.img attrs={{ width: 640, height: 480, translate: 'no', title: 'native' }} title="ordinary" width={80} height={60} src="avatar.png" translate="-50% -50%" />`,
            { api, filename: 'attrs.tsx', compile: { spread: true } })
        expect(replacedElements).toBe(1)
        const html = renderCompiled(code)
        expect(html).toContain('width="640"')
        expect(html).toContain('height="480"')
        expect(html).toContain('translate="no"')
        expect(html).toContain('title="native"')
        expect(html).toContain('src="avatar.png"')
        expect(html).not.toContain('attrs=')
        expect(api.css.text).not.toContain('attrs')
        if (strategy === 'inline-first') {
            expect(html).toContain('width:80px')
            expect(html).toContain('height:60px')
            expect(html).toContain('translate:-50% -50%')
        } else {
            expect(html).toContain('width:80')
            expect(html).toContain('translate:-50%_-50%')
        }
    })

    test.for(['inline-first', 'classname-first'])('%s keeps SVG path data and text coordinates native', async (strategy, { $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer,
            strategy === 'inline-first' ? $.strategy.inlineFirstServer : $.strategy.classnameFirstServer] })
        const { code } = await transformSource(`$$.Mark = $$.$({ as: 'path', d: 'm.5 -1z' })
            const Example = () => <svg><$$.Mark /><$$.path d="M1 1L20 20" />
                <$$.text x="35%" y="80%"><$$.tspan x="5 10" y={7}>Hello</$$.tspan></$$.text></svg>`,
            { api, filename: 'attrs.tsx', compile: {} })
        const html = renderCompiled(code)
        expect(html).toContain('d="m.5 -1z"')
        expect(html).toContain('d="M1 1L20 20"')
        expect(html).toContain('x="35%" y="80%"')
        expect(html).toContain('x="5 10" y="7"')
    })

    test('resolves dynamic path data at runtime and preserves explicit CSS paths', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code, replacedElements } = await transformSource(`import $$ from './.bo$$'; const Example = () => <$$.path d={value} />`,
            { api, filename: 'attrs.tsx', compile: { spread: true } })
        expect(replacedElements).toBe(0)
        expect(code).toContain('import $$')
        await $.createBrowserApi({ runtimeApi: { createElement },
            plugins: [...$.essentialsBrowser, $.strategy.inlineFirstBrowser] })
        const render = (value: string) => renderCompiled(code.replace(/^import[^;]+;\s*/, ''), { $$, value })
        expect(render('M1 1L20 20')).toContain('d="M1 1L20 20"')
        expect(render('path("M0 0Z")')).toContain('style="d:path(')
    })

    test('supports dynamic native bags and dynamic intrinsic targets with ordinary spreads', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code } = await transformSource(`const Example = () => <$$ as={target} {...props} width={80} attrs={nativeAttrs} />`,
            { api, filename: 'attrs.tsx', compile: { spread: true } })
        const html = renderCompiled(code, { props: { title: 'spread' }, target: 'img', nativeAttrs: { width: 640, alt: 'Photo' } })
        expect(html).toContain('width="640"')
        expect(html).toContain('width:80px')
        expect(html).toContain('alt="Photo"')
        expect(renderCompiled(code, { props: {}, target: 'img', nativeAttrs: null })).not.toContain('attrs=')
    })

    test('compiles prepared defaults and replacement attrs without CSS leakage', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code } = await transformSource(`$$.Picture = $$.$({ as: 'img', width: 80, attrs: { width: 640, title: 'prepared' } }); const Example = () => <$$.Picture attrs={{ height: 480 }} />`,
            { api, filename: 'attrs.tsx', compile: {} })
        const html = renderCompiled(code)
        expect(html).toContain('height="480"')
        expect(html).toContain('width:80px')
        expect(html).not.toContain('width="640"')
        expect(html).not.toContain('title="prepared"')
    })

    test('retains routing for known Boss polymorphic targets', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code, replacedElements } = await transformSource(`const Example = () => <$$ as={$$.img} width={80} attrs={{ width: 640 }} />`,
            { api, filename: 'attrs.tsx', compile: {} })
        expect(replacedElements).toBe(0)
        expect(code).toContain('<$$ as={$$.img}')
    })

    test('compiles ordinary nested spreads with an explicit dynamic native bag', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code, replacedElements } = await transformSource(`import $$ from 'boss-css'; const Example = () => <$$.img title="first" {...{ ...props }} alt="after" attrs={imageAttrs} width={80} />`,
            { api, filename: 'attrs.tsx', compile: { spread: true } })
        expect(replacedElements).toBe(1)
        expect(code).not.toContain('import $$')
        expect(code).not.toContain('<$$.img')
        const html = renderCompiled(code, { props: { title: 'spread', alt: 'before', src: 'avatar.png' },
            imageAttrs: { width: 640, height: 480, alt: 'native' } })
        expect(html).toContain('title="spread"')
        expect(html).toContain('alt="native"')
        expect(html).toContain('src="avatar.png"')
        expect(html).toContain('width="640"')
        expect(html).toContain('height="480"')
        expect(html).toContain('width:80px')
        expect(html).not.toContain('attrs=')
    })

    test('keeps native prop and ordinary spread ordering while explicit attrs wins', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code } = await transformSource(`const Example = () => <$$.img attrs={{ title: 'native' }} alt="first" {...first} title="middle" {...second} src="last.png" />`,
            { api, filename: 'attrs.tsx', compile: { spread: true } })
        const html = renderCompiled(code, { first: { alt: 'spread', title: 'first', src: 'first.png' },
            second: { title: 'second', src: 'second.png' } })
        expect(html).toContain('alt="spread"')
        expect(html).toContain('title="native"')
        expect(html).toContain('src="last.png"')
    })

    test('does not inspect or flatten native bags hidden in compiled spreads', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code, replacedElements } = await transformSource(`const Example = () => <$$.img {...props} />`,
            { api, filename: 'attrs.tsx', compile: { spread: true } })
        expect(replacedElements).toBe(1)
        const hidden = { width: 640 }
        const element = evaluateCompiled(code, { props: { attrs: hidden, src: 'avatar.png' } })
        expect(element.type).toBe('img')
        expect(element.props.attrs).toBe(hidden)
        expect(element.props.width).toBeUndefined()
        expect(element.props.src).toBe('avatar.png')
    })

    test('retains runtime routing for merged native bags when spread compilation is disabled', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code, replacedElements } = await transformSource(`import $$ from './.bo$$'; const Example = () => <$$.img {...{ ...props }} width={80} />`,
            { api, filename: 'attrs.tsx', compile: { spread: false } })
        expect(replacedElements).toBe(0)
        expect(code).toContain('import $$')
        expect(code).toContain('<$$.img')
        await $.createBrowserApi({ runtimeApi: { createElement },
            plugins: [...$.essentialsBrowser, $.strategy.inlineFirstBrowser] })
        const html = renderCompiled(code.replace(/^import[^;]+;\s*/, ''), {
            $$, props: { src: 'avatar.png', attrs: { width: 640, height: 480 } },
        })
        expect(html).toContain('width="640"')
        expect(html).toContain('height="480"')
        expect(html).toContain('width:80px')
        expect(html).not.toContain('attrs=')
    })

    test('preserves native pseudo booleans and ordinary input props', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        const { code } = await transformSource(`const Example = () => <$$.input type="text" size={20} defaultValue="hello" disabled checked={false} width={80} />`,
            { api, filename: 'attrs.tsx', compile: {} })
        const html = renderCompiled(code)
        expect(html).toContain('type="text"')
        expect(html).toContain('size="20"')
        expect(html).toContain('value="hello"')
        expect(html).toContain('disabled=""')
        expect(html).not.toContain('checked=')
    })
})
