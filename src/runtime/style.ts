import { escapeCSSVariable } from '@/api/names'

export const styleToString = (style: Record<string, unknown>) => {
    let result = ''
    // The string is CSS text. Browser keys are raw; server keys are already escaped.
    const escape = typeof document !== 'undefined'

    for (const [key, value] of Object.entries(style)) {
        if (value === null || value === undefined) continue
        const name = escape && key.startsWith('--')
            ? escapeCSSVariable(key)
            : key.includes('-')
              ? key
              : key.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)
        result += `${name}:${value};`
    }

    return result
}
