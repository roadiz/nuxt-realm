import type { RoadizSecureRealm, RoadizWebResponse } from '@roadiz/types'
import type { ComputedRef, InjectionKey, MaybeRefOrGetter } from 'vue'
import { computed, inject, onMounted, provide, toValue, watch } from 'vue'
import { refreshNuxtData, useRoute } from '#imports'
import type { RealmLoginCredentials } from '../types'
import { isBearerScheme as isBearerSchemeUtil, isPasswordScheme as isPasswordSchemeUtil, normalizeRealmPath } from '../utils/realm'
import { useRoadizRealmSession } from './use-roadiz-realm-session'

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

export interface RoadizRealmProviderOptions {
    /**
     * Page path, as passed to `/web_response_by_path`, when it differs from the route path. Defaults to the route path.
     * The credentials are always stored for the route path, the key used by `useRoadizRealmRequest()`.
     */
    path?: MaybeRefOrGetter<string | undefined>
    /** Keys of the data to refresh once authenticated (`refreshNuxtData`). Defaults to all. */
    dataKeys?: MaybeRefOrGetter<string | string[] | undefined>
}

export const ROADIZ_REALM_KEY: InjectionKey<RoadizRealmContext> = Symbol('roadizRealm')

/**
 * Provides the realm of a web response to the descendant components (see `useRoadizRealm()`).
 * Used by the `<RoadizRealm>` component.
 */
export function useRoadizRealmProvider(
    response: MaybeRefOrGetter<RoadizWebResponse | undefined>,
    options: RoadizRealmProviderOptions = {},
): RoadizRealmContext {
    const route = useRoute()
    const session = useRoadizRealmSession()

    // key of the stored credentials, the same as `useRoadizRealmRequest()`
    const routePath = computed(() => normalizeRealmPath(route.path))
    // path passed to `/web_response_by_path`
    const apiPath = computed(() => toValue(options.path) || route.path)
    const realm = computed(() => toValue(response)?.realms?.[0])
    const realmId = computed(() => realm.value?.['@id'])
    const isPasswordScheme = computed(() => !!realm.value && isPasswordSchemeUtil(realm.value))
    const isBearerScheme = computed(() => !!realm.value && isBearerSchemeUtil(realm.value))
    const hasPassword = computed(() => isPasswordScheme.value && !!realmId.value && session.state.value.realms.includes(realmId.value))
    const loggedIn = session.loggedIn
    const hasCredentials = computed(() => hasPassword.value || (isBearerScheme.value && loggedIn.value))
    const isAuthenticated = computed(() => hasCredentials.value && !toValue(response)?.hidingBlocks)

    function refresh() {
        return refreshNuxtData(toValue(options.dataKeys))
    }

    async function authWithPassword(password: string) {
        if (!password) throw new Error('No password provided')

        await session.authWithPassword(apiPath.value, password, routePath.value)
        await refresh()
    }

    async function login(credentials: RealmLoginCredentials) {
        await session.login(credentials)

        if (!await attachIfNeeded()) await refresh()
    }

    async function logout() {
        await session.logout()
        await refresh()
    }

    // The credentials of a realm are known, but not sent for this page yet (i.e. a child page of the page
    // where the password was entered, or a user just logged in): send them with the page requests,
    // then fetch the page data again. Resolves `true` once done, `false` when there was nothing to do.
    let pendingAttach: Promise<boolean> | undefined

    function attachIfNeeded(): Promise<boolean> {
        if (pendingAttach) return pendingAttach

        const id = realmId.value

        if (!id || !hasCredentials.value || session.state.value.paths[routePath.value] === id) return Promise.resolve(false)

        pendingAttach = session.attach(routePath.value, id)
            .then(() => refresh())
            .then(() => true)
            .finally(() => {
                pendingAttach = undefined
            })

        return pendingAttach
    }

    onMounted(() => {
        watch([realmId, routePath, hasCredentials], () => attachIfNeeded(), { immediate: true })
    })

    const context: RoadizRealmContext = {
        realm,
        isPasswordScheme,
        isBearerScheme,
        hasPassword,
        loggedIn,
        isAuthenticated,
        authWithPassword,
        login,
        logout,
        refresh,
    }

    provide(ROADIZ_REALM_KEY, context)

    return context
}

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
