import properties from './properties.js'

const webkitPrefix = /^(?:[Ww]ebkit[A-Z]|-webkit-[\s\S])/

export default function isCSSProp(tag, prop) {
    // Reserve WebKit CSS names consistently across browser and server style implementations.
    return properties.has(prop) || webkitPrefix.test(prop)
}
