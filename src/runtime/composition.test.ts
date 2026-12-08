import { describe, expect } from 'vitest'
import { proxy as $$ } from '@/runtime'

describe('outer Boss composition', () => {
    test.for(['inline-first', 'classname-first', 'runtime-inline', 'runtime-classname', 'classic'])(
        '%s preserves caller overrides through multiple styled components',
        async (strategy, { $ }) => {
            const runtime = strategy.startsWith('runtime-') || strategy === 'classic'
            const classname = strategy.includes('classname')
            const dynamic = classname || strategy === 'classic'
            await $.createBrowserApi({
                strategy: strategy === 'classic' ? 'classic' : classname ? 'classname-first' : 'inline-first',
                runtimeApi: {
                    createElement: (Component: any, props: any, children: any) =>
                        typeof Component === 'function'
                            ? Component({ ...props, children })
                            : { Component, props, children },
                },
                plugins: [
                    ...$.essentialsBrowser,
                    runtime
                        ? $.strategy.runtimeRuntimeOnly
                        : classname
                          ? $.strategy.classnameFirstBrowser
                          : $.strategy.inlineFirstBrowser,
                ],
            })
            const ref = { current: null }
            const render = { $$typeof: Symbol.for('react.transitional.element'), type: 'span', props: {} }
            const onClick = () => {}
            const Button = (props: Record<string, unknown>) =>
                $$.button({
                    backgroundColor: 'blue',
                    fontSize: 12,
                    padding: 8,
                    hover: { color: 'blue', opacity: 0.5 },
                    child: { '& span': { color: 'blue', fontWeight: 500 } },
                    at: { 'max-width:640px': { fontSize: 10, padding: 4 } },
                    ...props,
                })
            const Wrapped = (props: Record<string, unknown>) =>
                $$({
                    as: Button,
                    backgroundColor: 'green',
                    fontSize: 14,
                    hover: { color: 'green' },
                    ...props,
                })
            const result = $$({
                as: Wrapped,
                backgroundColor: 'tomato',
                fontSize: dynamic ? () => 20 : 20,
                hover: { color: dynamic ? () => 'tomato' : 'tomato' },
                child: { '& span': { color: dynamic ? () => 'tomato' : 'tomato' } },
                at: { 'max-width:640px': { fontSize: dynamic ? () => 18 : 18 } },
                disabled: true,
                'aria-label': 'Caller',
                ref,
                onClick,
                render,
                children: 'Hello',
            })
            expect(result.Component).toBe('button')
            expect(result.children).toBe('Hello')
            expect(result.props.disabled).toBe(true)
            expect(result.props['aria-label']).toBe('Caller')
            expect(result.props.ref).toBe(ref)
            expect(result.props.onClick).toBe(onClick)
            expect(result.props.render).toBe(render)
            const classes = String(result.props.className ?? '')
            const styles = result.props.style ?? {}
            if (classname) {
                expect(classes).toContain('background-color:tomato')
                expect(classes).not.toContain('background-color:blue')
                expect(classes).not.toContain('background-color:green')
            } else if (strategy !== 'classic') {
                expect(styles.backgroundColor).toBe('tomato')
                expect(styles.fontSize).toBe('20px')
                expect(styles.padding).toBe('8px')
            }
            const values = Object.values(styles)
            if (strategy === 'runtime-classname') {
                expect(classes).toContain('font-size:20')
                expect(classes).toContain('font-size:18')
                expect(classes).not.toContain('font-size:12')
                expect(classes).toContain('hover:color:tomato')
            } else if (strategy !== 'classic') {
                if (!classname) expect(values).toContain('tomato')
                expect(values).toContain('20px')
                expect(values).toContain('18px')
            }
            if (strategy === 'classic') {
                // The composed output must be identical to one directly authored
                // element: a single final class, never competing opaque groups.
                const direct = $$.button({
                    backgroundColor: 'tomato',
                    fontSize: 20,
                    padding: 8,
                    hover: { color: 'tomato', opacity: 0.5 },
                    child: { '& span': { color: 'tomato', fontWeight: 500 } },
                    at: { 'max-width:640px': { fontSize: 18, padding: 4 } },
                })
                expect(classes).toBe(direct.props.className)
            }
            expect(classes).not.toContain('hover:color:blue')
            expect(classes).not.toContain('hover:color:green')
            const sibling = $$({ as: Button })
            const siblingDirect = $$.button({
                backgroundColor: 'blue',
                fontSize: 12,
                padding: 8,
                hover: { color: 'blue', opacity: 0.5 },
                child: { '& span': { color: 'blue', fontWeight: 500 } },
                at: { 'max-width:640px': { fontSize: 10, padding: 4 } },
            })
            expect(sibling.props.style).toStrictEqual(siblingDirect.props.style)
            expect(sibling.props.className).toBe(siblingDirect.props.className)
        },
    )

    test('explicit style and className are applied after Boss defaults', async ({ $ }) => {
        await $.createBrowserApi({
            runtimeApi: { createElement: (Component: any, props: any) => ({ Component, props }) },
            plugins: [...$.essentialsBrowser, $.strategy.inlineFirstBrowser],
        })
        const result = $$.button({
            color: 'blue',
            hover: { color: 'green' },
            style: { color: 'tomato', '--hover-color': 'red' },
        })
        expect(result.props.style.color).toBe('tomato')
        expect(result.props.style['--hover-color']).toBe('red')
    })
})
