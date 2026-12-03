import type { RoadizSecureRealm } from '@roadiz/types'
import { withLeadingSlash, withoutTrailingSlash } from 'ufo'
import type { RealmCredentials, RealmSessionData, RealmState } from '../types'

/**
 * Maximum number of page paths kept in the session.
 */
export const MAX_REALM_PATHS = 20

/**
 * Maximum length of a page path stored in the session.
 */
export const MAX_REALM_PATH_LENGTH = 256

/**
 * Maximum length of the serialized session data. The session is a cookie, which browsers drop over 4 KB:
 * once sealed (base64 + iron envelope, ~1.33x + ~200 characters), 2500 characters stay under ~3.6 KB.
 */
export const MAX_REALM_SESSION_LENGTH = 2500

/**
 * Request header telling the proxy which page the request is made for.
 */
export const REALM_PATH_HEADER = 'x-roadiz-realm-path'

export const PRIVATE_CACHE_CONTROL = 'private, no-cache, no-store, must-revalidate'

export function isPasswordScheme(realm: RoadizSecureRealm): boolean {
    return realm.authenticationScheme === 'PasswordQuery'
}

export function isBearerScheme(realm: RoadizSecureRealm): boolean {
    return realm.authenticationScheme === 'Bearer'
}

export function normalizeRealmPath(path: string): string {
    return withLeadingSlash(withoutTrailingSlash(path.split(/[?#]/)[0]))
}

export function isValidRealmPath(path: unknown): path is string {
    return typeof path === 'string' && !!path && path.length <= MAX_REALM_PATH_LENGTH
}

/**
 * Drops the oldest page paths until the session fits in `MAX_REALM_SESSION_LENGTH` characters,
 * keeping at least the `keepPaths` most recent ones. Returns `undefined` when it can't fit.
 */
export function fitRealmSession(data: RealmSessionData, keepPaths = 0): RealmSessionData | undefined {
    let next = data

    while (JSON.stringify(next).length > MAX_REALM_SESSION_LENGTH) {
        const paths = Object.entries(next.paths || {})

        if (paths.length <= keepPaths) return

        next = { ...next, paths: Object.fromEntries(paths.slice(1)) }
    }

    return next
}

/**
 * Returns a copy of `data` with `path` mapped to `realmId`. The oldest paths are dropped to keep the session
 * under `MAX_REALM_PATHS` entries and `MAX_REALM_SESSION_LENGTH` characters.
 * Returns `undefined` when the session can't fit, even with this path only.
 */
export function withRealmPath(data: RealmSessionData | undefined, path: string, realmId: string): RealmSessionData | undefined {
    const key = normalizeRealmPath(path)
    const entries = Object.entries(data?.paths || {}).filter(([entryPath]) => entryPath !== key)

    entries.push([key, realmId])

    return fitRealmSession({ ...data, paths: Object.fromEntries(entries.slice(-MAX_REALM_PATHS)) }, 1)
}

/**
 * Tells whether a JWT is expired (or unreadable), from its `exp` claim. The signature is not checked:
 * the token comes from the Roadiz API, which checks it.
 */
export function isJwtExpired(token: string, now = Date.now(), leewaySeconds = 10): boolean {
    try {
        const payload = token.split('.')[1]

        if (!payload) return true

        const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))

        return typeof exp === 'number' && exp * 1000 <= now + leewaySeconds * 1000
    }
    catch {
        return true
    }
}

export function hasRealmCredentials(data: RealmSessionData | undefined, realmId: string): boolean {
    return !!data?.passwords?.[realmId] || !!data?.token
}

/**
 * Credentials to send with the requests made for the page at `path`, if any.
 */
export function getRealmCredentials(data: RealmSessionData | undefined, path: string): RealmCredentials | undefined {
    const realmId = data?.paths?.[normalizeRealmPath(path)]

    if (!realmId) return

    const password = data?.passwords?.[realmId]

    if (password) return { password }
    if (data?.token) return { token: data.token }
}

export function toRealmState(data?: RealmSessionData): RealmState {
    return {
        loggedIn: !!data?.token,
        realms: Object.keys(data?.passwords || {}),
        paths: { ...data?.paths },
    }
}

export function isEmptyRealmSession(data?: RealmSessionData): boolean {
    return !data?.token && !Object.keys(data?.passwords || {}).length
}
