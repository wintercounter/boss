import { AsyncLocalStorage } from 'node:async_hooks'
import { compareAtRuleOrder, getAtRuleOrder } from './strategy/runtime-only/order'
import { setServerCSSSink } from './strategy/runtime-only/ssr-bridge'

type QueryRule = { css: string; order: ReturnType<typeof getAtRuleOrder> }
type Collection = { globals: string[]; base: string[]; queries: QueryRule[]; inserted: Set<string> }
const requests = new AsyncLocalStorage<Collection>()

// This module is server-only and opt-in. The browser runtime owns no request state.
setServerCSSSink((css, query, globals, key = css) => {
    const request = requests.getStore()
    if (!request) return false
    if (!globals) {
        if (request.inserted.has(key)) return true
        request.inserted.add(key)
    }
    if (globals) request.globals.push(css)
    else if (query) request.queries.push({ css, order: getAtRuleOrder(query, request.queries.length) })
    else request.base.push(css)
    return true
})

export type BossSSROptions = {
    /** Explicit document-global CSS. No CSS payloads are retained between requests. */
    globals?: string
}
export type BossSSRResult<T> = { result: T; css: string }

// HTML raw-text termination must be guarded, but '<' in CSS range queries stays
// untouched. CSS hex-escaping just the dangerous '<' preserves string values.
const styleSafeCSS = (css: string) => css.replace(/<\/style(?=[\t\n\f\r />])/gi, match => `\\3c ${match.slice(1)}`)

/** Collect runtime CSS while awaiting a complete render, including Suspense.
 * Include the returned CSS before first paint. This helper never transforms HTML.
 * Request-local rule dedupe matches the browser; existing stylesheet rules may
 * be repeated. No generated stylesheet or static rule registry is consulted.
 */
export async function withBossSSR<T>(render: () => T | Promise<T>, options: BossSSROptions = {}): Promise<BossSSRResult<T>> {
    const request: Collection = { globals: options.globals ? [options.globals] : [], base: [], queries: [], inserted: new Set() }
    return requests.run(request, async () => {
        const result = await render()
        const queries = request.queries.sort((a, b) => compareAtRuleOrder(a.order, b.order))
        const css = [...request.globals, ...request.base, ...queries.map(rule => rule.css)].join('\n')
        return { result, css: styleSafeCSS(css) }
    })
}
