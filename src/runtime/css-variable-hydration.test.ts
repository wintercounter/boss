import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, forwardRef } from 'react'
import { renderToString } from 'react-dom/server'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { JSDOM } from 'jsdom'
import { createApi } from '@/api/browser'
import { proxy as $$ } from '@/runtime'
import { createElement, useStyle } from '@/runtime/react'
import * as jsxBrowser from '@/parser/jsx/browser'
import * as inlineFirstBrowser from '@/strategy/inline-first/browser'

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

const raw = '--at-mobile+-color'
const App = ({ color }: { color: string }) => createElement($$.div, { at: { 'mobile+': { color } }, children: 'text' })

const useDom = (html: string) => {
    const dom = new JSDOM(`<main id="root">${html}</main>`, { url: 'http://localhost/' })
    vi.stubGlobal('window', dom.window)
    vi.stubGlobal('document', dom.window.document)
    vi.stubGlobal('HTMLElement', dom.window.HTMLElement)
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    return dom
}

describe('readable context variables in React', () => {
    createApi({ framework: 'react', plugins: [jsxBrowser, inlineFirstBrowser], runtimeApi: { createElement, useStyle } }, true)

    it('escapes server markup, hydrates without a mismatch and uses raw keys on the client', async () => {
        const warning = vi.spyOn(console, 'error').mockImplementation(() => {})
        const html = renderToString(createElement(App, { color: 'red' }))
        expect(html).toContain('style="--at-mobile\\+-color:red"')

        const dom = useDom(html)
        const recoverable = vi.fn()
        const container = dom.window.document.getElementById('root')!
        const element = container.firstElementChild as HTMLElement
        let root: ReturnType<typeof hydrateRoot> | undefined
        try {
            await act(async () => {
                root = hydrateRoot(container, createElement(App, { color: 'red' }), { onRecoverableError: recoverable })
            })
            expect(container.firstElementChild).toBe(element)
            expect(element.style.getPropertyValue(raw)).toBe('red')

            await act(async () => root!.render(createElement(App, { color: 'blue' })))
            expect(element.style.getPropertyValue(raw)).toBe('blue')
            expect(element.style.getPropertyValue('--at-mobile\\+-color')).toBe('')
            expect(recoverable).not.toHaveBeenCalled()
            expect(warning).not.toHaveBeenCalled()
        } finally {
            await act(async () => root?.unmount())
            dom.window.close()
        }
    })

    const RefButton = (props: Record<string, unknown>) => createElement('button', props)
    const ForwardedButton = forwardRef<HTMLButtonElement, Record<string, unknown>>((props, ref) =>
        createElement('button', { ...props, ref }),
    )
    // A custom component that forwards Boss output into another Boss element.
    const NestedBoss = (props: Record<string, unknown>) => createElement($$.span, props)

    for (const [label, target, tag] of [
        ['ref prop function', RefButton, 'BUTTON'],
        ['forwardRef object', ForwardedButton, 'BUTTON'],
        ['nested Boss element', NestedBoss, 'SPAN'],
    ] as const) {
        it(`hydrates custom as targets: ${label}`, async () => {
            const warning = vi.spyOn(console, 'error').mockImplementation(() => {})
            let ref: HTMLElement | null = null
            const setRef = (node: HTMLElement | null) => {
                ref = node
            }
            const Custom = ({ color }: { color: string }) =>
                createElement($$.div, { as: target, ref: setRef, at: { 'mobile+': { color } }, children: 'text' })
            const html = renderToString(createElement(Custom, { color: 'red' }))
            expect(html).toContain('style="--at-mobile\\+-color:red"')

            const dom = useDom(html)
            const recoverable = vi.fn()
            const container = dom.window.document.getElementById('root')!
            const element = container.firstElementChild as HTMLElement
            expect(element.tagName).toBe(tag)
            let root: ReturnType<typeof hydrateRoot> | undefined
            try {
                await act(async () => {
                    root = hydrateRoot(container, createElement(Custom, { color: 'red' }), { onRecoverableError: recoverable })
                })
                expect(container.firstElementChild).toBe(element)
                expect(ref).toBe(element)
                expect(element.textContent).toBe('text')
                expect(element.style.getPropertyValue(raw)).toBe('red')

                await act(async () => root!.render(createElement(Custom, { color: 'blue' })))
                expect(container.firstElementChild).toBe(element)
                expect(element.style.getPropertyValue(raw)).toBe('blue')
                expect(recoverable).not.toHaveBeenCalled()
                expect(warning).not.toHaveBeenCalled()
            } finally {
                await act(async () => root?.unmount())
                dom.window.close()
            }
        })
    }

    it('uses raw keys for client-only mounts', async () => {
        const dom = useDom('')
        const container = dom.window.document.getElementById('root')!
        const root = createRoot(container)
        try {
            await act(async () => root.render(createElement(App, { color: 'red' })))
            const element = container.firstElementChild as HTMLElement
            expect(element.style.getPropertyValue(raw)).toBe('red')
            expect(element.style.getPropertyValue('--at-mobile\\+-color')).toBe('')
        } finally {
            await act(async () => root.unmount())
            dom.window.close()
        }
    })
})
