import type { RoadizSecureRealm } from '@roadiz/types'
import { withLeadingSlash, withoutTrailingSlash } from 'ufo'
import type { RealmCredentials, RealmSessionData, RealmState } from '../types'

/**
 * Maximum number of page paths kept in the session. The session is a cookie: it must stay under 4 KB.
 */
export const MAX_REALM_PATHS = 20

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

/**
 * Returns a copy of `paths` with `path` mapped to `realmId`, keeping the most recent entries only.
 */
export function withRealmPath(paths: Record<string, string> | undefined, path: string, realmId: string) {
    const key = normalizeRealmPath(path)
    const entries = Object.entries(paths || {}).filter(([entryPath]) => entryPath !== key)

    entries.push([key, realmId])

    return Object.fromEntries(entries.slice(-MAX_REALM_PATHS))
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
