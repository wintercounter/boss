import { expect } from 'vitest'

test('attrs follows intrinsic, polymorphic, wrapped and prepared targets without admitting CSS or typos', async ({ $ }) => {
    const { formattedDiagnostics } = await $.typeTest({
        parse: `$$.AttrsInput = $$.$({ as: 'input', attrs: { size: 12 } }); $$.AttrsOpaque = $$.$({ as: custom })`,
        files: {
            'case.tsx': `import { $$, type BossAttrs } from './bo$$'
const input = <$$.input width={200} attrs={{ size: 12, width: 20, checked: true }} />
const img = <$$.img width={200} attrs={{ width: 20, height: '30', color: 'blue' }} />
const link = <$$.a attrs={{ href: '/docs' }} />
const svg = <$$.svg attrs={{ viewBox: '0 0 24 24', width: 24 }} />
const asInput = <$$ as="input" attrs={{ size: 12 }} />
const override = <$$.button as="a" attrs={{ href: '/docs' }} />
const wrapped = <$$ as={$$.input} attrs={{ size: 12 }} />
const prepared = <$$.AttrsInput attrs={{ size: 12 }} />
const preparedOverride = <$$.AttrsInput as="a" attrs={{ href: '/docs' }} />
const helper = $$.$({ as: 'input', attrs: { size: 12 } })
const nullAttrs = <$$.input attrs={null} />
const undefinedAttrs = <$$.input attrs={undefined} />
const refContract = <$$.input ref={{ current: null }} attrs={{ ref: { current: null } }} />
const custom = (props: { customRequired: string; render?: import('react').JSX.Element }) => null
const customDefault = <$$ as={custom} customRequired="ok" attrs={{ onClick: (event: MouseEvent) => event.preventDefault() }} />
const inputAttrs: BossAttrs<'input'> = { size: 12, checked: true }
const customWitness = <$$ as={custom} customRequired="ok" attrs={inputAttrs} />
const helperWitness = $$.$({ as: custom, customRequired: 'ok', attrs: inputAttrs })
const spreadWitness = <$$ {...helperWitness} />
const preparedWitness = <$$.AttrsOpaque attrs={inputAttrs} />
const preparedWrappedWitness = <$$ as={$$.AttrsOpaque} attrs={inputAttrs} />
const erasedRender = <$$ as={custom} customRequired="ok" render={<input />} attrs={inputAttrs} />
const dataAttrs = <$$.button attrs={{ 'data-test': 'yes', 'aria-label': 'save' }} />
// @ts-expect-error input-only native size cannot target a button
const buttonSize = <$$.button attrs={{ size: 12 }} />
// @ts-expect-error attrs cannot change the inferred target
const defaultHref = <$$ attrs={{ href: '/docs' }} />
// @ts-expect-error anchor-only href cannot target a button
const buttonHref = <$$.button attrs={{ href: '/docs' }} />
// @ts-expect-error actual as override wins the named element
const overrideSize = <$$.input as="button" attrs={{ size: 12 }} />
// @ts-expect-error wrapper must retain input target
const wrapperHref = <$$ as={$$.input} attrs={{ href: '/docs' }} />
// @ts-expect-error prepared target must retain input checks
const preparedHref = <$$.AttrsInput attrs={{ href: '/docs' }} />
// @ts-expect-error SVG attributes do not belong on HTML button
const buttonSvg = <$$.button attrs={{ viewBox: '0 0 1 1' }} />
// @ts-expect-error native size is numeric, unlike Boss font-size tokens
const stringSize = <$$.input attrs={{ size: 'sm' }} />
// @ts-expect-error native boolean cannot be a pseudo style object
const pseudoAttrs = <$$.input attrs={{ checked: { color: 'red' } }} />
// @ts-expect-error CSS does not belong inside attrs
const cssAttrs = <$$.input attrs={{ padding: 12 }} />
// @ts-expect-error typo
const typoAttrs = <$$.input attrs={{ widht: 12 }} />
const variableTypo = { width: 10, widht: 12 }
// @ts-expect-error exact validation also checks variables
const spreadTypo = <$$.input attrs={variableTypo} />
// @ts-expect-error custom component props stay top-level
const customProps = <$$ as={custom} customRequired="ok" attrs={{ customRequired: 'no' }} />
// @ts-expect-error an opaque component does not imply input
const opaque = <$$ as={custom} customRequired="ok" attrs={{ size: 12 }} />
// @ts-expect-error JSX elements erase the render target, requiring a root witness
const opaqueRender = <$$ as={custom} customRequired="ok" render={<input />} attrs={{ size: 12 }} />
// @ts-expect-error witness preserves native validation
const badWitness: BossAttrs<'input'> = { size: 'sm' }
`,
        },
    })
    expect(formattedDiagnostics).toBe('')
}, 20000)


test('attrs uses installed React HTML and SVG declarations', async ({ $ }) => {
    const { formattedDiagnostics } = await $.typeTest({
        moduleStubs: {
            react: `import React = require('${process.cwd()}/node_modules/@types/react/index'); export = React`,
        },
        files: {
            'case.tsx': `import { $$, type BossAttrs } from './bo$$'
const input = <$$.input width={200} attrs={{ size: 12, autoComplete: 'email', width: 20, onChange: event => event.currentTarget.checkValidity() }} />
const svg = <$$ as="svg" attrs={{ viewBox: '0 0 24 24', preserveAspectRatio: 'xMidYMid meet' }} />
const anchor = <$$.button as="a" attrs={{ href: '/docs' }} />
const asEvent = <$$ as="input" attrs={{ onChange: (event: import('react').ChangeEvent<HTMLInputElement>) => event.currentTarget.checkValidity() }} />
const wrapped = <$$ as={$$.input} attrs={{ size: 12 }} />
const Opaque = (props: { customRequired: string; render?: import('react').ReactElement }) => null
const inputAttrs: BossAttrs<'input'> = { size: 12, checked: true }
const witness = <$$ as={Opaque} customRequired="ok" render={<input />} attrs={inputAttrs} />
const ref = <$$.input attrs={{ ref: (node: HTMLInputElement | null) => {} }} />
// @ts-expect-error input-only native size cannot target a button
const buttonSize = <$$.button attrs={{ size: 12 }} />
// @ts-expect-error anchor-only href cannot target a button
const buttonHref = <$$.button attrs={{ href: '/docs' }} />
// @ts-expect-error bad SVG attribute
const buttonSvg = <$$.button attrs={{ viewBox: '0 0 1 1' }} />
// @ts-expect-error explicit intrinsic takes priority over an incompatible root witness
const badWitnessRoot = <$$.button attrs={inputAttrs} />
// @ts-expect-error CSS does not belong inside attrs
const css = <$$.input attrs={{ padding: 12 }} />
// @ts-expect-error typo
const typo = <$$.input attrs={{ widht: 12 }} />
// @ts-expect-error wrong input ref
const badRef = <$$.input attrs={{ ref: (node: HTMLAnchorElement | null) => {} }} />
`,
        },
    })
    expect(formattedDiagnostics).toBe('')
}, 20000)
