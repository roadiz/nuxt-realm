import { defineEventHandler } from 'h3'
import type { RealmSessionData, RealmSessionResponse } from '../../types'
import { isEmptyRealmSession, toRealmState } from '../../utils/realm'
import { assertSameOriginJsonRequest } from '../utils/request'
import { useRealmSession } from '../utils/session'

/**
 * Forgets the user JWT (`Bearer` scheme). The realm passwords are kept until the session ends.
 */
export default defineEventHandler(async (event): Promise<RealmSessionResponse> => {
    assertSameOriginJsonRequest(event)

    const current = event.context.roadizRealm

    if (!current) return { state: toRealmState() }

    const data: RealmSessionData = { ...current, token: undefined }
    const session = await useRealmSession(event)

    if (isEmptyRealmSession(data)) {
        await session.clear()
    }
    else {
        await session.update({ token: undefined })
    }

    return { state: toRealmState(data) }
})
