import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import properties from './properties.js'

import nodeIsCSSProp from './index.js'
import browserIsCSSProp from './browser.js'

for (const [entry, isCSSProp] of [['node', nodeIsCSSProp], ['browser', browserIsCSSProp]] as const) {
    describe(`${entry} CSS property classification`, () => {
        const createElement = vi.fn()
        beforeEach(() => {
            createElement.mockReset().mockReturnValue({ style: { color: '', display: '', webkitdirectory: '' } })
            vi.stubGlobal('document', { createElement })
        })

        afterEach(() => {
            vi.unstubAllGlobals()
        })

        it('reserves WebKit CSS prefixes without accessing an element', () => {
            for (const prop of [
                'WebkitTextFillColor', 'webkitTextFillColor', 'WebkitAppearance',
                'webkitLineClamp', 'WebkitFutureProperty', 'webkitX',
                '-webkit-text-fill-color', '-webkit-future-property', '-webkit-x', '-webkit-\n',
            ]) {
                expect(isCSSProp('div', prop), prop).toBe(true)
                expect(isCSSProp('div', prop), `${prop} (cached)`).toBe(true)
            }
            expect(createElement).not.toHaveBeenCalled()
        })

        it('probes and caches an element only for the browser', () => {
            const tag = `${entry}-ordinary`
            expect(isCSSProp(tag, 'color')).toBe(true)
            expect(isCSSProp(tag, 'display')).toBe(true)
            expect(isCSSProp(tag, 'unknownProperty')).toBe(false)
            expect(isCSSProp(tag, 'unknownProperty')).toBe(false)
            expect(isCSSProp(tag, 'webkitdirectory')).toBe(entry === 'browser')
            expect(createElement).toHaveBeenCalledTimes(entry === 'browser' ? 1 : 0)
            if (entry === 'browser') expect(createElement).toHaveBeenCalledWith(tag)
        })

        it('keeps bare prefixes, lowercase suffixes and unrelated keys on the existing lookup path', () => {
            const tag = `${entry}-boundaries`
            for (const prop of [
                'Webkit', 'webkit', '-webkit-', 'Webkitfoo', 'webkitfoo',
                'Webkit1', 'webkit1', 'Webkit_', 'webkit_', 'WebKitAppearance',
                'WEBKITAppearance', 'myWebkitAppearance', 'onWebkitAnimationEnd',
                'MozAppearance', 'msSomething', 'data-webkit-color', '--webkit-color',
            ]) {
                expect(isCSSProp(tag, prop), prop).toBe(false)
            }
            expect(createElement).toHaveBeenCalledTimes(entry === 'browser' ? 1 : 0)
            if (entry === 'browser') expect(createElement).toHaveBeenCalledWith(tag)
        })
    })
}

it('keeps the generated server set aligned with the style properties exposed by jsdom', () => {
    const { window } = new JSDOM()
    try {
        const style = window.document.createElement('div').style
        const names = Object.keys(Object.getPrototypeOf(style)).filter(name => {
            const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(style), name)
            return descriptor?.get && descriptor.set
        })
        expect([...properties]).toEqual([...names, 'cssFloat'].sort())
    } finally {
        window.close()
    }
})

it('accepts aliases and excludes CSSOM APIs, metadata and inherited keys on the server', () => {
    for (const key of ['float', 'cssFloat', 'borderShape', 'border-shape', 'fontSize', 'font-size']) {
        expect(nodeIsCSSProp('div', key), key).toBe(true)
    }
    for (const key of ['cssText', 'length', 'item', 'parentRule', 'setProperty', '_values', 'constructor', '__proto__']) {
        expect(nodeIsCSSProp('div', key), key).toBe(false)
    }
})
