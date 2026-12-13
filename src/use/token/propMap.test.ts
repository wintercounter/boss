import { afterEach, describe, expect, test, vi } from 'vitest'

import {
    getBrowserTokenGroupsForPropNames,
    getTokenGroupsForProp,
    getTokenPropGroups,
    initBrowserTokenPropGroups,
    propMap,
    setTokenPropGroups,
} from './propMap'

const original = getTokenPropGroups()
afterEach(() => setTokenPropGroups(original))

describe('configured browser property index', () => {
    test('preserves canonical aliases, group order, custom alternates and duplicate target priority', () => {
        const api = {
            tokenPropGroups: {
                alternateFirst: ['alternate-size'],
                shared: ['font-size', 'alternate-size', 'fontSize'],
                primaryLast: ['fontSize'],
                fontSize: [],
                unusual: ['WebkitUserSelect', 'URLValue', 'éİ😀\0'],
            },
        }
        initBrowserTokenPropGroups(api)
        expect(getBrowserTokenGroupsForPropNames(api, 'fontSize', 'alternate-size')).toEqual([
            'shared',
            'primaryLast',
            'fontSize',
            'alternateFirst',
            'shared',
        ])
        expect(getBrowserTokenGroupsForPropNames(api, 'fontSize', 'font-size')).toEqual([
            'shared',
            'primaryLast',
            'fontSize',
        ])
        for (const key of ['WebkitUserSelect', 'URLValue', 'éİ😀\0']) {
            expect(getBrowserTokenGroupsForPropNames(api, key, key)).toEqual(['unusual'])
        }
        expect(getBrowserTokenGroupsForPropNames(api, '', '')).toEqual([])
        expect(getBrowserTokenGroupsForPropNames(api, '', 'fontSize')).toEqual(['shared', 'primaryLast', 'fontSize'])
    })

    test('keeps API configurations isolated, including reinitialization and HMR', () => {
        const a = { tokenPropGroups: { a: ['color'] } }
        const b = { tokenPropGroups: { b: ['color'] } }
        initBrowserTokenPropGroups(a)
        initBrowserTokenPropGroups(b)
        expect(getBrowserTokenGroupsForPropNames(a, 'color', 'color')).toEqual(['a'])
        expect(getBrowserTokenGroupsForPropNames(b, 'color', 'color')).toEqual(['b'])
        a.tokenPropGroups.a[0] = 'background'
        initBrowserTokenPropGroups(a)
        expect(getBrowserTokenGroupsForPropNames(a, 'color', 'color')).toEqual([])
        expect(getBrowserTokenGroupsForPropNames(a, 'background', 'background')).toEqual(['a'])
        expect(getBrowserTokenGroupsForPropNames(b, 'color', 'color')).toEqual(['b'])
    })

    test('configured lookup performs no shared-map scan and caches no arbitrary input keys', () => {
        const api = { tokenPropGroups: { size: ['width'], color: ['color'] } }
        initBrowserTokenPropGroups(api)
        const scans = vi.spyOn(propMap, 'entries')
        const writes = vi.spyOn(Map.prototype, 'set')
        for (let i = 0; i < 10_000; i++) getBrowserTokenGroupsForPropNames(api, `unknown-${i}`, `unknown-${i}`)
        const writeCount = writes.mock.calls.length
        writes.mockRestore()
        const scanCount = scans.mock.calls.length
        scans.mockRestore()
        expect(writeCount).toBe(0)
        expect(scanCount).toBe(0)
        expect(getBrowserTokenGroupsForPropNames(api, 'width', 'width')).toEqual(['size'])
    })

    test('an explicit global reset invalidates existing indexes but reinitializing one API does not invalidate another', () => {
        const a = { tokenPropGroups: { a: ['color'] } }
        const b = { tokenPropGroups: { b: ['color'] } }
        initBrowserTokenPropGroups(a)
        initBrowserTokenPropGroups(b)
        setTokenPropGroups({ global: ['color'] })
        expect(getBrowserTokenGroupsForPropNames(a, 'color', 'color')).toEqual(['global'])
        expect(getBrowserTokenGroupsForPropNames(b, 'color', 'color')).toEqual(['global'])
        initBrowserTokenPropGroups(a)
        expect(getBrowserTokenGroupsForPropNames(a, 'color', 'color')).toEqual(['a'])
        expect(getBrowserTokenGroupsForPropNames(b, 'color', 'color')).toEqual(['global'])
        initBrowserTokenPropGroups(b)
        expect(getBrowserTokenGroupsForPropNames(a, 'color', 'color')).toEqual(['a'])
        expect(getBrowserTokenGroupsForPropNames(b, 'color', 'color')).toEqual(['b'])
    })

    test('public server and no-config paths observe all direct Map/Set/array mutations without proxies', () => {
        const api = {}
        const aliases = new Set(['width'])
        const array = ['height']
        propMap.clear()
        Map.prototype.set.call(propMap, 'live', aliases)
        propMap.set('array', array)
        expect(getBrowserTokenGroupsForPropNames(api, 'width', 'width')).toEqual(['live'])
        Set.prototype.delete.call(aliases, 'width')
        Set.prototype.add.call(aliases, 'color')
        array[0] = 'color'
        expect(getTokenGroupsForProp('width')).toEqual([])
        expect(getTokenGroupsForProp('color')).toEqual(['live', 'array'])
        expect(getBrowserTokenGroupsForPropNames(api, 'color', 'color')).toEqual(['live', 'array'])
        Map.prototype.delete.call(propMap, 'live')
        expect(getTokenGroupsForProp('color')).toEqual(['array'])
    })

    test('configured browser initialization never overwrites the live public server map', () => {
        setTokenPropGroups({ live: ['color'] })
        const configured = { tokenPropGroups: { configured: ['color'] } }
        initBrowserTokenPropGroups(configured)
        const live = propMap.get('live')
        if (live instanceof Set) live.delete('color')
        expect(getTokenGroupsForProp('color')).toEqual([])
        expect(getBrowserTokenGroupsForPropNames(configured, 'color', 'color')).toEqual(['configured'])
    })

    test('clearing serialized configuration on reinit restores live lookup', () => {
        const api: { tokenPropGroups?: Record<string, string[]> } = { tokenPropGroups: { configured: ['color'] } }
        initBrowserTokenPropGroups(api)
        delete api.tokenPropGroups
        initBrowserTokenPropGroups(api)
        setTokenPropGroups({ live: ['color'] })
        expect(getBrowserTokenGroupsForPropNames(api, 'color', 'color')).toEqual(['live'])
    })
})
