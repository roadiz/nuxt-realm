import type { RoadizWebResponse } from '@roadiz/types'
import { createError, defineEventHandler, readBody } from 'h3'
import type { RealmSessionResponse } from '../../types'
import { isPasswordScheme, isValidRealmPath, toRealmState, withRealmPath } from '../../utils/realm'
import { assertSameOriginJsonRequest } from '../utils/request'
import { fetchRoadiz } from '../utils/roadiz'
import { useRealmSession } from '../utils/session'

/**
 * Checks a realm password (`PasswordQuery` scheme) against the web response of the page, then stores it.
 * `path` is the page path passed to the API, `routePath` the route path the requests are made for
 * (defaults to `path`).
 */
export default defineEventHandler(async (event): Promise<RealmSessionResponse> => {
    assertSameOriginJsonRequest(event)

    const body = await readBody<{ path?: unknown, routePath?: unknown, password?: unknown }>(event)
    const { path, password } = body || {}
    const routePath = body?.routePath ?? path

    if (!isValidRealmPath(path) || !isValidRealmPath(routePath) || typeof password !== 'string' || !password) {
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
    const data = withRealmPath(
        { ...session.data, passwords: { ...session.data.passwords, [realmId]: password } },
        routePath,
        realmId,
    )

    if (!data) throw createError({ statusCode: 413, statusMessage: 'Realm session too large' })

    await session.update(data)

    event.context.roadizRealm = session.data

    return { state: toRealmState(session.data), realm }
})
