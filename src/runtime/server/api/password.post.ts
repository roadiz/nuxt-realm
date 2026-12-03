import type { RoadizWebResponse } from '@roadiz/types'
import { createError, defineEventHandler, readBody } from 'h3'
import type { RealmSessionResponse } from '../../types'
import { isPasswordScheme, toRealmState, withRealmPath } from '../../utils/realm'
import { fetchRoadiz } from '../utils/roadiz'
import { useRealmSession } from '../utils/session'

/**
 * Checks a realm password (`PasswordQuery` scheme) against the web response of the page, then stores it.
 */
export default defineEventHandler(async (event): Promise<RealmSessionResponse> => {
    const body = await readBody<{ path?: unknown, password?: unknown }>(event)
    const path = body?.path
    const password = body?.password

    if (typeof path !== 'string' || !path || typeof password !== 'string' || !password) {
        throw createError({ statusCode: 400, statusMessage: 'A path and a password are required' })
    }

    const response = await fetchRoadiz<RoadizWebResponse>(event, '/web_response_by_path', {
        query: { path, password },
    })
    const realm = response.realms?.[0]
    const realmId = realm?.['@id']

    if (!realm || !realmId || !isPasswordScheme(realm)) {
        throw createError({ statusCode: 400, statusMessage: 'The page has no password realm' })
    }

    if (response.hidingBlocks !== false) {
        throw createError({ statusCode: 401, statusMessage: 'Wrong password' })
    }

    const session = await useRealmSession(event)

    await session.update({
        passwords: { ...session.data.passwords, [realmId]: password },
        paths: withRealmPath(session.data.paths, path, realmId),
    })

    event.context.roadizRealm = session.data

    return { state: toRealmState(session.data), realm }
})
