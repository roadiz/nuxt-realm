import { useState } from '#imports'
import { REALM_STATE_KEY } from './use-roadiz-realm-state'

/**
 * Roadiz API URL the browser requests are matched against, when `publicApiUrl` is not set: `apiUrl`, hydrated by the SSR.
 */
export function useRoadizRealmApiUrl() {
    return useState<string>(`${REALM_STATE_KEY}:api-url`, () => '')
}
