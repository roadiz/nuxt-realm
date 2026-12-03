import { defineEventHandler } from 'h3'
import { getRealmSessionData } from '../utils/session'
import { isEmptyRealmSession } from '../../utils/realm'

/**
 * Reads the realm session once per request, for the SSR and the module endpoints.
 */
export default defineEventHandler(async (event) => {
    const data = await getRealmSessionData(event)

    if (data && !isEmptyRealmSession(data)) event.context.roadizRealm = data
})
