export const propMap = new Map<string, Set<string> | string[]>([
    ['gradient', new Set(['background-image', 'linear-gradient', 'radial-gradient', 'conic-gradient'])],
    ['shadow', new Set(['box-shadow', 'text-shadow'])],
    [
        'color',
        new Set([
            'color',
            'background',
            'background-color',
            'border-color',
            'accent-color',
            'caret-color',
            'fill',
            'outline-color',
            'stroke',
            'text-decoration-color',
            'text-shadow',
            'box-shadow',
            'background-image',
            'linear-gradient',
            'radial-gradient',
            'conic-gradient',
            'filter',
        ]),
    ],
    [
        'border',
        new Set(['border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'outline', 'outline-offset']),
    ],
    ['transition', new Set(['transition'])],
    [
        'size',
        new Set([
            'width',
            'height',
            'min-width',
            'min-height',
            'max-width',
            'max-height',
            'inset',
            'top',
            'right',
            'bottom',
            'left',
            'translate',
            'flex-basis',
            'gap',
            'column-gap',
            'row-gap',
            'margin',
            'margin-top',
            'margin-right',
            'margin-bottom',
            'margin-left',
            'padding',
            'padding-top',
            'padding-right',
            'padding-bottom',
            'padding-left',
            'border-spacing',
            'scroll-margin',
            'scroll-margin-top',
            'scroll-margin-right',
            'scroll-margin-bottom',
            'scroll-margin-left',
            'scroll-padding',
            'scroll-padding-top',
            'scroll-padding-right',
            'scroll-padding-bottom',
            'scroll-padding-left',
            'text-indent',
        ]),
    ],
    [
        'grid',
        new Set([
            'grid-column',
            'grid-row',
            'grid-template-columns',
            'grid-template-rows',
            'grid-auto-columns',
            'grid-auto-rows',
        ]),
    ],
    ['duration', new Set(['transition-duration', 'transition-delay', 'animation-duration', 'animation-delay'])],
    ['backgroundPosition', new Set(['background-position', 'object-position', 'transform-origin'])],
    ['typography', new Set(['font'])],
    ['font', new Set(['font-family'])],
])

let groupsRevision = 0

const toDashCase = (value: string) => value.replace(/([A-Z])/g, '-$1').toLowerCase()

// Memoize configured names only. The exported map and its sets are mutable,
// so a cached lookup result could miss new aliases or return deleted groups.
const normalized = new Map<string, string>()
function normalizedName(name: string) {
    let result = normalized.get(name)
    if (result === undefined) {
        result = toDashCase(name)
        normalized.set(name, result)
    }
    return result
}

const findTokenGroups = (target: string) => {
    const matches: string[] = []
    for (const [group, props] of propMap.entries()) {
        if (normalizedName(group) === target) {
            matches.push(group)
            continue
        }
        for (const name of props) {
            if (normalizedName(String(name)) === target) {
                matches.push(group)
                break
            }
        }
    }
    return matches
}

export const getTokenGroupsForProp = (prop: string) => {
    return prop ? findTokenGroups(toDashCase(prop)) : []
}

/** Resolve the original and API-normalized names in priority order, scanning
 * once when their canonical targets agree. Callers deduplicate final candidates.
 * Keep each lookup fresh because callers may mutate the exported map or aliases. */
export const getTokenGroupsForPropNames = (prop: string, alternate: string) => {
    const target = prop ? toDashCase(prop) : ''
    const alternateTarget = alternate === prop ? target : alternate ? toDashCase(alternate) : ''
    const matches = target ? findTokenGroups(target) : []
    if (!alternateTarget || alternateTarget === target) return matches
    for (const group of findTokenGroups(alternateTarget)) matches.push(group)
    return matches
}

export const getTokenGroupForProp = (prop: string) => {
    return getTokenGroupsForProp(prop)[0] ?? null
}

export const setTokenPropGroups = (groups: Record<string, string[]>) => {
    groupsRevision += 1
    normalized.clear()
    propMap.clear()
    for (const [group, props] of Object.entries(groups)) {
        propMap.set(group, new Set(props))
    }
}

export const getTokenPropGroups = () => {
    return Array.from(propMap.entries()).reduce(
        (acc, [group, values]) => {
            acc[group] = Array.from(values)
            return acc
        },
        {} as Record<string, string[]>,
    )
}

type BrowserTokenGroups = { tokenPropGroups?: Record<string, string[]> }
type ScopedPropIndex = { revision: number; groups: Map<string, readonly string[]> }
const browserPropIndexes = new WeakMap<object, ScopedPropIndex>()
const NO_GROUPS: readonly string[] = []

/** Index only serialized browser configuration, leaving the public mutable map live.
 * Reinitializing one API never changes another API or the shared server map. */
export const initBrowserTokenPropGroups = (api: BrowserTokenGroups) => {
    if (!api.tokenPropGroups) {
        browserPropIndexes.delete(api)
        return
    }
    const groups = new Map<string, string[]>()
    for (const [group, aliases] of Object.entries(api.tokenPropGroups)) {
        const targets = new Set([toDashCase(group)])
        for (const alias of aliases) targets.add(toDashCase(String(alias)))
        for (const target of targets) {
            const matches = groups.get(target)
            if (matches) matches.push(group)
            else groups.set(target, [group])
        }
    }
    browserPropIndexes.set(api, { revision: groupsRevision, groups })
}

/** Configured APIs use their own ordered reverse index. Explicit global resets
 * switch existing APIs back to live lookup until their next onInit. Unknown
 * properties are not cached, so arbitrary input cannot grow the index. */
export const getBrowserTokenGroupsForPropNames = (
    api: BrowserTokenGroups,
    prop: string,
    alternate: string,
): readonly string[] => {
    const index = browserPropIndexes.get(api)
    if (!index || index.revision !== groupsRevision) return getTokenGroupsForPropNames(prop, alternate)
    const target = prop ? toDashCase(prop) : ''
    const alternateTarget = alternate === prop ? target : alternate ? toDashCase(alternate) : ''
    const matches = target ? (index.groups.get(target) ?? NO_GROUPS) : NO_GROUPS
    if (!alternateTarget || alternateTarget === target) return matches
    const other = index.groups.get(alternateTarget)
    return other ? [...matches, ...other] : matches
}
