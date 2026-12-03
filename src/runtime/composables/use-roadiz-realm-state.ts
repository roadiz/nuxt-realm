import { useState } from '#imports'
import type { RealmState } from '../types'

export const REALM_STATE_KEY = 'roadiz-realm'

export function useRoadizRealmState() {
    return useState<RealmState>(REALM_STATE_KEY, () => ({ loggedIn: false, realms: [], paths: {} }))
}
