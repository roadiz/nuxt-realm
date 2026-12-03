import { createError, defineEventHandler, getRequestHeader, getRequestURL, readRawBody } from 'h3'
import { getQuery, joinURL, withQuery } from 'ufo'
import { useRuntimeConfig } from '#imports'
import { getRealmCredentials, PRIVATE_CACHE_CONTROL, REALM_PATH_HEADER } from '../../utils/realm'
import { getRoadizHeaders, getRoadizUrl } from '../utils/roadiz'
import { useRealmSession } from '../utils/session'

const FORWARDED_REQUEST_HEADERS = ['accept', 'content-type', 'authorization']
const DROPPED_RESPONSE_HEADERS = ['connection', 'content-encoding', 'content-length', 'keep-alive', 'set-cookie', 'transfer-encoding']

function isSafeApiPath(path: string): boolean {
    if (!path || path === '/') return false

    try {
        return !path.split('/').some(segment => decodeURIComponent(segment).includes('..'))
    }
    catch {
        return false
    }
}

/**
 * Forwards a browser request to the Roadiz API with the realm credentials of the page it is made for
 * (`x-roadiz-realm-path` header): the credentials never leave the server.
 */
export default defineEventHandler(async (event) => {
    const { routePrefix } = useRuntimeConfig(event).public.realm
    const proxyPrefix = joinURL(routePrefix, 'proxy')
    const url = getRequestURL(event)
    const apiPath = url.pathname.startsWith(proxyPrefix) ? url.pathname.slice(proxyPrefix.length) : ''

    if (!isSafeApiPath(apiPath)) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid API path' })
    }

    const headers = getRoadizHeaders(event)

    for (const name of FORWARDED_REQUEST_HEADERS) {
        const value = getRequestHeader(event, name)

        if (value) headers.set(name, value)
    }

    const realmPath = getRequestHeader(event, REALM_PATH_HEADER)
    const credentials = realmPath ? getRealmCredentials(event.context.roadizRealm, realmPath) : undefined
    let target = getRoadizUrl(event, apiPath) + url.search

    if (credentials && 'password' in credentials && getQuery(target).password === undefined) {
        target = withQuery(target, { password: credentials.password })
    }

    // a preview token sent by the browser wins over the user JWT
    if (credentials && 'token' in credentials && !headers.has('authorization')) {
        headers.set('authorization', `Bearer ${credentials.token}`)
    }

    const method = event.method
    const rawBody = method === 'GET' || method === 'HEAD' ? undefined : await readRawBody(event, false)
    const body = rawBody ? new Uint8Array(rawBody) : undefined
    const response = await fetch(target, { method, headers, body, redirect: 'manual' }).catch(() => {
        throw createError({ statusCode: 502, statusMessage: 'Roadiz API request failed' })
    })

    // expired JWT
    if (response.status === 401 && credentials && 'token' in credentials) {
        const session = await useRealmSession(event)

        await session.update({ token: undefined })
    }

    const responseHeaders = new Headers(response.headers)

    for (const name of DROPPED_RESPONSE_HEADERS) responseHeaders.delete(name)

    responseHeaders.set('cache-control', PRIVATE_CACHE_CONTROL)

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
    })
})
