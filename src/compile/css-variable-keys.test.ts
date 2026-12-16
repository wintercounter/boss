import { transformSync } from '@swc/core'
import { describe, expect } from 'vitest'

import { transformSource } from './transform'
import { createBossValue } from './runtime'

describe('compiled CSS custom property keys', () => {
    const compile = async ($: any, classnameFirst = false, prefix = 'scope:one.') => {
        const api = await $.createServerApi({
            selectorPrefix: prefix,
            plugins: [
                ...$.essentialsServer,
                classnameFirst ? $.strategy.classnameFirstServer : $.strategy.inlineFirstServer,
            ],
        })
        const source = classnameFirst
            ? 'export const Example = () => <$$ hover={{ color: () => getValue() }} />'
            : 'export const Example = () => <$$ hover={{ color: getValue() }} />'
        const result = await transformSource(source, {
            api,
            compile: { spread: true },
            filename: 'keys.tsx',
        })
        const executable = transformSync(result.code, {
            jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { pragma: 'h' } } },
            module: { type: 'commonjs' },
        }).code
        return { api, result, executable }
    }

    for (const classnameFirst of [false, true]) {
        test(`uses escaped SSR keys and raw CSSOM keys (${classnameFirst ? 'classname' : 'inline'}-first)`, async ({ $ }) => {
            const { api, result, executable } = await compile($, classnameFirst)
            const escaped = api.contextToCSSVariable('color', null, ['hover'], api.selectorPrefix)
            const raw = api.contextToCSSVariable('color', null, ['hover'], api.selectorPrefix, false)
            expect(escaped).toContain('\\:')
            expect(escaped).toContain('\\.')
            expect(raw).toBe('--scope:one.hover-color')
            expect(result.needsRuntime).toBe(false)
            expect(result.code).toContain('typeof document === "undefined"')
            expect(result.code).not.toContain('boss-css/runtime')

            for (const documentValue of [undefined, {}]) {
                let reads = 0
                const evaluate = new Function('exports', 'h', 'document', 'getValue', 'require', `${executable}; return exports.Example();`)
                const node = evaluate(
                    {},
                    (_tag: string, props: Record<string, unknown>) => props,
                    documentValue,
                    () => { reads++; return 'red' },
                    () => ({ createBossValue }),
                )
                expect(node.style).toEqual({ [documentValue === undefined ? escaped : raw]: 'red' })
                expect(reads).toBe(1)
            }
        })
    }

    test('supports punctuated breakpoint contexts and matching stylesheet references', async ({ $ }) => {
        const api = await $.createServerApi({
            breakpoints: { 'wide.screen': [0, 1000] },
            plugins: [...$.essentialsServer, $.strategy.inlineFirstServer],
        })
        const result = await transformSource(
            'export const Example = () => <$$ at={{ "wide.screen": { color: "red" } }} />',
            { api, compile: { spread: true }, filename: 'breakpoint.tsx' },
        )
        const escaped = api.contextToCSSVariable('color', null, ['at', 'wide.screen'])
        const raw = api.contextToCSSVariable('color', null, ['at', 'wide.screen'], '', false)
        expect(escaped).toContain('\\.')
        expect(raw).toBe('--at-wide.screen-color')
        expect(api.css.text).toContain(`var(${escaped})`)
        expect(result.code).toContain(JSON.stringify(escaped))
        expect(result.code).toContain(JSON.stringify(raw))
        expect(result.needsRuntime).toBe(false)
    })

    test('retains literal keys when no escaping is needed', async ({ $ }) => {
        const { result } = await compile($, false, '')
        expect(result.code).toContain('"--hover-color"')
        expect(result.code).not.toContain('typeof document')
        expect(result.needsRuntime).toBe(false)
    })
})
