import * as React from 'react'

import { escapeCSSVariable } from '@/api/names'

export const createElement = React.createElement

const noop = () => {}
const subscribe = () => noop
const getSnapshot = () => false
const getServerSnapshot = () => true

// Development hydration compares the style attribute with client style keys.
// Server markup already has escaped custom property names, so match them while
// hydrating. React rerenders with the client snapshot afterwards and sets raw keys.
// Production skips the comparison and keeps raw client keys.
// The server is skipped: its keys are already escaped and it has no hydration.
// A custom `as` component may forward an escaped style into a nested Boss element;
// names escaped here map to themselves, so that element does not escape them again.
const names = new Map<string, string>()
const escapeName = (key: string) => {
    let name = names.get(key)
    if (name === undefined) {
        name = escapeCSSVariable(key)
        names.set(key, name)
        names.set(name, name)
    }
    return name
}

const useHydrationStyle = (style: unknown) => {
    if (typeof document === 'undefined') return style
    if (!React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) || !style || typeof style !== 'object') {
        return style
    }
    const escaped: Record<string, unknown> = {}
    for (const key in style) {
        escaped[key.startsWith('--') ? escapeName(key) : key] = (style as Record<string, unknown>)[key]
    }
    return escaped
}

// Server components use React's server build, which has no useSyncExternalStore.
export const useStyle =
    process.env.NODE_ENV !== 'production' && typeof React.useSyncExternalStore === 'function' ? useHydrationStyle : undefined
