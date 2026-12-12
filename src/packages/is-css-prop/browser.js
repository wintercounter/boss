const cache = {}
const webkitPrefix = /^(?:[Ww]ebkit[A-Z]|-webkit-[\s\S])/

export default function isCSSProp(tag, prop) {
    const tagEntry = (cache[tag] ??= {})
    if (tagEntry[prop] !== undefined) return tagEntry[prop]

    // Reserve WebKit CSS names consistently across browser and server style implementations.
    if (webkitPrefix.test(prop)) return (tagEntry[prop] = true)

    tagEntry.$el ??= document.createElement(tag)
    tagEntry[prop] = prop in tagEntry.$el.style

    return tagEntry[prop]
}
