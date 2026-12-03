import { defineEventHandler, setResponseHeader } from 'h3'
import type { RealmSessionResponse } from '../../types'
import { PRIVATE_CACHE_CONTROL, toRealmState } from '../../utils/realm'

export default defineEventHandler((event): RealmSessionResponse => {
    setResponseHeader(event, 'cache-control', PRIVATE_CACHE_CONTROL)

    return { state: toRealmState(event.context.roadizRealm) }
})
