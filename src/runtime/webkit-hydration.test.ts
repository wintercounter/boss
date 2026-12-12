import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { JSDOM } from 'jsdom'
import { createApi } from '@/api/browser'
import { proxy as $$ } from '@/runtime'
import * as jsxBrowser from '@/parser/jsx/browser'
import * as inlineFirstBrowser from '@/strategy/inline-first/browser'

vi.hoisted(() => vi.resetModules())

// Exercise both classifier exports, independently of the separately published package.
vi.mock('@boss-css/is-css-prop', async () => {
    const { default: server } = await import('../packages/is-css-prop/index.js')
    const { default: browser } = await import('../packages/is-css-prop/browser.js')
    return {
        default: (tag: string, key: string) => typeof document === 'undefined' ? server(tag, key) : browser(tag, key),
    }
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('WebKit prefixed React hydration', () => {
    for (const spread of [false, true]) {
        it(`keeps text fill in CSS through SSR and hydration (${spread ? 'spread' : 'direct'} props)`, async () => {
            createApi({
                framework: 'react',
                plugins: [jsxBrowser, inlineFirstBrowser],
                runtimeApi: { createElement },
            }, true)

            const warning = vi.spyOn(console, 'error').mockImplementation(() => {})
            const recoverable = vi.fn()
            const App = () => createElement($$.div, spread
                ? { ...{ WebkitTextFillColor: 'transparent' }, color: 'red', children: 'Gradient title' }
                : { WebkitTextFillColor: 'transparent', color: 'red', children: 'Gradient title' })
            const html = renderToString(createElement(App))
            expect(html).toContain('-webkit-text-fill-color:transparent')
            expect(html).not.toContain('WebkitTextFillColor=')
            expect(html).not.toContain('webkittextfillcolor=')

            const dom = new JSDOM(`<main id="root">${html}</main>`, { url: 'http://localhost/' })
            vi.stubGlobal('window', dom.window)
            vi.stubGlobal('document', dom.window.document)
            vi.stubGlobal('HTMLElement', dom.window.HTMLElement)
            vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
            const container = dom.window.document.getElementById('root')!
            const original = container.firstElementChild
            let root: ReturnType<typeof hydrateRoot> | undefined
            try {
                await act(async () => {
                    root = hydrateRoot(container, createElement(App), { onRecoverableError: recoverable })
                })
                expect(container.firstElementChild).toBe(original)
                expect(original?.getAttribute('style')).toContain('-webkit-text-fill-color:transparent')
                expect(original?.hasAttribute('webkittextfillcolor')).toBe(false)
                expect(recoverable).not.toHaveBeenCalled()
                expect(warning).not.toHaveBeenCalled()
            } finally {
                await act(async () => root?.unmount())
                dom.window.close()
            }
        })
    }
})
