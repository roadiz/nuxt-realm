import { describe, expect, it } from 'vitest'
import {
    getRealmCredentials,
    hasRealmCredentials,
    isEmptyRealmSession,
    MAX_REALM_PATHS,
    normalizeRealmPath,
    toRealmState,
    withRealmPath,
} from '../src/runtime/utils/realm'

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
        const paths = { '/a': '/api/realms/1' }

        expect(withRealmPath(paths, '/b/', '/api/realms/2')).toEqual({ '/a': '/api/realms/1', '/b': '/api/realms/2' })
        expect(paths).toEqual({ '/a': '/api/realms/1' })
    })

    it('keeps the most recent paths only', () => {
        let paths: Record<string, string> = {}

        for (let i = 0; i < MAX_REALM_PATHS + 5; i++) paths = withRealmPath(paths, `/page-${i}`, '/api/realms/1')

        expect(Object.keys(paths)).toHaveLength(MAX_REALM_PATHS)
        expect(paths['/page-0']).toBeUndefined()
        expect(paths[`/page-${MAX_REALM_PATHS + 4}`]).toBe('/api/realms/1')
    })

    it('moves an existing path to the most recent position', () => {
        const paths = withRealmPath({ '/a': '/api/realms/1', '/b': '/api/realms/1' }, '/a', '/api/realms/2')

        expect(Object.keys(paths)).toEqual(['/b', '/a'])
        expect(paths['/a']).toBe('/api/realms/2')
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

    it('tells whether credentials are stored', () => {
        expect(hasRealmCredentials({ passwords: { '/api/realms/1': 'secret' } }, '/api/realms/1')).toBe(true)
        expect(hasRealmCredentials({ passwords: { '/api/realms/1': 'secret' } }, '/api/realms/2')).toBe(false)
        expect(hasRealmCredentials({ token: 'jwt' }, '/api/realms/2')).toBe(true)
        expect(isEmptyRealmSession({ paths: { '/a': '/api/realms/1' } })).toBe(true)
        expect(isEmptyRealmSession({ token: 'jwt' })).toBe(false)
    })
})
