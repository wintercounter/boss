import { api } from '@/api/browser'
import { cx, cv, scv, sv } from '@/cx'
import { merge } from '@/merge'
import { getClassNameProp } from '@/shared/framework'

type BossRuntimeComponent = ((props: Record<string, unknown>, ref?: unknown, ...restArgs: unknown[]) => unknown) & {
    displayName?: string
    merge?: typeof merge
    cx?: typeof cx
    cv?: typeof cv
    scv?: typeof scv
    sv?: typeof sv
    css?: () => void
    style?: (...inputs: Record<string, unknown>[]) => Record<string, unknown>
    $?: (input: unknown) => unknown
    __bossTag?: string
    __bossPrepared?: boolean
}

const registry: Record<string, BossRuntimeComponent> = {}
// Classic classes encode whole rule groups, so compose their authoring data
// before hashing instead of relying on the order of opaque class names.
const classicComposition = new WeakMap<object, { input: Record<string, unknown>; className: string }>()

const getApi = () => {
    if (!api) {
        throw new Error('Boss runtime API is not initialized.')
    }
    return api
}

function createComponent(tag: string) {
    const existing = registry[tag]
    if (existing) return existing

    const component: BossRuntimeComponent = (props: Record<string, unknown>, ...restArgs: unknown[]) => {
        const currentApi = getApi()
        const runtimeChildren = currentApi.runtimeApi?.getChildren?.(restArgs)
        const input = props ?? {}
        const children = input.children ?? runtimeChildren
        const { children: _ignored, ...rest } = input
        // Adapters provide this hook statically, so every render calls it.
        const useStyle = currentApi.runtimeApi?.useStyle
        if (useStyle) {
            const style = useStyle(rest.style)
            if (style !== undefined) rest.style = style
        }
        if (children === undefined) {
            return currentApi.runtimeApi?.createElement(tag, rest)
        }
        return currentApi.runtimeApi?.createElement(tag, rest, children)
    }

    if (typeof tag === 'string') {
        component.__bossTag = tag
    }

    registry[tag] = component
    return component
}

// Development only: custom `as` targets receive the style hook through a stable
// inner wrapper, so their rendered DOM hydrates like host elements. Props, including
// React's ref and children, pass through unchanged. Production uses the target directly.
const styledTargets = new WeakMap<object, BossRuntimeComponent>()
function createStyledComponent(target: object) {
    const existing = styledTargets.get(target)
    if (existing) return existing

    const component: BossRuntimeComponent = (props: Record<string, unknown>) => {
        const runtimeApi = getApi().runtimeApi
        const style = runtimeApi?.useStyle?.(props.style)
        return runtimeApi?.createElement(target, style === props.style ? props : { ...props, style })
    }
    const name = (target as { displayName?: string; name?: string }).displayName ?? (target as { name?: string }).name
    if (name) component.displayName = name

    styledTargets.set(target, component)
    return component
}

function resolveBossOutput(input: Record<string, unknown>, tag?: string) {
    const currentApi = getApi()
    const output: Record<string, unknown> = {}
    const attrs = input.attrs
    delete input.attrs
    const forwarded = input.style && typeof input.style === 'object' ? classicComposition.get(input.style) : undefined
    if (currentApi.strategy === 'classic' && forwarded) {
        const classNameProp = getClassNameProp(currentApi.framework)
        const remainingClasses = cx(input[classNameProp] as Parameters<typeof cx>[0])
            .split(/\s+/)
            .filter(name => name !== forwarded.className)
            .join(' ')
        const defaults = Object.fromEntries(Object.keys(forwarded.input).map(key => [key, input[key]]))
        input = { ...input, ...(merge(defaults, forwarded.input) as Record<string, unknown>) }
        input[classNameProp] = remainingClasses
    }
    const classicInput = currentApi.strategy === 'classic' ? { ...input } : undefined
    if (classicInput) {
        delete classicInput.style
        delete classicInput[getClassNameProp(currentApi.framework)]
    }
    const classNameProp = getClassNameProp(currentApi.framework)
    const forwardedClassName = input[classNameProp]
    const forwardedStyle = input.style
    delete input[classNameProp]
    currentApi.trigger('onBrowserObjectStart', { input, tag, output })
    // A custom component forwards the outer Boss output through normal props.
    // Reapply that output after resolving its inner defaults, including context
    // variables and classname-first conflicts. No private prop reaches the DOM.
    if (forwardedClassName !== undefined) {
        output[classNameProp] = cx(
            output[classNameProp] as Parameters<typeof cx>[0],
            forwardedClassName as Parameters<typeof cx>[0],
        )
    }
    if (forwardedStyle && typeof forwardedStyle === 'object' && !Array.isArray(forwardedStyle)) {
        output.style = { ...((output.style as Record<string, unknown>) ?? {}), ...forwardedStyle }
    }
    if (classicInput) {
        for (const key of Object.keys(classicInput)) {
            if (!(key in input)) delete classicInput[key]
        }
        const style = output.style && typeof output.style === 'object' ? output.style : {}
        output.style = style
        const className =
            String(output[classNameProp] ?? '')
                .split(/\s+/)
                .find(name => name.startsWith(`${currentApi.selectorPrefix ?? ''}classic-`)) ?? ''
        classicComposition.set(style, { input: classicInput, className })
    }
    if (attrs && typeof attrs === 'object' && !Array.isArray(attrs)) Object.assign(output, attrs)
    return output
}

