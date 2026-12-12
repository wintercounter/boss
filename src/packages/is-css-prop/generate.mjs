import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'

const require = createRequire(import.meta.url)
const version = require('jsdom/package.json').version
if (version !== require('./package.json').devDependencies.jsdom) {
    throw new Error('Install the pinned jsdom version in src/packages/is-css-prop before regenerating.')
}

const { window } = new JSDOM()
const names = new Set()
try {
    const style = window.document.createElement('div').style
    for (let target = style; target && target !== Object.prototype; target = Object.getPrototypeOf(target)) {
        for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(target))) {
            // cssText serializes a declaration block. cssFloat is a real property alias.
            if (descriptor.get && descriptor.set && name !== 'cssText' && !name.startsWith('_')) names.add(name)
        }
    }
} finally {
    window.close()
}

const file = new URL('./properties.js', import.meta.url)
const source = `// Generated from jsdom ${version} by generate.mjs. Run npm run build to refresh.
export default new Set(${JSON.stringify([...names].sort(), null, 4)})
`
if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== source) throw new Error('Run npm run build to update properties.js.')
} else {
    writeFileSync(file, source)
}
