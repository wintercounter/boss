import { expect, test } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
import { parseSync } from '@swc/core'

test('the PostCSS entry runtime graph declares its external dependencies', () => {
    const root = path.resolve(import.meta.dirname, '..')
    const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
    const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
    const declared = new Set([...Object.keys(manifest.dependencies), ...Object.keys(manifest.peerDependencies ?? {})])
    const builtins = new Set(builtinModules.map(name => name.replace(/^node:/, '')))
    const visited = new Set<string>()
    const external = new Set<string>()
    const visit = (file: string) => {
        if (visited.has(file)) return
        visited.add(file)
        const source = parseSync(readFileSync(file, 'utf8'), { syntax: 'typescript', tsx: file.endsWith('.tsx') })
        const dependency = (specifier: string) => {
            if (specifier.startsWith('node:') || builtins.has(specifier)) return
            if (specifier.startsWith('.') || specifier.startsWith('@/')) {
                const target = specifier.startsWith('@/') ? path.join(root, 'src', specifier.slice(2)) : path.resolve(path.dirname(file), specifier)
                const stem = target.replace(/\.[cm]?js$/, '')
                const resolved = [target, `${stem}.ts`, `${stem}.tsx`, `${stem}/index.ts`].find(candidate => existsSync(candidate) && !candidate.endsWith('.d.ts'))
                if (resolved) visit(resolved)
                return
            }
            const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]
            if (name !== manifest.name) external.add(name)
        }
        const walk = (node: any) => {
            if (!node || typeof node !== 'object') return
            if (['ImportDeclaration', 'ExportAllDeclaration', 'ExportNamedDeclaration'].includes(node.type) && !node.typeOnly && node.source) dependency(node.source.value)
            if (node.type === 'CallExpression' && (node.callee?.type === 'Import' || node.callee?.type === 'Identifier' && node.callee.value === 'require')) {
                const argument = node.arguments?.[0]?.expression
                if (argument?.type === 'StringLiteral') dependency(argument.value)
            }
            for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value)
        }
        walk(source)
    }
    visit(path.join(root, 'src/postcss/index.ts'))
    expect(visited.size).toBeGreaterThan(10)
    expect([...external].filter(name => !declared.has(name))).toEqual([])
    // The dependency graph must survive a production-only installation, including
    // lockfile consumers which omit entries marked as development dependencies.
    expect(lock.packages[''].dependencies.postcss).toBe(manifest.dependencies.postcss)
    expect(lock.packages['node_modules/postcss'].dev).not.toBe(true)
    expect(lock.packages['node_modules/nanoid'].dev).not.toBe(true)
})
