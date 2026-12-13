import fs from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, vi } from 'vitest'

import * as fontsourceServer from './server'

const createJsonResponse = (data: unknown) => ({
    ok: true,
    status: 200,
    json: async () => data,
    text: async () => JSON.stringify(data),
    arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(data)).buffer,
})

const createTextResponse = (text: string) => ({
    ok: true,
    status: 200,
    json: async () => JSON.parse(text),
    text: async () => text,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer,
})

const createBinaryResponse = (bytes: ArrayBuffer) => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true }),
    text: async () => '',
    arrayBuffer: async () => bytes,
})

const CDN = 'https://cdn.jsdelivr.net/npm'

const createErrorResponse = () => ({
    ok: false,
    status: 404,
    statusText: 'Not Found',
    json: async () => ({}),
    text: async () => '',
    arrayBuffer: async () => new ArrayBuffer(0),
})

// Mirrors the Fontsource 5.3.1 subset CSS layout, which has no unicode-range.
const createSubsetCss = (family: string, id: string, subset: string, range?: string, style = 'normal') => {
    const base = `${id}-${subset}-400-${style}`
    const rangeLine = range ? `\n  unicode-range: ${range};` : ''
    return `/* ${base} */\n@font-face {\n  font-family: '${family}';\n  font-style: ${style};\n  font-display: swap;\n  font-weight: 400;\n  src: url(./files/${base}.woff2) format('woff2'), url(./files/${base}.woff) format('woff');${rangeLine}\n}`
}

