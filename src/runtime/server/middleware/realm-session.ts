import { defineEventHandler } from 'h3'
import { getRealmSessionData, useRealmSession } from '../utils/session'
import { isEmptyRealmSession, isJwtExpired, withoutRealmToken } from '../../utils/realm'

/**
 * Reads the realm session once per request, for the SSR and the module endpoints.
 * An expired JWT is forgotten: sent during the SSR, it would make the API answer 401.
 */
export default defineEventHandler(async (event) => {
    let data = await getRealmSessionData(event)
    let updated = false

    if (data?.token && isJwtExpired(data.token)) {
        const session = await useRealmSession(event)

        await session.update(withoutRealmToken(session.data))

        data = session.data
        updated = true
    }

    // an updated session sets a cookie: keep the response private even if the session is now empty
    if (data && (updated || !isEmptyRealmSession(data))) event.context.roadizRealm = data
})
