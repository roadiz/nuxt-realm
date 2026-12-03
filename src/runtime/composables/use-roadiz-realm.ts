import type { RoadizSecureRealm } from '@roadiz/types'
import type { ComputedRef, InjectionKey } from 'vue'
import { computed, inject } from 'vue'
import type { RealmLoginCredentials } from '../types'

export interface RoadizRealmContext {
    /** Realm of the page. */
    realm: ComputedRef<RoadizSecureRealm | undefined>
    isPasswordScheme: ComputedRef<boolean>
    isBearerScheme: ComputedRef<boolean>
    /** A password is stored for the realm (`PasswordQuery` scheme). */
    hasPassword: ComputedRef<boolean>
    /** A user is authenticated (`Bearer` scheme). */
    loggedIn: ComputedRef<boolean>
    /** Credentials are stored for the realm and the content is not hidden anymore. */
    isAuthenticated: ComputedRef<boolean>
    /** Checks the realm password, then refreshes the page data. Rejects on a wrong password. */
    authWithPassword: (password: string) => Promise<void>
    /** Authenticates a Roadiz user, then refreshes the page data. Rejects on wrong credentials. */
    login: (credentials: RealmLoginCredentials) => Promise<void>
    /** Forgets the authenticated user, then refreshes the page data. */
    logout: () => Promise<void>
    /** Refreshes the page data. */
    refresh: () => Promise<void>
}

export const ROADIZ_REALM_KEY: InjectionKey<RoadizRealmContext> = Symbol('roadizRealm')

/**
 * Realm provided by the closest `<RoadizRealm>` (or `useRoadizRealmProvider()`).
 */
export function useRoadizRealm(): RoadizRealmContext {
    const context = inject(ROADIZ_REALM_KEY, null)

    if (context) return context

    const noRealm = () => Promise.reject(new Error('No realm provided'))

    return {
        realm: computed(() => undefined),
        isPasswordScheme: computed(() => false),
        isBearerScheme: computed(() => false),
        hasPassword: computed(() => false),
        loggedIn: computed(() => false),
        isAuthenticated: computed(() => false),
        authWithPassword: noRealm,
        login: noRealm,
        logout: noRealm,
        refresh: () => Promise.resolve(),
    }
}