const createFontsourceFetch = (routes: Record<string, () => unknown>, serveFiles = true) => {
    const calls: string[] = []
    const fetchMock = vi.fn(async url => {
        const urlString = typeof url === 'string' ? url : (url?.url ?? url?.href)
        calls.push(urlString)
        if (Object.hasOwn(routes, urlString)) return routes[urlString]()
        if (serveFiles && urlString.includes('/files/')) {
            return createBinaryResponse(new TextEncoder().encode('fontdata').buffer)
        }
        throw new Error(`Unexpected fetch: ${urlString}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    return calls
}

const getFaces = (cssText: string) =>
    (cssText.match(/@font-face\s*{[^}]*}/g) ?? []).map(block => ({
        family: block.match(/font-family:\s*'([^']+)'/)?.[1],
        src: block.match(/url\("([^"]+)"\)/)?.[1],
        range: block.match(/unicode-range:\s*([^;]+);/)?.[1] ?? null,
        rangeCount: (block.match(/unicode-range\s*:/g) ?? []).length,
    }))

const prepareFolder = async (folder: string) => {
    const root = path.join(process.cwd(), folder)
    await fs.rm(root, { recursive: true, force: true })
    return { root, stylesheetPath: path.join(root, 'styles.css'), fontsDir: path.join(root, 'fonts') }
}

const sansRanges = { latin: 'U+0000-00FF', 'latin-ext': 'U+0100-024F' }
const serifRanges = { latin: 'U+0020-007E', 'latin-ext': 'U+0100-017F' }

describe('fontsource', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })
    test('emits @import for cdn delivery', async ({ $ }) => {
        const fetchMock = vi.fn(async url => {
            const urlString = typeof url === 'string' ? url : (url?.url ?? url?.href)
            if (urlString === 'https://api.fontsource.org/v1/version/inter') {
                return createJsonResponse({ latest: '1.2.3' })
            }
            throw new Error(`Unexpected fetch: ${urlString}`)
        })

        vi.stubGlobal('fetch', fetchMock)

        const api = await $.createServerApi({
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'Inter',
                    subsets: ['latin'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'cdn',
                },
            ],
        })

        expect(api.css.text).toContain(
            '@import url("https://cdn.jsdelivr.net/npm/@fontsource/inter@1.2.3/latin-400.css");',
        )
    })

    test('rewrites font-face urls and downloads files for local delivery', async ({ $ }) => {
        const folder = '.bo$$-fontsource-test'
        const stylesheetPath = path.join(process.cwd(), folder, 'styles.css')
        const fontsDir = path.join(process.cwd(), folder, 'fonts')
        const fontFolder = path.join(fontsDir, 'inter-1.2.3')
        await fs.rm(path.join(process.cwd(), folder), { recursive: true, force: true })

        const cssUrl = 'https://cdn.jsdelivr.net/npm/@fontsource/inter@1.2.3/latin-400.css'
        const fontUrl = 'https://cdn.jsdelivr.net/npm/@fontsource/inter@1.2.3/files/inter-latin-400-normal.woff2'
        const cssText = `@font-face {\n  font-family: 'Inter';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n  src: url(${fontUrl}) format('woff2');\n}`

        const fetchMock = vi.fn(async url => {
            const urlString = typeof url === 'string' ? url : (url?.url ?? url?.href)
            if (urlString === 'https://api.fontsource.org/v1/version/inter') {
                return createJsonResponse({ latest: '1.2.3' })
            }
            if (urlString === cssUrl) {
                return createTextResponse(cssText)
            }
            if (urlString === fontUrl) {
                return createBinaryResponse(new TextEncoder().encode('fontdata').buffer)
            }
            throw new Error(`Unexpected fetch: ${urlString}`)
        })

        vi.stubGlobal('fetch', fetchMock)

        const api = await $.createServerApi({
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'Inter',
                    subsets: ['latin'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'local',
                },
            ],
            folder,
            stylesheetPath,
        })

        expect(api.css.text).toContain('url("./fonts/inter-1.2.3/inter-latin-400-normal.woff2")')

        const written = await fs.readFile(path.join(fontFolder, 'inter-latin-400-normal.woff2'))
        expect(written.length).toBeGreaterThan(0)

        await fs.rm(path.join(process.cwd(), folder), { recursive: true, force: true })
    })

    test('applies variable axes overrides for local delivery', async ({ $ }) => {
        const folder = '.bo$$-fontsource-variable'
        const stylesheetPath = path.join(process.cwd(), folder, 'styles.css')
        await fs.rm(path.join(process.cwd(), folder), { recursive: true, force: true })

        const cssUrl = 'https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@1.2.3/index.css'
        const fontUrl =
            'https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@1.2.3/files/inter-latin-wght-normal.woff2'
        const cssText = `@font-face {\n  font-family: 'Inter';\n  font-style: normal;\n  font-weight: 100 900;\n  font-display: swap;\n  src: url(${fontUrl}) format('woff2');\n}`

        const fetchMock = vi.fn(async url => {
            const urlString = typeof url === 'string' ? url : (url?.url ?? url?.href)
            if (urlString === 'https://api.fontsource.org/v1/version/inter') {
                return createJsonResponse({ latestVariable: '1.2.3', latest: '1.2.3' })
            }
            if (urlString === cssUrl) {
                return createTextResponse(cssText)
            }
            if (urlString === fontUrl) {
                return createBinaryResponse(new TextEncoder().encode('fontdata').buffer)
            }
            throw new Error(`Unexpected fetch: ${urlString}`)
        })

        vi.stubGlobal('fetch', fetchMock)

        const api = await $.createServerApi({
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'Inter',
                    variable: true,
                    delivery: 'local',
                    variableAxes: {
                        wght: [100, 900],
                        wdth: [75, 125],
                        ital: 1,
                        opsz: [14, 32],
                        slnt: -10,
                    },
                },
            ],
            folder,
            stylesheetPath,
        })

        expect(api.css.text).toContain('font-weight: 100 900')
        expect(api.css.text).toContain('font-stretch: 75% 125%')
        expect(api.css.text).toContain('font-style: italic')
        expect(api.css.text).toContain('font-variation-settings: "opsz" 14')
        expect(api.css.text).toContain('"slnt" -10')

        await fs.rm(path.join(process.cwd(), folder), { recursive: true, force: true })
    })

    const orderCases = [
        ['DM Sans first', ['sans', 'serif']],
        ['DM Serif Display first', ['serif', 'sans']],
    ] as const

    for (const [index, [label, order]] of orderCases.entries()) {
        test(`attaches per-font unicode ranges in font and subset order with ${label}`, async ({ $ }) => {
            const folder = `.bo$$-fontsource-order-${index}`
            const { root, stylesheetPath, fontsDir } = await prepareFolder(folder)
            const fonts = {
                sans: { id: 'dm-sans', family: 'DM Sans', version: `5.3.${101 + index * 2}`, ranges: sansRanges },
                serif: {
                    id: 'dm-serif-display',
                    family: 'DM Serif Display',
                    version: `5.3.${102 + index * 2}`,
                    ranges: serifRanges,
                },
            }
            const subsets = ['latin', 'latin-ext'] as const
            const routes: Record<string, () => unknown> = {}
            for (const font of Object.values(fonts)) {
                const base = `${CDN}/@fontsource/${font.id}@${font.version}`
                routes[`${base}/unicode.json`] = () => createTextResponse(JSON.stringify(font.ranges))
                for (const subset of subsets) {
                    routes[`${base}/${subset}-400.css`] = () =>
                        createTextResponse(createSubsetCss(font.family, font.id, subset))
                }
            }
            const calls = createFontsourceFetch(routes)

            try {
                const api = await $.createServerApi({
                    plugins: [fontsourceServer],
                    fonts: order.map(key => ({
                        name: fonts[key].family,
                        version: fonts[key].version,
                        subsets: [...subsets],
                        weights: [400],
                        styles: ['normal'],
                        delivery: 'local' as const,
                    })),
                    folder,
                    stylesheetPath,
                })

                const expected = order.flatMap(key => {
                    const font = fonts[key]
                    return subsets.map(subset => ({
                        family: font.family,
                        src: `./fonts/${font.id}-${font.version}/${font.id}-${subset}-400-normal.woff2`,
                        range: font.ranges[subset],
                        rangeCount: 1,
                    }))
                })
                expect(getFaces(api.css.text)).toEqual(expected)

                for (const font of Object.values(fonts)) {
                    const unicodeUrl = `${CDN}/@fontsource/${font.id}@${font.version}/unicode.json`
                    expect(calls.filter(call => call === unicodeUrl)).toHaveLength(1)
                    const cached = await fs.readFile(
                        path.join(fontsDir, `${font.id}-${font.version}`, 'unicode.json'),
                        'utf-8',
                    )
                    expect(JSON.parse(cached)).toEqual(font.ranges)
                }
                const fileCalls = calls.filter(call => call.includes('/files/'))
                expect(fileCalls).toHaveLength(8)
                expect(new Set(fileCalls).size).toBe(8)
            } finally {
                await fs.rm(root, { recursive: true, force: true })
            }
        })
    }

    test('keeps default subset, weight and style selection for local delivery', async ({ $ }) => {
        const folder = '.bo$$-fontsource-defaults'
        const { root, stylesheetPath } = await prepareFolder(folder)
        const base = `${CDN}/@fontsource/dm-serif-display@5.3.120`
        const calls = createFontsourceFetch({
            [`${base}/unicode.json`]: () => createTextResponse(JSON.stringify(serifRanges)),
            [`${base}/latin-400-italic.css`]: () =>
                createTextResponse(
                    createSubsetCss('DM Serif Display', 'dm-serif-display', 'latin', undefined, 'italic'),
                ),
            [`${base}/latin-400.css`]: () =>
                createTextResponse(createSubsetCss('DM Serif Display', 'dm-serif-display', 'latin')),
        })

        try {
            const api = await $.createServerApi({
                plugins: [fontsourceServer],
                fonts: [{ name: 'DM Serif Display', version: '5.3.120', delivery: 'local' }],
                folder,
                stylesheetPath,
            })

            expect(calls.filter(call => call.endsWith('.css'))).toEqual([
                `${base}/latin-400-italic.css`,
                `${base}/latin-400.css`,
            ])
            expect(getFaces(api.css.text).map(face => face.range)).toEqual([serifRanges.latin, serifRanges.latin])
        } finally {
            await fs.rm(root, { recursive: true, force: true })
        }
    })

    test('repairs old cached subset css without refetching css or font files', async ({ $ }) => {
        const folder = '.bo$$-fontsource-old-cache'
        const { root, stylesheetPath, fontsDir } = await prepareFolder(folder)
        const fontFolder = path.join(fontsDir, 'dm-sans-5.3.130')
        const cachedCss = createSubsetCss('DM Sans', 'dm-sans', 'latin')
        await fs.mkdir(fontFolder, { recursive: true })
        await fs.writeFile(path.join(fontFolder, 'latin-400.css'), cachedCss)
        await fs.writeFile(path.join(fontFolder, 'dm-sans-latin-400-normal.woff2'), 'fontdata')
        await fs.writeFile(path.join(fontFolder, 'dm-sans-latin-400-normal.woff'), 'fontdata')

        const unicodeUrl = `${CDN}/@fontsource/dm-sans@5.3.130/unicode.json`
        const config = {
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'DM Sans',
                    subsets: ['latin'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'local' as const,
                },
            ],
            folder,
            stylesheetPath,
        }

        try {
            const firstCalls = createFontsourceFetch(
                { [unicodeUrl]: () => createTextResponse(JSON.stringify(sansRanges)) },
                false,
            )
            const first = await $.createServerApi(config)
            expect(firstCalls).toEqual([unicodeUrl])
            expect(getFaces(first.css.text)[0]?.range).toBe(sansRanges.latin)
            expect(await fs.readFile(path.join(fontFolder, 'latin-400.css'), 'utf-8')).toBe(cachedCss)
            expect(JSON.parse(await fs.readFile(path.join(fontFolder, 'unicode.json'), 'utf-8'))).toEqual(sansRanges)

            vi.unstubAllGlobals()
            const secondCalls = createFontsourceFetch({}, false)
            const second = await $.createServerApi(config)
            expect(secondCalls).toEqual([])
            expect(getFaces(second.css.text)[0]?.range).toBe(sansRanges.latin)
        } finally {
            await fs.rm(root, { recursive: true, force: true })
        }
    })

    test('preserves existing ranges and leaves unknown subsets unchanged', async ({ $ }) => {
        const folder = '.bo$$-fontsource-existing-range'
        const { root, stylesheetPath } = await prepareFolder(folder)
        const base = `${CDN}/@fontsource/dm-sans@5.3.140`
        createFontsourceFetch({
            [`${base}/unicode.json`]: () => createTextResponse('{"latin":"U+0000-00FF","__proto__":"U+0000-00FF"}'),
            [`${base}/latin-400.css`]: () =>
                createTextResponse(createSubsetCss('DM Sans', 'dm-sans', 'latin', 'U+0041-005A')),
            [`${base}/toString-400.css`]: () => createTextResponse(createSubsetCss('DM Sans', 'dm-sans', 'toString')),
        })

        try {
            const api = await $.createServerApi({
                plugins: [fontsourceServer],
                fonts: [
                    {
                        name: 'DM Sans',
                        version: '5.3.140',
                        subsets: ['latin', 'toString'],
                        weights: [400],
                        styles: ['normal'],
                        delivery: 'local',
                    },
                ],
                folder,
                stylesheetPath,
            })

            expect(getFaces(api.css.text).map(({ range, rangeCount }) => ({ range, rangeCount }))).toEqual([
                { range: 'U+0041-005A', rangeCount: 1 },
                { range: null, rangeCount: 0 },
            ])
        } finally {
            await fs.rm(root, { recursive: true, force: true })
        }
    })

    test('ignores malformed metadata without caching it and recovers on a later boot', async ({ $ }) => {
        const folder = '.bo$$-fontsource-malformed'
        const { root, stylesheetPath, fontsDir } = await prepareFolder(folder)
        const base = `${CDN}/@fontsource/dm-sans@5.3.150`
        const unicodeUrl = `${base}/unicode.json`
        const unicodeCachePath = path.join(fontsDir, 'dm-sans-5.3.150', 'unicode.json')
        const config = {
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'DM Sans',
                    version: '5.3.150',
                    subsets: ['latin'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'local' as const,
                },
            ],
            folder,
            stylesheetPath,
        }

        try {
            createFontsourceFetch({
                [unicodeUrl]: () => createTextResponse('{"latin":"U+0000-00FF; } body { color: red","latin-ext":42}'),
                [`${base}/latin-400.css`]: () => createTextResponse(createSubsetCss('DM Sans', 'dm-sans', 'latin')),
            })
            const first = await $.createServerApi(config)
            expect(getFaces(first.css.text)[0]?.rangeCount).toBe(0)
            expect(first.css.text).not.toContain('color: red')
            await expect(fs.access(unicodeCachePath)).rejects.toThrow()

            vi.unstubAllGlobals()
            const secondCalls = createFontsourceFetch(
                { [unicodeUrl]: () => createTextResponse(JSON.stringify(sansRanges)) },
                false,
            )
            const second = await $.createServerApi(config)
            expect(secondCalls).toEqual([unicodeUrl])
            expect(getFaces(second.css.text)[0]?.range).toBe(sansRanges.latin)
            expect(JSON.parse(await fs.readFile(unicodeCachePath, 'utf-8'))).toEqual(sansRanges)
        } finally {
            await fs.rm(root, { recursive: true, force: true })
        }
    })

    test('keeps existing output when metadata requests fail and recovers later', async ({ $ }) => {
        const folder = '.bo$$-fontsource-metadata-failure'
        const { root, stylesheetPath } = await prepareFolder(folder)
        const base = `${CDN}/@fontsource/dm-serif-display@5.3.160`
        const unicodeUrl = `${base}/unicode.json`
        const config = {
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'DM Serif Display',
                    version: '5.3.160',
                    subsets: ['latin'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'local' as const,
                },
            ],
            folder,
            stylesheetPath,
        }

        try {
            createFontsourceFetch({
                [unicodeUrl]: () => createErrorResponse(),
                [`${base}/latin-400.css`]: () =>
                    createTextResponse(createSubsetCss('DM Serif Display', 'dm-serif-display', 'latin')),
            })
            const first = await $.createServerApi(config)
            expect(getFaces(first.css.text)).toEqual([
                {
                    family: 'DM Serif Display',
                    src: './fonts/dm-serif-display-5.3.160/dm-serif-display-latin-400-normal.woff2',
                    range: null,
                    rangeCount: 0,
                },
            ])

            vi.unstubAllGlobals()
            createFontsourceFetch({ [unicodeUrl]: () => createTextResponse('not json') }, false)
            const second = await $.createServerApi(config)
            expect(getFaces(second.css.text)[0]?.rangeCount).toBe(0)

            vi.unstubAllGlobals()
            createFontsourceFetch({ [unicodeUrl]: () => createTextResponse(JSON.stringify(serifRanges)) }, false)
            const third = await $.createServerApi(config)
            expect(getFaces(third.css.text)[0]?.range).toBe(serifRanges.latin)
        } finally {
            await fs.rm(root, { recursive: true, force: true })
        }
    })

    test('leaves variable font css and subset selection unchanged', async ({ $ }) => {
        const folder = '.bo$$-fontsource-variable-ranges'
        const { root, stylesheetPath } = await prepareFolder(folder)
        const base = `${CDN}/@fontsource-variable/dm-sans@5.3.170`
        const face = (subset: string, range: string) =>
            `/* dm-sans-${subset}-wght-normal */\n@font-face {\n  font-family: 'DM Sans Variable';\n  font-style: normal;\n  font-display: swap;\n  font-weight: 100 1000;\n  src: url(./files/dm-sans-${subset}-wght-normal.woff2) format('woff2-variations');\n  unicode-range: ${range};\n}`
        const calls = createFontsourceFetch({
            [`${base}/index.css`]: () =>
                createTextResponse(
                    `${face('latin-ext', sansRanges['latin-ext'])}\n\n${face('latin', sansRanges.latin)}`,
                ),
        })

        try {
            const api = await $.createServerApi({
                plugins: [fontsourceServer],
                fonts: [
                    {
                        name: 'DM Sans',
                        variable: true,
                        version: '5.3.170',
                        subsets: ['latin'],
                        delivery: 'local',
                        variableAxes: { wght: [100, 900] },
                    },
                ],
                folder,
                stylesheetPath,
            })

            expect(calls.some(call => call.endsWith('/unicode.json'))).toBe(false)
            expect(getFaces(api.css.text).map(({ range, rangeCount }) => ({ range, rangeCount }))).toEqual([
                { range: sansRanges['latin-ext'], rangeCount: 1 },
                { range: sansRanges.latin, rangeCount: 1 },
            ])
            expect(api.css.text).toContain('font-weight: 100 900')
        } finally {
            await fs.rm(root, { recursive: true, force: true })
        }
    })

    test('inlines multi-subset cdn faces with absolute urls and unicode ranges', async ({ $ }) => {
        const base = `${CDN}/@fontsource/dm-sans@5.3.180`
        const calls = createFontsourceFetch(
            {
                [`${base}/unicode.json`]: () => createTextResponse(JSON.stringify(sansRanges)),
                [`${base}/latin-400.css`]: () => createTextResponse(createSubsetCss('DM Sans', 'dm-sans', 'latin')),
                [`${base}/latin-ext-400.css`]: () =>
                    createTextResponse(createSubsetCss('DM Sans', 'dm-sans', 'latin-ext')),
            },
            false,
        )

        const api = await $.createServerApi({
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'DM Sans',
                    version: '5.3.180',
                    subsets: ['latin', 'latin-ext'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'cdn',
                },
            ],
        })

        expect(api.css.text).not.toContain('@import')
        expect(getFaces(api.css.text)).toEqual([
            {
                family: 'DM Sans',
                src: `${base}/files/dm-sans-latin-400-normal.woff2`,
                range: sansRanges.latin,
                rangeCount: 1,
            },
            {
                family: 'DM Sans',
                src: `${base}/files/dm-sans-latin-ext-400-normal.woff2`,
                range: sansRanges['latin-ext'],
                rangeCount: 1,
            },
        ])
        expect(calls.some(call => call.includes('/files/'))).toBe(false)
    })

    test('falls back to cdn imports when multi-subset metadata is unavailable', async ({ $ }) => {
        const base = `${CDN}/@fontsource/dm-serif-display@5.3.190`
        const calls = createFontsourceFetch({ [`${base}/unicode.json`]: () => createErrorResponse() }, false)

        const api = await $.createServerApi({
            plugins: [fontsourceServer],
            fonts: [
                {
                    name: 'DM Serif Display',
                    version: '5.3.190',
                    subsets: ['latin', 'latin-ext'],
                    weights: [400],
                    styles: ['normal'],
                    delivery: 'cdn',
                },
            ],
        })

        expect(calls).toEqual([`${base}/unicode.json`])
        expect(api.css.text).toContain(`@import url("${base}/latin-400.css");`)
        expect(api.css.text).toContain(`@import url("${base}/latin-ext-400.css");`)
        expect(getFaces(api.css.text)).toEqual([])
    })

    test('keeps default single-subset cdn imports unchanged', async ({ $ }) => {
        const base = `${CDN}/@fontsource/dm-serif-display@5.3.200`
        const calls = createFontsourceFetch({}, false)

        const api = await $.createServerApi({
            plugins: [fontsourceServer],
            fonts: [{ name: 'DM Serif Display', version: '5.3.200' }],
        })

        expect(calls).toEqual([])
        expect(api.css.text).toContain(`@import url("${base}/latin-400-italic.css");`)
        expect(api.css.text).toContain(`@import url("${base}/latin-400.css");`)
        expect(getFaces(api.css.text)).toEqual([])
    })
})
