import { describe, expect, it } from 'vitest'
import type { RealmSessionData } from '../src/runtime/types'
import {
    fitRealmSession,
    getRealmCredentials,
    hasRealmCredentials,
    isEmptyRealmSession,
    isJwtExpired,
    isValidRealmPath,
    MAX_REALM_PATH_LENGTH,
    MAX_REALM_PATHS,
    MAX_REALM_SESSION_LENGTH,
    normalizeRealmPath,
    toRealmState,
    withoutRealmToken,
    withRealmPassword,
    withRealmPath,
} from '../src/runtime/utils/realm'

function jwt(payload: Record<string, unknown>) {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

    return `${encode({ alg: 'RS256' })}.${encode(payload)}.signature`
}

describe('normalizeRealmPath', () => {
    it('adds a leading slash and removes the trailing one, the query and the hash', () => {
        expect(normalizeRealmPath('fr/page/')).toBe('/fr/page')
        expect(normalizeRealmPath('/fr/page?foo=bar#baz')).toBe('/fr/page')
        expect(normalizeRealmPath('/')).toBe('/')
        expect(normalizeRealmPath('')).toBe('/')
    })
})

describe('withRealmPath', () => {
    it('maps a normalized path to a realm without mutating the input', () => {
        const data = { passwords: { '/api/realms/1': 'secret' }, paths: { '/a': '/api/realms/1' } }

        expect(withRealmPath(data, '/b/', '/api/realms/2')).toEqual({
            passwords: { '/api/realms/1': 'secret' },
            paths: { '/a': '/api/realms/1', '/b': '/api/realms/2' },
        })
        expect(data.paths).toEqual({ '/a': '/api/realms/1' })
    })

    it('keeps the most recent paths only', () => {
        let data: RealmSessionData = {}

        for (let i = 0; i < MAX_REALM_PATHS + 5; i++) data = withRealmPath(data, `/page-${i}`, '/api/realms/1')!

        const paths = data.paths!

        expect(Object.keys(paths)).toHaveLength(MAX_REALM_PATHS)
        expect(paths['/page-0']).toBeUndefined()
        expect(paths[`/page-${MAX_REALM_PATHS + 4}`]).toBe('/api/realms/1')
    })

    it('moves an existing path to the most recent position', () => {
        const paths = withRealmPath({ paths: { '/a': '/api/realms/1', '/b': '/api/realms/1' } }, '/a', '/api/realms/2')!.paths!

        expect(Object.keys(paths)).toEqual(['/b', '/a'])
        expect(paths['/a']).toBe('/api/realms/2')
    })

    it('drops the oldest paths to keep the session under the size budget', () => {
        let data: RealmSessionData = { token: 'x'.repeat(900) }

        for (let i = 0; i < MAX_REALM_PATHS; i++) {
            data = withRealmPath(data, `/${'long-path-segment/'.repeat(12)}${i}`, '/api/realms/1')!
        }

        const paths = Object.keys(data.paths!)

        expect(JSON.stringify(data).length).toBeLessThanOrEqual(MAX_REALM_SESSION_LENGTH)
        expect(paths.length).toBeLessThan(MAX_REALM_PATHS)
        expect(paths.at(-1)).toMatch(/19$/)
    })

    it('returns nothing when the session cannot fit', () => {
        expect(withRealmPath({ token: 'x'.repeat(MAX_REALM_SESSION_LENGTH) }, '/a', '/api/realms/1')).toBeUndefined()
    })
})

describe('fitRealmSession', () => {
    it('may drop every path, but not the credentials', () => {
        const data = { token: 'x'.repeat(MAX_REALM_SESSION_LENGTH - 30), paths: { '/a': '/api/realms/1', '/b': '/api/realms/1' } }

        expect(fitRealmSession(data)).toEqual({ token: data.token, paths: {} })
        expect(fitRealmSession({ token: 'x'.repeat(MAX_REALM_SESSION_LENGTH) })).toBeUndefined()
    })

    it('then drops the oldest passwords of the realms no kept path refers to', () => {
        const passwords = Object.fromEntries(
            Array.from({ length: 60 }, (_, i) => [`/api/realms/${i}`, 'p'.repeat(40)]),
        )
        const data = fitRealmSession({ passwords, paths: { '/a': '/api/realms/0' } }, 1)!

        expect(JSON.stringify(data).length).toBeLessThanOrEqual(MAX_REALM_SESSION_LENGTH)
        expect(data.paths).toEqual({ '/a': '/api/realms/0' })
        // referenced by the kept path
        expect(data.passwords!['/api/realms/0']).toBeDefined()
        expect(data.passwords!['/api/realms/1']).toBeUndefined()
        expect(data.passwords!['/api/realms/59']).toBeDefined()
    })

    it('lets a new realm password in once the session is full of passwords', () => {
        let data: RealmSessionData = {}

        for (let i = 0; i < 60; i++) {
            data = withRealmPath(withRealmPassword(data, `/api/realms/${i}`, 'p'.repeat(40)), `/page-${i}`, `/api/realms/${i}`)!
        }

        expect(data).toBeDefined()
        expect(JSON.stringify(data).length).toBeLessThanOrEqual(MAX_REALM_SESSION_LENGTH)
        expect(data.paths!['/page-59']).toBe('/api/realms/59')
        expect(data.passwords!['/api/realms/59']).toBeDefined()
    })
})

