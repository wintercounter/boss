export const compareAtRuleOrder = (
    a: { group: number; primary: number; secondary: number; index: number },
    b: { group: number; primary: number; secondary: number; index: number },
) => {
    if (a.group !== b.group) return a.group - b.group
    if (a.primary !== b.primary) return a.primary - b.primary
    if (a.secondary !== b.secondary) return a.secondary - b.secondary
    return a.index - b.index
}

export const getAtRuleOrder = (query: string, index: number) => {
    const normalized = query.trim().toLowerCase()
    if (!normalized.startsWith('@media')) return { group: 4, primary: 0, secondary: 0, index }

    const minMatch = normalized.match(/min-width\s*:\s*(\d+(?:\.\d+)?)px/)
    const maxMatch = normalized.match(/max-width\s*:\s*(\d+(?:\.\d+)?)px/)
    const min = minMatch ? Number(minMatch[1]) : null
    const max = maxMatch ? Number(maxMatch[1]) : null

    if (min !== null && max !== null) {
        return { group: 1, primary: min, secondary: max, index }
    }
    if (max !== null) {
        return { group: 0, primary: -max, secondary: 0, index }
    }
    if (min !== null) {
        return { group: 2, primary: min, secondary: 0, index }
    }
    return { group: 3, primary: 0, secondary: 0, index }
}
