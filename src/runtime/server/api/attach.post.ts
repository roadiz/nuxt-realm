import { createError, defineEventHandler, readBody } from 'h3'
import type { RealmSessionResponse } from '../../types'
import { hasRealmCredentials, isValidRealmPath, toRealmState, withRealmPath } from '../../utils/realm'
import { assertSameOriginJsonRequest } from '../utils/request'
import { useRealmSession } from '../utils/session'

/**
 * Sends the stored credentials of a realm with the requests of another page of this realm
 * (i.e. a child page of the page where the password was entered). `path` is the route path.
 */
export default defineEventHandler(async (event): Promise<RealmSessionResponse> => {
    assertSameOriginJsonRequest(event)

    const body = await readBody<{ path?: unknown, realmId?: unknown }>(event)
    const { path, realmId } = body || {}

    if (!isValidRealmPath(path) || typeof realmId !== 'string' || !realmId) {
        throw createError({ statusCode: 400, statusMessage: 'A path and a realm are required' })
    }

    if (!hasRealmCredentials(event.context.roadizRealm, realmId)) {
        throw createError({ statusCode: 401, statusMessage: 'No credentials for this realm' })
    }

    const session = await useRealmSession(event)
    const data = withRealmPath(session.data, path, realmId)

    if (!data) throw createError({ statusCode: 413, statusMessage: 'Realm session too large' })

    await session.update(data)

    event.context.roadizRealm = session.data

    return { state: toRealmState(session.data) }
})
