import type { H3Event } from 'h3'
import { createError, getRequestHeader } from 'h3'
import { joinURL } from 'ufo'
import { useRuntimeConfig } from '#imports'

function setBrowserHeaders(event: H3Event, headers: Headers): Headers {
    for (const name of ['origin', 'accept-language']) {
        const value = getRequestHeader(event, name)

        if (value) headers.set(name, value)
    }

    return headers
}

/**
 * Headers sent to the Roadiz API by the proxy, whose target path is chosen by the browser: the browser origin
 * and language only, which the API (and its reverse proxy cache) may rely on. Never the configured API key
 * and headers.
 */
export function getForwardedHeaders(event: H3Event): Headers {
    return setBrowserHeaders(event, new Headers({ accept: 'application/ld+json' }))
}

/**
 * Headers sent to the Roadiz API by the module own requests (token, user...): the configured ones,
 * plus the browser origin and language.
 */
export function getRoadizHeaders(event: H3Event): Headers {
    const { apiKey, apiHeaders } = useRuntimeConfig(event).realm
    const headers = new Headers({ accept: 'application/ld+json', ...apiHeaders })

    if (apiKey) headers.set('x-api-key', apiKey)

    return setBrowserHeaders(event, headers)
}

export function getRoadizUrl(event: H3Event, path: string): string {
    const { apiUrl } = useRuntimeConfig(event).realm

    if (!apiUrl) {
        throw createError({
            statusCode: 500,
            statusMessage: '[nuxt-realm] The Roadiz API URL (NUXT_REALM_API_URL) is not set.',
        })
    }

    return joinURL(apiUrl, path)
}

interface RoadizFetchOptions {
    method?: 'GET' | 'POST'
    query?: Record<string, string>
    body?: Record<string, unknown>
    token?: string
}

/**
 * Requests the Roadiz API from the server. Rejects with the API status code.
 */
export async function fetchRoadiz<T>(event: H3Event, path: string, options: RoadizFetchOptions = {}): Promise<T> {
    const headers = getRoadizHeaders(event)

    if (options.token) headers.set('authorization', `Bearer ${options.token}`)

    return $fetch<T>(getRoadizUrl(event, path), {
        method: options.method || 'GET',
        query: options.query,
        body: options.body,
        headers,
    }).catch((error) => {
        throw createError({
            statusCode: error?.response?.status || 502,
            statusMessage: error?.response?.statusText || 'Roadiz API request failed',
        })
    })
}
