import { createError, defineEventHandler, readBody } from 'h3'
import type { RealmSessionResponse } from '../../types'
import { hasRealmCredentials, toRealmState, withRealmPath } from '../../utils/realm'
import { useRealmSession } from '../utils/session'

/**
 * Sends the stored credentials of a realm with the requests of another page of this realm
 * (i.e. a child page of the page where the password was entered).
 */
export default defineEventHandler(async (event): Promise<RealmSessionResponse> => {
    const body = await readBody<{ path?: unknown, realmId?: unknown }>(event)
    const path = body?.path
    const realmId = body?.realmId

    if (typeof path !== 'string' || !path || typeof realmId !== 'string' || !realmId) {
        throw createError({ statusCode: 400, statusMessage: 'A path and a realm are required' })
    }

    if (!hasRealmCredentials(event.context.roadizRealm, realmId)) {
        throw createError({ statusCode: 401, statusMessage: 'No credentials for this realm' })
    }

    const session = await useRealmSession(event)

    await session.update({ paths: withRealmPath(session.data.paths, path, realmId) })

    event.context.roadizRealm = session.data

    return { state: toRealmState(session.data) }
})
