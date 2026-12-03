import { createError, defineEventHandler, setResponseHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { PRIVATE_CACHE_CONTROL, withoutRealmToken } from '../../utils/realm'
import { fetchRoadiz } from '../utils/roadiz'
import { useRealmSession } from '../utils/session'

/**
 * Returns the authenticated Roadiz user (`Bearer` scheme). Forgets an expired JWT.
 */
export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'cache-control', PRIVATE_CACHE_CONTROL)

    const token = event.context.roadizRealm?.token

    if (!token) throw createError({ statusCode: 401, statusMessage: 'Not logged in' })

    const { userEndpoint } = useRuntimeConfig(event).realm

    return fetchRoadiz<Record<string, unknown>>(event, userEndpoint, { token }).catch(async (error) => {
        if (error?.statusCode === 401) {
            const session = await useRealmSession(event)

            await session.update(withoutRealmToken(session.data))
        }

        throw error
    })
})
