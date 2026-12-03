import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

/**
 * First nitropack version whose cached handlers never store a `private` response (`swr`, `isr`, `cache` route
 * rules) nor serve a pending one to another request: the module relies on it for the pages rendered with a realm
 * session.
 */
export const MIN_SAFE_NITROPACK_VERSION = '2.14.0'

interface CacheRouteRule {
    cache?: unknown
    swr?: unknown
    isr?: unknown
}

function parseVersion(version: string): number[] | undefined {
    const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim())

    return match ? match.slice(1).map(Number) : undefined
}

/**
 * Whether `version` is lower than `min` (`major.minor.patch`, pre-release ignored). False when either can't be read.
 */
export function isOlderVersion(version: string, min: string): boolean {
    const a = parseVersion(version)
    const b = parseVersion(min)

    if (!a || !b) return false

    for (let i = 0; i < 3; i++) {
        if (a[i]! !== b[i]!) return a[i]! < b[i]!
    }

    return false
}

/**
 * Patterns of the route rules that cache responses with Nitro (`cache`, `swr`, `isr`), `ignored` ones excepted.
 */
export function getCachingRouteRules(routeRules: Record<string, CacheRouteRule> | undefined, ignored: readonly string[] = []): string[] {
    return Object.entries(routeRules || {})
        .filter(([pattern, rule]) => !ignored.includes(pattern) && !!rule && [rule.cache, rule.swr, rule.isr].some(value => value !== undefined && value !== false))
        .map(([pattern]) => pattern)
}

/**
 * Version of the nitropack package Nuxt uses, resolved from the project. Undefined when it can't be found
 * (i.e. a Nuxt version built on another Nitro package).
 */
export function getNitropackVersion(rootDir: string): string | undefined {
    try {
        const nuxtPackage = createRequire(join(rootDir, 'package.json')).resolve('nuxt/package.json')
        const nitroPackage = createRequire(nuxtPackage).resolve('nitropack/package.json')

        return JSON.parse(readFileSync(nitroPackage, 'utf8')).version
    }
    catch {
        return undefined
    }
}
