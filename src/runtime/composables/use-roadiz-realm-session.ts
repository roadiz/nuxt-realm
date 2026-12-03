import type { ComputedRef } from 'vue'
import { computed } from 'vue'
import { joinURL } from 'ufo'
import { useRequestFetch, useRuntimeConfig, useState } from '#imports'
import type { RealmLoginCredentials, RealmSessionResponse, RealmState } from '../types'

export const REALM_STATE_KEY = 'roadiz-realm'

export function useRoadizRealmState() {
    return useState<RealmState>(REALM_STATE_KEY, () => ({ loggedIn: false, realms: [], paths: {} }))
}

/**
 * Roadiz API URL the browser requests are matched against, when `publicApiUrl` is not set: `apiUrl`, hydrated by the SSR.
 */
export function useRoadizRealmApiUrl() {
    return useState<string>(`${REALM_STATE_KEY}:api-url`, () => '')
}

export interface RoadizRealmSession {
    state: ComputedRef<RealmState>
    loggedIn: ComputedRef<boolean>
    /** Fetches the session state again. */
    fetch: () => Promise<RealmSessionResponse>
    /**
     * Checks a realm password against the web response of `path`, then sends it with the requests
     * of the page at `routePath` (defaults to `path`).
     */
    authWithPassword: (path: string, password: string, routePath?: string) => Promise<RealmSessionResponse>
    /** Sends the stored credentials of `realmId` with the requests of the page at the route path `path`. */
    attach: (path: string, realmId: string) => Promise<RealmSessionResponse>
    /** Authenticates a Roadiz user (`Bearer` scheme). */
    login: (credentials: RealmLoginCredentials) => Promise<RealmSessionResponse>
    /** Forgets the authenticated user. */
    logout: () => Promise<RealmSessionResponse>
    /** Fetches the authenticated Roadiz user. */
    fetchUser: <T = Record<string, unknown>>() => Promise<T>
}

/**
 * Realm session: public state (hydrated from the SSR) and the actions handled by the module endpoints.
 * The credentials stay in the sealed session cookie: they are never exposed to the browser.
 */
export function useRoadizRealmSession(): RoadizRealmSession {
    const state = useRoadizRealmState()
    const { routePrefix } = useRuntimeConfig().public.realm
    const requestFetch = useRequestFetch()

    function call(endpoint: string, body?: Record<string, unknown>): Promise<RealmSessionResponse> {
        return requestFetch<RealmSessionResponse>(joinURL(routePrefix, endpoint), {
            method: body ? 'POST' : 'GET',
            body,
        }).then((response) => {
            state.value = response.state

            return response
        })
    }

    return {
        state: computed(() => state.value),
        loggedIn: computed(() => state.value.loggedIn),
        fetch: () => call('session'),
        authWithPassword: (path: string, password: string, routePath?: string) => call('password', { path, password, routePath }),
        attach: (path: string, realmId: string) => call('attach', { path, realmId }),
        login: (credentials: RealmLoginCredentials) => call('login', { ...credentials }),
        logout: () => call('logout', {}),
        fetchUser: <T = Record<string, unknown>>() => requestFetch(joinURL(routePrefix, 'user')) as Promise<T>,
    }
}
