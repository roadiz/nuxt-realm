// @ts-check
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

export default createConfigForNuxt({
    features: {
        tooling: true,
        stylistic: {
            indent: 4,
        },
    },
    dirs: {
        src: ['./playground'],
    },
}).append({
    ignores: ['dist', '.nuxt', 'playground/.nuxt', 'playground/.output'],
})
