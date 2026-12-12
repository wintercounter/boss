import isCSSProp from '@boss-css/is-css-prop'
import { isNativeValue } from '@/parser/jsx/nativeValue'
import { pseudoDependencies } from '@/prop/pseudo/shared'
import { baseAtValues, defaultBreakpoints, parseRangeKey, parseContainerContext, parseKeyframesContext } from '@/prop/at/shared'
import { cx, type CxValue } from '@/cx'
import { getClassNameProp } from '@/shared/framework'
import type { Plugin } from '@/types'

const atContextNames = new Set(baseAtValues.map(([name]) => name))

// CSSOM also exposes font-face/page descriptors; src and size remain native props.
const ignoredProps = new Set(['ref', 'children', 'dangerouslySetInnerHtml', 'key', 'src', 'size'])

export const name = 'jsx'

// Add DOM props directly to the output as-is, and remove from input object
export const onBrowserObjectStart: Plugin<'onBrowserObjectStart'> = (api, { input, tag = 'div', contexts = [], output = {} }) => {
    const log = api.log.child('runtime').child('jsx')
    log.log('browserObject:start', input, output, contexts)
    // Only top level props can be DOM props
    if (contexts.length) return

    const isClassnameFirst = api.strategy === 'classname-first'
    const classNameProp = getClassNameProp(api.framework)
    let tokenOverrides = null
    const attrs = input.attrs
    delete input.attrs

    for (const prop in input) {
        if (prop === 'tokens') {
            tokenOverrides = input[prop]
            delete input[prop]
            continue
        }

        if (prop === classNameProp) {
            output[classNameProp] = cx(output[classNameProp] as CxValue, input[prop] as CxValue)
            delete input[prop]
            continue
        }

        if (prop === 'style') {
            const styleValue = input[prop]
            if (styleValue && typeof styleValue === 'object' && !Array.isArray(styleValue)) {
                output.style = { ...(output.style ?? {}), ...(styleValue as Record<string, unknown>) }
            } else if (styleValue !== undefined) {
                output.style = styleValue
            }
            delete input[prop]
            continue
        }

        const value = input[prop]
        const isNestedContextObject = value !== null && typeof value === 'object' && !Array.isArray(value)
        const resolved = api.dictionary.resolve(prop)
        const hasDescriptor = Boolean(resolved.descriptor)
        const isStyleContext = isNestedContextObject && (
            prop === 'at' || prop === 'child' || pseudoDependencies.has(prop) ||
            atContextNames.has(prop) || prop.startsWith('@') ||
            Boolean(parseContainerContext(prop) || parseKeyframesContext(prop)) ||
            Boolean(parseRangeKey(prop, { ...defaultBreakpoints, ...(api.breakpoints ?? {}) }, api.unit ?? 'px'))
        )
        const isCssProp = isCSSProp(tag, prop)
        // Component data props are opaque, including React elements and arbitrary objects.
        // Pseudo names such as disabled only describe styles when their value is an object.
        const isNativePseudoValue = pseudoDependencies.has(prop) && !isNestedContextObject
        if (ignoredProps.has(prop) || isNativeValue(tag, prop, value) || isNativePseudoValue || (!isCssProp && !hasDescriptor && !isStyleContext)) {
            output[prop] = value
            delete input[prop]
            continue
        }

        if (typeof input[prop] === 'function') {
            if (isClassnameFirst) {
                continue
            }
            input[prop] = input[prop]()
        }
    }

    if (tokenOverrides && typeof api.tokenVars === 'function') {
        const resolved = typeof tokenOverrides === 'function' ? tokenOverrides() : tokenOverrides
        if (resolved && typeof resolved === 'object') {
            output.style = { ...(output.style ?? {}), ...api.tokenVars(resolved) }
        }
    }
    // Native attributes bypass style/context interpretation and win ordinary prop collisions.
    if (attrs && typeof attrs === 'object' && !Array.isArray(attrs)) Object.assign(output, attrs)
    log.log('browserObject:end', input, output)
}
