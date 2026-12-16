// No platform dependencies: browser consumers never import async_hooks.
// The optional server entry installs this sink; without it SSR remains unchanged.
type Sink = (css: string, query: string | null, globals?: boolean, key?: string) => boolean
let sink: Sink | undefined
export const setServerCSSSink = (next: Sink) => { sink = next }
export const collectServerCSS = (css: string, query: string | null, globals = false, key = css) => {
    return sink?.(css, query, globals, key) ?? false
}
