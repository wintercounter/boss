import { describe, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { proxy as $$ } from '@/runtime'

const strategies = ['inline-first', 'classname-first', 'runtime-inline', 'runtime-classname', 'classic']

describe('explicit native attrs', () => {
    test.for(strategies)('%s keeps CSS and native attributes independent', async (strategy, { $ }) => {
        const classname = strategy.includes('classname')
        await $.createBrowserApi({
            strategy: strategy === 'classic' ? 'classic' : classname ? 'classname-first' : 'inline-first',
            runtimeApi: {
                createElement: (Component: any, props: any, children: any) => typeof Component === 'function'
                    ? Component({ ...props, children }) : { Component, props, children },
            },
            plugins: [...$.essentialsBrowser, strategy.startsWith('runtime-') || strategy === 'classic'
                ? $.strategy.runtimeRuntimeOnly : classname ? $.strategy.classnameFirstBrowser : $.strategy.inlineFirstBrowser],
        })
        const onClick = () => {}
        const attrs = { width: 640, height: 480, translate: 'no', title: 'native', 'data-native': true }
        const result = $$({
            as: $$.img,
            ...{ ...{ width: 128, height: 96, translate: '-50% -50%', color: 'red' }, attrs },
            title: 'ordinary', src: 'avatar.png', onClick,
        })
        const direct = $$.img({ width: 128, height: 96, translate: '-50% -50%', color: 'red' })
        expect(result.Component).toBe('img')
        expect(result.props).toMatchObject({ ...attrs, src: 'avatar.png', onClick })
        expect(result.props).not.toHaveProperty('attrs')
        expect(result.props.style).toEqual(direct.props.style)
        expect(result.props.className).toEqual(direct.props.className)
        if (strategy === 'inline-first' || strategy === 'runtime-inline') {
            expect(result.props.style).toMatchObject({ width: '128px', height: '96px', translate: '-50% -50%', color: 'red' })
        }
        expect(attrs).toEqual({ width: 640, height: 480, translate: 'no', title: 'native', 'data-native': true })
        const pseudo = $$.button({ disabled: { opacity: 0.5 }, attrs: { disabled: true } })
        const pseudoOnly = $$.button({ disabled: { opacity: 0.5 } })
        expect(pseudo.props.disabled).toBe(true)
        expect(pseudoOnly.props).not.toHaveProperty('disabled')
        expect(pseudo.props.style).toEqual(pseudoOnly.props.style)
        expect(pseudo.props.className).toEqual(pseudoOnly.props.className)
    })

    test('preserves ordinary props, explicit variant maps, prepared bags and bag replacement', async ({ $ }) => {
        await $.createBrowserApi({
            runtimeApi: { createElement: (Component: any, props: any, children: any) => typeof Component === 'function'
                ? Component({ ...props, children }) : { Component, props, children } },
            plugins: [...$.essentialsBrowser, $.prop.pseudoRuntimeOnly, $.strategy.inlineFirstBrowser],
        })
        const result = $$.input({ type: 'text', value: 'hello', size: 20, disabled: true, checked: false,
            width: { 100: true, 200: false }, attrs: { title: undefined }, title: 'default' })
        expect(result.props).toMatchObject({ type: 'text', value: 'hello', size: 20, disabled: true, checked: false })
        expect(result.props).toHaveProperty('title', undefined)
        // Boolean style maps remain style data; they are never guessed to be DOM props.
        expect(result.props).not.toHaveProperty('width')
        $$.AttrsPicture = $$.$({ as: 'img', width: 80, attrs: { width: 640, title: 'prepared' } })
        expect($$({ as: $$.AttrsPicture, attrs: { width: 900 } }).props).toMatchObject({ width: 900, style: { width: '80px' } })
        expect($$.AttrsPicture({}).props).toMatchObject({ width: 640, title: 'prepared', style: { width: '80px' } })
        expect($$.AttrsPicture({ attrs: { height: 480 } }).props).toMatchObject({ height: 480 })
        expect($$.AttrsPicture({ attrs: { height: 480 } }).props).not.toHaveProperty('width')
        expect($$.video({ volume: 0.5 }).props.volume).toBe(0.5)
        expect($$.div({ attrs: null, title: 'plain' }).props.title).toBe('plain')
        expect($$.div({ attrs: undefined, title: 'plain' }).props).not.toHaveProperty('attrs')
    })

    test('keeps raw SVG commands and text coordinates native while accepting CSS paths', async ({ $ }) => {
        await $.createBrowserApi({ runtimeApi: { createElement },
            plugins: [...$.essentialsBrowser, $.strategy.inlineFirstBrowser] })
        const html = renderToStaticMarkup(createElement($$.svg, {},
            createElement($$.path, { d: 'M1 1L20 20' }),
            createElement($$.path, { d: ' m-.5 0z', attrs: { d: 'M0 0' } }),
            createElement($$.path, { d: 'path("M0 0Z")' }),
            createElement($$.text, { x: '35%', y: '80%' }, createElement($$.tspan, { x: '5 10', y: 7 }, 'Hello'))))
        expect(html).toContain('d="M1 1L20 20"')
        expect(html).toContain('d="M0 0"')
        expect(html).not.toContain('m-.5')
        expect(html).toContain('style="d:path(')
        expect(html).toContain('x="35%" y="80%"')
        expect(html).toContain('x="5 10" y="7"')
    })

    test('flattens native attributes at arbitrary component boundaries', async ({ $ }) => {
        await $.createBrowserApi({ runtimeApi: { createElement },
            plugins: [...$.essentialsBrowser, $.strategy.inlineFirstBrowser] })
        const Raw = (props: any) => createElement('img', props)
        const html = renderToStaticMarkup(createElement($$, { as: Raw, width: 80, translate: '-50% -50%',
            attrs: { width: 640, height: 480, translate: 'no' }, alt: 'Photo' }))
        expect(html).toContain('width="640"')
        expect(html).toContain('height="480"')
        expect(html).toContain('translate="no"')
        expect(html).toContain('width:80px')
        expect(html).toContain('translate:-50% -50%')
        expect(html).not.toContain('attrs=')
    })

    test('build extraction never emits CSS from native bags', async ({ $ }) => {
        const api = await $.createServerApi({ plugins: [...$.essentialsServer, $.strategy.inlineFirstServer] })
        await api.trigger('onParse', { content: '<$$.img width={80} attrs={{ width: 640, hover: { color: "red" } }} />' })
        expect(api.css.text).not.toContain('attrs')
        expect(api.css.text).not.toContain('640')
        await api.trigger('onParse', { content: '<$$.path d="M1 1L20 20" />' })
        expect(api.css.text).not.toContain('M1 1L20 20')
    })
})
