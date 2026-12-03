import type { FetchContext } from 'ofetch'
import { hasProtocol, joinURL } from 'ufo'
import { useRequestEvent, useRouter, useRuntimeConfig } from '#imports'
import { getRealmCredentials, normalizeRealmPath, REALM_PATH_HEADER } from '../utils/realm'
import { useRoadizRealmState } from './use-roadiz-realm-session'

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

function hasPasswordParam(context: FetchContext): boolean {
    const request = typeof context.request === 'string' ? context.request : ''

    return request.includes('password=')
        || (context.options.query as Record<string, unknown> | undefined)?.password !== undefined
        || (context.options.params as Record<string, unknown> | undefined)?.password !== undefined
}

/**
 * Adds the realm credentials to the Roadiz API requests made for the current page.
 * Call it where the fetch instance is created (setup, plugin, middleware), then call `onRequest` last
 * in the `onRequest` hook of the instance:
 *
 * - server side, the credentials read from the session are added to the request (`password` query or `Authorization` header);
 * - client side, the request is sent to the module proxy, which adds them: the browser never knows them.
 *
 * Only read requests (GET / HEAD) with a relative URL (resolved with `baseURL`) are handled.
 * The page is identified by the current route path: the same key as `<RoadizRealm>`.
 */
export function useRoadizRealmRequest() {
    const router = useRouter()
    const state = useRoadizRealmState()
    const event = import.meta.server ? useRequestEvent() : undefined
    const { routePrefix } = useRuntimeConfig().public.realm

    function onRequest(context: FetchContext) {
        if (typeof context.request !== 'string' || hasProtocol(context.request)) return

        const method = (context.options.method || 'GET').toUpperCase()

        if (method !== 'GET' && method !== 'HEAD') return

        const path = normalizeRealmPath(router.currentRoute.value.path)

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

        context.options.baseURL = joinURL(routePrefix, 'proxy')
        setHeader(context, REALM_PATH_HEADER, path)
    }

    return { onRequest }
}
