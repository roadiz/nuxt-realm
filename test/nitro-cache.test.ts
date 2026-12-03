import { describe, expect, it } from 'vitest'
import { getCachingRouteRules, getNitropackVersion, isOlderVersion } from '../src/nitro-cache'

describe('isOlderVersion', () => {
    it('compares major, minor and patch numbers', () => {
        expect(isOlderVersion('2.13.6', '2.14.0')).toBe(true)
        expect(isOlderVersion('2.9.10', '2.14.0')).toBe(true)
        expect(isOlderVersion('2.14.0', '2.14.0')).toBe(false)
        expect(isOlderVersion('2.14.1', '2.14.0')).toBe(false)
        expect(isOlderVersion('3.0.0-rc.1', '2.14.0')).toBe(false)
    })

    it('is false when a version cannot be read', () => {
        expect(isOlderVersion('latest', '2.14.0')).toBe(false)
        expect(isOlderVersion('2.13.6', '')).toBe(false)
    })
})

describe('getCachingRouteRules', () => {
    it('lists the rules caching with Nitro', () => {
        expect(getCachingRouteRules({
            '/a/**': { swr: 60 },
            '/b/**': { isr: true },
            '/c/**': { cache: { maxAge: 60 } },
            '/d/**': { swr: false, cache: false },
            '/e/**': {},
        })).toEqual(['/a/**', '/b/**', '/c/**'])
    })

    it('skips the ignored patterns and no rules', () => {
        expect(getCachingRouteRules({ '/api/_realm/**': { swr: true } }, ['/api/_realm/**'])).toEqual([])
        expect(getCachingRouteRules(undefined)).toEqual([])
    })
})

describe('getNitropackVersion', () => {
    it('resolves the nitropack version used by Nuxt', () => {
        expect(getNitropackVersion(process.cwd())).toMatch(/^2\.\d+\.\d+/)
    })

    it('is undefined without Nuxt', () => {
        expect(getNitropackVersion('/')).toBeUndefined()
    })
})
