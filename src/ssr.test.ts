import { describe, expect } from 'vitest'
import { createElement, lazy, Suspense, type ComponentType } from 'react'
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { createApi } from './api/browser'
import { proxy } from './runtime'
import * as reactRuntime from './runtime/react'
import * as token from './use/token/runtime-only'
import * as at from './prop/at/runtime-only'
import * as child from './prop/child/runtime-only'
import * as pseudo from './prop/pseudo/runtime-only'
import * as jsx from './parser/jsx/browser'
import * as runtime from './strategy/runtime/runtime-only'
import { applyGlobals } from './strategy/runtime-only/css'
import { withBossSSR } from './ssr'

function configure(strategy: 'inline-first' | 'classname-first' | 'classic', only: boolean) {
    return createApi({ framework: 'react', runtimeApi: reactRuntime, strategy, runtime: { only, strategy },
        plugins: [token, at, child, pseudo, jsx, runtime] }, true)
}
const box = (props: Record<string, unknown>) => createElement(proxy.div as ComponentType<any>, props)
async function html(node: React.ReactNode) {
    const errors: unknown[] = []
    const stream = await renderToReadableStream(node, { progressiveChunkSize: Infinity, onError: error => { errors.push(error) } })
    await stream.allReady
    if (errors.length) throw errors[0]
    return new Response(stream).text()
}

for (const strategy of ['inline-first', 'classname-first', 'classic'] as const) for (const only of [true, false]) {
    describe(`${strategy}, runtime.only=${only}`, () => {
        test('collects actual React SSR, dedupes within the request and never loses a repeated request', async () => {
            configure(strategy, only)
            const node = () => box({ padding: 8, hover: { padding: 16 }, at: { '@container (min-width: 113.713px)': { padding: 24 } } })
            // Rendering without opting in must not poison process-wide dedupe.
            renderToStaticMarkup(node())
            const first = await withBossSSR(() => html(createElement('main', null, node(), node())))
            const second = await withBossSSR(() => html(createElement('main', null, node(), node())))
            expect(first.result).toContain('<main>')
            expect(first.css).toContain('padding:')
            expect(first.css).toContain('@container (min-width: 113.713px)')
            expect(first.css.match(/@container \(min-width/g)).toHaveLength(1)
            expect(second.css).toBe(first.css)
        })

        test('isolates overlapping asynchronous Suspense renders in the same runtime', async () => {
            configure(strategy, only)
            let releaseA!: () => void
            let releaseB!: () => void
            const a = new Promise<void>(resolve => { releaseA = resolve })
            const b = new Promise<void>(resolve => { releaseB = resolve })
            const slow = (wait: Promise<void>, marker: number) => lazy(async () => {
                await wait
                return { default: () => box({ at: { [`@container (min-width: ${marker}px)`]: { padding: marker } } }) }
            })
            const A = slow(a, 117)
            const B = slow(b, 229)
            const first = withBossSSR(() => html(createElement(Suspense, { fallback: 'pending-a' }, createElement(A))))
            const second = withBossSSR(() => html(createElement(Suspense, { fallback: 'pending-b' }, createElement(B))))
            releaseB()
            const rb = await second
            releaseA()
            const ra = await first
            expect(ra.css).toContain('117')
            expect(ra.css).not.toContain('229')
            expect(rb.css).toContain('229')
            expect(rb.css).not.toContain('117')
            expect(ra.result).not.toContain('pending-a')
            expect(rb.result).not.toContain('pending-b')
        })
    })
}

test('matches browser rule ordering and preserves CSS range comparison syntax', async () => {
    configure('inline-first', true)
    const { css } = await withBossSSR(() => html(box({ hover: { padding: 16 }, at: {
        '@media (min-width: 700px)': { padding: 32 },
        '@media (min-width: 100px)': { padding: 12 },
        '@container (width < 400px)': { padding: 24 },
    } })))
    expect(css.indexOf(':hover')).toBeLessThan(css.indexOf('@media'))
    expect(css.indexOf('(min-width: 100px)')).toBeLessThan(css.indexOf('(min-width: 700px)'))
    expect(css.indexOf('(min-width: 700px)')).toBeLessThan(css.indexOf('@container'))
    expect(css).toContain('(width < 400px)')
})

test('globals and root tokens are explicit/request-local, with no cross-request replay', async () => {
    const api = configure('inline-first', true)
    applyGlobals(':root { --unrelated: hidden }')
    const render = () => {
        applyGlobals(':root { --inline: local }')
        api.css.addRoot('--tenant: one')
        return renderToStaticMarkup(box({ hover: { padding: 16 } }))
    }
    const a = await withBossSSR(render, { globals: ':root { --explicit: yes }' })
    const b = await withBossSSR(render)
    expect(a.css).toContain('--explicit: yes')
    expect(a.css).toContain('--inline: local')
    expect(b.css).toContain('--tenant: one')
    expect(api.css.root.has('--tenant: one')).toBe(false)
    expect(b.css).not.toContain('--explicit')
    expect(b.css).not.toContain('--unrelated')
    expect((await withBossSSR(() => null)).css).toBe('')
})

test('guards raw-text style termination without escaping ordinary less-than syntax', async () => {
    const api = configure('inline-first', true)
    const { css } = await withBossSSR(() => {
        api.css.addRule('.safe { content: "</StYle><script>bad()</script>" }')
        api.css.addRule('@container (width < 400px) { .other { content: "</stylesheet>" } }')
        return null
    })
    expect(css).not.toMatch(/<\/style[\s/>]/i)
    expect(css).toContain('\\3c /StYle>')
    expect(css).toContain('(width < 400px)')
    expect(css).toContain('</stylesheet>')
})

test('nested scopes and rejected renders release their context', async () => {
    const api = configure('inline-first', true)
    const outer = await withBossSSR(async () => {
        api.css.addRule('.outer {}')
        const inner = await withBossSSR(() => { api.css.addRule('.inner {}'); return 3 })
        expect(inner.css).toBe('.inner {}')
        api.css.addRule('.after {}')
        return inner.result
    })
    expect(outer).toEqual({ result: 3, css: '.outer {}\n.after {}' })
    await expect(withBossSSR(() => { api.css.addRule('.failed {}'); throw new Error('render failed') })).rejects.toThrow('render failed')
    expect((await withBossSSR(() => 4)).css).toBe('')
})


test('A B A rules retain the same first-encounter order as browser dedupe', async () => {
    const api = configure('classic', true)
    const { css } = await withBossSSR(() => {
        api.css.addRule('.a { padding: 1px }', '@container (min-width: 10px)')
        api.css.addRule('.b { padding: 2px }', '@container (min-width: 20px)')
        api.css.addRule('.a { padding: 1px }', '@container (min-width: 10px)')
    })
    expect(css.match(/padding: 1px/g)).toHaveLength(1)
    expect(css.indexOf('padding: 1px')).toBeLessThan(css.indexOf('padding: 2px'))
})
