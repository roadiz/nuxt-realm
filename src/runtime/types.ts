import type { RoadizSecureRealm } from '@roadiz/types'

/**
 * Data kept in the sealed session cookie. Server only: never sent to the browser.
 */
export interface RealmSessionData {
    /** Realm passwords (`PasswordQuery` scheme), by realm IRI. */
    passwords?: Record<string, string>
    /** User JWT (`Bearer` scheme). */
    token?: string
    /** Realm IRI by page path: the pages whose requests carry the credentials. */
    paths?: Record<string, string>
}

/**
 * Public view of the session, shared with the browser: no secret in it.
 */
export interface RealmState {
    /** A user is authenticated (`Bearer` scheme). */
    loggedIn: boolean
    /** IRIs of the realms with a stored password (`PasswordQuery` scheme). */
    realms: string[]
    /** Realm IRI by page path. */
    paths: Record<string, string>
}

export type RealmCredentials = { password: string } | { token: string }

export interface RealmSessionResponse {
    state: RealmState
    realm?: RoadizSecureRealm
}

export interface RealmLoginCredentials {
    username: string
    password: string
}

declare module 'h3' {
    interface H3EventContext {
        /** Roadiz realm session, read by the module middleware when the request carries a non-empty session. */
        roadizRealm?: RealmSessionData
    }
}