function resolveStyleTag(input: Record<string, unknown>) {
    const asValue = input.as
    if (typeof asValue === 'string') return asValue
    if (asValue && typeof asValue === 'function' && typeof (asValue as BossRuntimeComponent).__bossTag === 'string') {
        return (asValue as BossRuntimeComponent).__bossTag
    }
    return 'div'
}

export function factory(tag?: unknown) {
    const component: BossRuntimeComponent = function $$(props: Record<string, unknown>, ref?: unknown, ...restArgs: unknown[]) {
        const currentApi = getApi()
        if (tag !== undefined || ref !== undefined) {
            const input = props ?? {}
            const { children, as, ...rest } = input
            // Prepared Boss targets must merge their defaults before routing native attrs.
            if (typeof as === 'function' && (as as BossRuntimeComponent).__bossPrepared) {
                return (as as BossRuntimeComponent)({ ...rest, children }, ref, ...restArgs)
            }
            const runtimeApi = currentApi.runtimeApi
            const runtimeChildren = runtimeApi?.getFactoryChildren?.(input, ref, restArgs)
            const resolvedChildren = children ?? runtimeChildren
            const dev = runtimeApi?.getDev?.(ref, restArgs)
            if (ref !== undefined && rest.ref === undefined) {
                const applyRef = runtimeApi?.applyRef
                if (applyRef) {
                    applyRef(rest, ref)
                } else {
                    rest.ref = ref
                }
            }
            const asBossTag =
                as && typeof as === 'function' && typeof (as as BossRuntimeComponent).__bossTag === 'string'
                    ? (as as BossRuntimeComponent).__bossTag
                    : undefined
            const styleTag =
                (typeof as === 'string' ? as : asBossTag) ?? (typeof tag === 'string' ? tag : undefined) ?? 'div'
            const renderTarget = as ?? tag ?? 'div'
            const Component =
                asBossTag || typeof renderTarget === 'string'
                    ? createComponent(asBossTag ?? (renderTarget as string))
                    : runtimeApi?.useStyle
                      ? createStyledComponent(renderTarget as object)
                      : (renderTarget as BossRuntimeComponent)
            if (typeof Component === 'function' && typeof (Component as BossRuntimeComponent).__bossTag === 'string') {
                const displayName = typeof as === 'string' ? as : typeof tag === 'string' ? tag : styleTag
                ;(Component as BossRuntimeComponent).displayName = displayName ? '$$.' + displayName : '$$'
            }
            const output = resolveBossOutput(rest, styleTag)
            if (dev !== undefined) {
                return currentApi.runtimeApi?.createElement(Component, output, resolvedChildren, dev)
            }
            if (resolvedChildren === undefined) {
                return currentApi.runtimeApi?.createElement(Component, output)
            }
            return currentApi.runtimeApi?.createElement(Component, output, resolvedChildren)
        }
        return props
    }
    if (typeof tag === 'string') component.__bossTag = tag
    return component
}

const defaultElement: BossRuntimeComponent = factory('div')
defaultElement.displayName = '$$'
defaultElement.merge = merge
defaultElement.cx = cx
defaultElement.cv = cv
defaultElement.scv = scv
defaultElement.sv = sv
defaultElement.css = () => {}
defaultElement.style = (...inputs: Record<string, unknown>[]) => {
    if (!inputs.length) return {}
    const merged = merge(...inputs)
    if (!merged || typeof merged !== 'object' || Array.isArray(merged)) return {}
    const input = { ...(merged as Record<string, unknown>) }
    const tagName = resolveStyleTag(input)
    delete input.as
    delete input.children
    delete input.ref
    return resolveBossOutput(input, tagName)
}
defaultElement.$ = input => input

const propIgnoreList = new Set([
    'getDefaultProps',
    'defaultProps',
    'getDerivedStateFromProps',
    'getChildContext',
    'contextTypes',
    'contextType',
    'childContextTypes',
    'propTypes',
    'PropTypes',
])

export const proxy = new Proxy(defaultElement, {
    get(target, prop: string | symbol) {
        //console.log('hejj', prop, target[prop], propIgnoreList.has(prop) || typeof prop === 'symbol')

        if (typeof prop === 'symbol' || propIgnoreList.has(prop)) return undefined

        const targetRecord = target as unknown as Record<string, BossRuntimeComponent>
        return (targetRecord[prop] ||= factory(prop))
    },
    set(target, prop: string | symbol, value: unknown) {
        if (typeof prop !== 'string') return true

        const targetRecord = target as unknown as Record<string, unknown>
        targetRecord[prop] =
            typeof prop === 'string' && /^[A-Z]/.test(prop)
                ? (props: Record<string, unknown>, ref?: unknown, ...restArgs: unknown[]) =>
                      factory((value as { as?: string })?.as || 'div')(
                          { ...(value as Record<string, unknown>), ...props },
                          ref,
                          ...restArgs,
                      )
                : value
        if (typeof prop === 'string' && /^[A-Z]/.test(prop)) {
            (targetRecord[prop] as BossRuntimeComponent).__bossPrepared = true
        }

        return true
    },
})
