import type { H3Event } from 'h3'
import { createError, defineEventHandler, getRequestHeader, getRequestURL, setResponseHeader } from 'h3'
import { getQuery, joinURL, withQuery } from 'ufo'
import { useRuntimeConfig } from '#imports'
import { getRealmCredentials, PRIVATE_CACHE_CONTROL, REALM_PATH_HEADER, withoutRealmToken } from '../../utils/realm'
import { fetchRoadiz, getForwardedHeaders, getRoadizUrl } from '../utils/roadiz'
import { useRealmSession } from '../utils/session'

const ALLOWED_METHODS = ['GET', 'HEAD']
// `x-api-key`: the key the browser already sends to the API (project fetch instance), never the configured one
const FORWARDED_REQUEST_HEADERS = ['accept', 'authorization', 'x-api-key']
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
 * Whether the API refuses the user JWT itself: checked on the user endpoint with the module own headers
 * (configured API key included), so a 401 caused by anything else (missing API key...) never ends the session.
 */
async function isRevokedToken(event: H3Event, token: string): Promise<boolean> {
    const { userEndpoint } = useRuntimeConfig(event).realm

    return fetchRoadiz(event, userEndpoint, { token }).then(() => false, error => error?.statusCode === 401)
}

/**
 * Forwards a browser read request (GET / HEAD) to the Roadiz API with the realm credentials of the page
 * it is made for (`x-roadiz-realm-path` header): the credentials never leave the server.
 * Requests without stored credentials for this page are refused. The target path is chosen by the browser:
 * the configured API key and headers (`apiKey`, `apiHeaders`) are never sent, only the realm credentials
 * of the page, the browser origin and language, and the `Accept`, `Authorization` (preview token) and `X-Api-Key`
 * headers sent by the browser.
 */
export default defineEventHandler(async (event) => {
    const method = event.method

    if (!ALLOWED_METHODS.includes(method)) {
        setResponseHeader(event, 'allow', ALLOWED_METHODS.join(', '))
        throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
    }

    const config = useRuntimeConfig(event)
    // the original URL keeps the app base URL (and the encoded segments)
    const proxyPrefix = joinURL(config.app.baseURL, config.public.realm.routePrefix, 'proxy')
    const url = getRequestURL(event)
    const apiPath = url.pathname.startsWith(proxyPrefix) ? url.pathname.slice(proxyPrefix.length) : ''

    if (!isSafeApiPath(apiPath)) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid API path' })
    }

    const realmPath = getRequestHeader(event, REALM_PATH_HEADER)
    const credentials = realmPath ? getRealmCredentials(event.context.roadizRealm, realmPath) : undefined

    if (!credentials) {
        throw createError({ statusCode: 403, statusMessage: 'No realm credentials for this page' })
    }

    const headers = getForwardedHeaders(event)

    for (const name of FORWARDED_REQUEST_HEADERS) {
        const value = getRequestHeader(event, name)

        if (value) headers.set(name, value)
    }

    let target = getRoadizUrl(event, apiPath) + url.search

    if ('password' in credentials && getQuery(target).password === undefined) {
        target = withQuery(target, { password: credentials.password })
    }

    // a preview token sent by the browser wins over the user JWT
    const userToken = 'token' in credentials && !headers.has('authorization') ? credentials.token : undefined

    if (userToken) {
        headers.set('authorization', `Bearer ${userToken}`)
    }

    const response = await fetch(target, { method, headers, redirect: 'manual' }).catch(() => {
        throw createError({ statusCode: 502, statusMessage: 'Roadiz API request failed' })
    })

    // revoked JWT (an expired one is forgotten by the session middleware). A 401 answered to a preview
    // token sent by the browser says nothing about the user JWT, which was not sent.
    if (response.status === 401 && userToken && await isRevokedToken(event, userToken)) {
        const session = await useRealmSession(event)

        await session.update(withoutRealmToken(session.data))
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
