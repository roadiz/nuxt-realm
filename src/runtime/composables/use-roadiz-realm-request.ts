import type { FetchContext } from 'ofetch'
import { hasProtocol, joinURL } from 'ufo'
import { useNuxtApp, useRequestEvent, useRuntimeConfig } from '#imports'
import { getRealmCredentials, normalizeRealmPath, REALM_PATH_HEADER } from '../utils/realm'
import { useRoadizRealmSession } from './use-roadiz-realm-session'
import { useRoadizRealmState } from './use-roadiz-realm-state'

function setHeader(context: FetchContext, name: string, value: string, override = true) {
    const headers = context.options.headers

    if (headers instanceof Headers) {
        if (override || !headers.has(name)) headers.set(name, value)

        return
    }

    const current = (headers || {}) as Record<string, string>
    const exists = Object.keys(current).some(key => key.toLowerCase() === name.toLowerCase())

    if (override || !exists) {
        context.options.headers = { ...current, [name]: value } as unknown as typeof context.options.headers
    }
}

function appendHook<T>(hooks: T | T[] | undefined, hook: T): T[] {
    // a new array: the hooks may be shared with the fetch instance defaults
    return [...(Array.isArray(hooks) ? hooks : hooks ? [hooks] : []), hook]
}

function hasPasswordParam(context: FetchContext): boolean {
    const request = typeof context.request === 'string' ? context.request : ''

    return request.includes('password=')
        || (context.options.query as Record<string, unknown> | undefined)?.password !== undefined
        || (context.options.params as Record<string, unknown> | undefined)?.password !== undefined
}

/**
 * Adds the realm credentials to the Roadiz API requests made for the current page.
 * Called by the module for the `$fetch.create()` instances of the Roadiz API (`fetch` option). Manual setup: call it
 * where the fetch instance is created (setup, plugin, middleware), then call `onRequest` last
 * in the `onRequest` hook of the instance:
 *
 * - server side, the credentials read from the session are added to the request (`password` query or `Authorization` header);
 * - client side, the request is sent to the module proxy, which adds them: the browser never knows them.
 *   When the proxy answers 401 / 403 (logout in another tab, expired or revoked JWT), the realm state is
 *   fetched again, so the next requests are sent straight to the API.
 *
 * Only read requests (GET / HEAD) with a relative URL (resolved with `baseURL`) are handled.
 * The page is identified by the current route path: the same key as `<RoadizRealm>`. In a route middleware,
 * the current route is still the previous one (or `/` during the SSR): pass the path of the target route
 * (`to.path`) as `onRequest` second argument.
 */
export function useRoadizRealmRequest() {
    const nuxtApp = useNuxtApp()
    const state = useRoadizRealmState()
    const event = import.meta.server ? useRequestEvent() : undefined
    const session = import.meta.client ? useRoadizRealmSession() : undefined
    const config = useRuntimeConfig()
    // the module endpoints are served under the app base URL
    const proxyBaseURL = joinURL(config.app.baseURL, config.public.realm.routePrefix, 'proxy')

    let pendingStateFetch: Promise<void> | undefined

    // the credentials of the page are gone: fetch the state again (once for concurrent requests),
    // without hiding the request error
    function onProxyResponseError(context: FetchContext) {
        const status = context.response?.status

        if ((status !== 401 && status !== 403) || !session) return

        pendingStateFetch ??= session.fetch()
            .then(() => undefined, () => undefined)
            .finally(() => {
                pendingStateFetch = undefined
            })

        return pendingStateFetch
    }

    /**
     * @param context ofetch request context
     * @param routePath path of the page the request is made for, defaults to the current route path
     */
    function onRequest(context: FetchContext, routePath?: string) {
        if (typeof context.request !== 'string' || hasProtocol(context.request)) return

        const method = (context.options.method || 'GET').toUpperCase()

        if (method !== 'GET' && method !== 'HEAD') return

        const path = normalizeRealmPath(routePath || nuxtApp.$router.currentRoute.value.path)

        if (import.meta.server) {
            const credentials = getRealmCredentials(event?.context.roadizRealm, path)

            if (!credentials) return

            if ('password' in credentials) {
                if (!hasPasswordParam(context)) {
                    context.options.query = { ...context.options.query, password: credentials.password }
                }
            }
            else {
                // a preview token wins over the user JWT
                setHeader(context, 'authorization', `Bearer ${credentials.token}`, false)
            }

            return
        }

        if (!state.value.paths[path]) return

        context.options.baseURL = proxyBaseURL
        setHeader(context, REALM_PATH_HEADER, path)
        context.options.onResponseError = appendHook(context.options.onResponseError, onProxyResponseError)
    }

    return { onRequest }
}
