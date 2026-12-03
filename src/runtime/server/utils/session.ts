import type { H3Event, SessionConfig } from 'h3'
import { createError, getCookie, useSession } from 'h3'
import { useRuntimeConfig } from '#imports'
import type { RealmSessionData } from '../../types'

function getRealmSessionConfig(event: H3Event): SessionConfig {
    const { session } = useRuntimeConfig(event).realm

    if (!session.password || session.password.length < 32) {
        throw createError({
            statusCode: 500,
            statusMessage: '[nuxt-realm] The session password (NUXT_REALM_SESSION_PASSWORD) must be at least 32 characters long.',
        })
    }

    return {
        name: session.name,
        password: session.password,
        maxAge: session.maxAge || undefined,
        // only the cookie: a session passed through a request header would bypass the cookie attributes
        sessionHeader: false,
        cookie: {
            httpOnly: true,
            secure: !import.meta.dev,
            sameSite: 'lax',
            path: '/',
        },
    }
}

/**
 * Read / write access to the realm session. Writing sets the session cookie: use it only in the module endpoints.
 */
export function useRealmSession(event: H3Event) {
    return useSession<RealmSessionData>(event, getRealmSessionConfig(event))
}

/**
 * Reads the realm session, without creating it when the request has no session cookie
 * (a new session would set a cookie on every anonymous response and break the HTTP cache).
 */
export async function getRealmSessionData(event: H3Event): Promise<RealmSessionData | undefined> {
    const { session } = useRuntimeConfig(event).realm

    if (!getCookie(event, session.name)) return

    const { data } = await useRealmSession(event)

    return data
}
