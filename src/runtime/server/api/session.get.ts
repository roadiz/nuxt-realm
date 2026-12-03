import { defineEventHandler } from 'h3'
import type { RealmSessionResponse } from '../../types'
import { toRealmState } from '../../utils/realm'

export default defineEventHandler((event): RealmSessionResponse => {
    return { state: toRealmState(event.context.roadizRealm) }
})
