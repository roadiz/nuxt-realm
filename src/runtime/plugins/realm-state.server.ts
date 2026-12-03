import type { Plugin } from 'nuxt/app'
import { defineNuxtPlugin, useRequestEvent } from '#imports'
import { toRealmState } from '../utils/realm'
import { useRoadizRealmState } from '../composables/use-roadiz-realm-session'

/**
 * Hydrates the public realm state from the session read by the server middleware.
 */
const plugin: Plugin = defineNuxtPlugin({
    name: 'roadiz-realm:state',
    setup() {
        const data = useRequestEvent()?.context.roadizRealm

        if (data) useRoadizRealmState().value = toRealmState(data)
    },
})

export default plugin