describe('withRealmPassword', () => {
    it('moves the password to the most recent position', () => {
        const data = withRealmPassword({ passwords: { '/api/realms/1': 'a', '/api/realms/2': 'b' } }, '/api/realms/1', 'c')

        expect(Object.entries(data.passwords!)).toEqual([['/api/realms/2', 'b'], ['/api/realms/1', 'c']])
    })
})

describe('withoutRealmToken', () => {
    it('forgets the token and the paths that relied on it', () => {
        const data = {
            passwords: { '/api/realms/1': 'secret' },
            token: 'jwt',
            paths: { '/protected': '/api/realms/1', '/members': '/api/realms/2' },
        }

        expect(withoutRealmToken(data)).toEqual({
            passwords: { '/api/realms/1': 'secret' },
            token: undefined,
            paths: { '/protected': '/api/realms/1' },
        })
        expect(data.paths['/members']).toBe('/api/realms/2')
    })
})

describe('isValidRealmPath', () => {
    it('accepts non-empty strings up to the maximum length', () => {
        expect(isValidRealmPath('/a')).toBe(true)
        expect(isValidRealmPath('/' + 'a'.repeat(MAX_REALM_PATH_LENGTH))).toBe(false)
        expect(isValidRealmPath('')).toBe(false)
        expect(isValidRealmPath(42)).toBe(false)
    })
})

describe('isJwtExpired', () => {
    const now = Date.UTC(2026, 0, 1)

    it('reads the exp claim', () => {
        expect(isJwtExpired(jwt({ exp: now / 1000 + 3600 }), now)).toBe(false)
        expect(isJwtExpired(jwt({ exp: now / 1000 - 1 }), now)).toBe(true)
        // leeway
        expect(isJwtExpired(jwt({ exp: now / 1000 + 5 }), now)).toBe(true)
    })

    it('keeps a token without exp and drops an unreadable one', () => {
        expect(isJwtExpired(jwt({ username: 'u' }), now)).toBe(false)
        expect(isJwtExpired('not-a-jwt', now)).toBe(true)
        expect(isJwtExpired('a.%%%.c', now)).toBe(true)
    })
})

describe('getRealmCredentials', () => {
    const data = {
        passwords: { '/api/realms/1': 'secret' },
        token: 'jwt',
        paths: { '/protected': '/api/realms/1', '/members': '/api/realms/2' },
    }

    it('returns the password of the realm mapped to the path', () => {
        expect(getRealmCredentials(data, '/protected/')).toEqual({ password: 'secret' })
    })

    it('returns the user token for a realm without password', () => {
        expect(getRealmCredentials(data, '/members')).toEqual({ token: 'jwt' })
    })

    it('returns nothing for a path without realm', () => {
        expect(getRealmCredentials(data, '/public')).toBeUndefined()
        expect(getRealmCredentials(undefined, '/protected')).toBeUndefined()
        expect(getRealmCredentials({ paths: { '/members': '/api/realms/2' } }, '/members')).toBeUndefined()
    })
})

describe('session helpers', () => {
    it('exposes no secret in the public state', () => {
        const state = toRealmState({ passwords: { '/api/realms/1': 'secret' }, token: 'jwt', paths: { '/a': '/api/realms/1' } })

        expect(state).toEqual({ loggedIn: true, realms: ['/api/realms/1'], paths: { '/a': '/api/realms/1' } })
        expect(JSON.stringify(state)).not.toMatch(/secret|jwt/)
    })

    it('exposes only the paths whose requests still carry credentials', () => {
        const paths = { '/protected': '/api/realms/1', '/members': '/api/realms/2' }

        expect(toRealmState({ passwords: { '/api/realms/1': 'secret' }, paths }).paths).toEqual({ '/protected': '/api/realms/1' })
        expect(toRealmState({ token: 'jwt', paths }).paths).toEqual(paths)
        expect(toRealmState().paths).toEqual({})
    })

    it('tells whether credentials are stored', () => {
        expect(hasRealmCredentials({ passwords: { '/api/realms/1': 'secret' } }, '/api/realms/1')).toBe(true)
        expect(hasRealmCredentials({ passwords: { '/api/realms/1': 'secret' } }, '/api/realms/2')).toBe(false)
        expect(hasRealmCredentials({ token: 'jwt' }, '/api/realms/2')).toBe(true)
        expect(isEmptyRealmSession({ paths: { '/a': '/api/realms/1' } })).toBe(true)
        expect(isEmptyRealmSession({ token: 'jwt' })).toBe(false)
    })
})
