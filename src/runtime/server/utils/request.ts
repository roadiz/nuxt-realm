import type { H3Event } from 'h3'
import { createError, getRequestHeader } from 'h3'

/**
 * Login CSRF protection for the module POST endpoints: only same-origin JSON requests are accepted.
 * A cross-site HTML form can't send JSON, and a cross-site `fetch()` with JSON needs a CORS preflight,
 * which these endpoints don't answer.
 */
export function assertSameOriginJsonRequest(event: H3Event) {
    const fetchSite = getRequestHeader(event, 'sec-fetch-site')

    if (fetchSite && fetchSite !== 'same-origin') {
        throw createError({ statusCode: 403, statusMessage: 'Cross-site request' })
    }

    const contentType = getRequestHeader(event, 'content-type') || ''

    if (!contentType.toLowerCase().includes('application/json')) {
        throw createError({ statusCode: 415, statusMessage: 'JSON body expected' })
    }
}
