import { describe, expect } from 'vitest'
import * as resetServer from '@/reset/server'

describe('reset', () => {
    test('injects reset css when enabled', async ({ $ }) => {
        const api = await $.createServerApi({
            plugins: [resetServer],
        })

        expect(api.css.text).toContain('@layer reset')
        expect(api.css.text).toContain('Modern CSS Reset')
        expect(api.css.text).toContain('animation-duration: 0s !important')
        expect(api.css.text).toContain('transition-duration: 0s !important')
    })

    test('does not inject reset css by default in tests', async ({ $ }) => {
        const api = await $.createServerApi({
            plugins: [...$.essentialsServer],
        })

        expect(api.css.text).not.toContain('@layer reset')
    })
})
