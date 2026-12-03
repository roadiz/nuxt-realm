import { createError, defineEventHandler, readBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import type { RealmSessionResponse } from '../../types'
import { toRealmState } from '../../utils/realm'
import { fetchRoadiz } from '../utils/roadiz'
import { useRealmSession } from '../utils/session'

/**
 * Authenticates a Roadiz user (`Bearer` scheme) and stores the JWT.
 */
export default defineEventHandler(async (event): Promise<RealmSessionResponse> => {
    const body = await readBody<{ username?: unknown, password?: unknown }>(event)
    const username = body?.username
    const password = body?.password

    if (typeof username !== 'string' || !username || typeof password !== 'string' || !password) {
        throw createError({ statusCode: 400, statusMessage: 'A username and a password are required' })
    }

    const { tokenEndpoint } = useRuntimeConfig(event).realm
    const response = await fetchRoadiz<{ token?: string }>(event, tokenEndpoint, {
        method: 'POST',
        body: { username, password },
    })

    if (!response?.token) {
        throw createError({ statusCode: 401, statusMessage: 'Invalid credentials' })
    }

    const session = await useRealmSession(event)

    await session.update({ token: response.token })

    event.context.roadizRealm = session.data

    return { state: toRealmState(session.data) }
})
