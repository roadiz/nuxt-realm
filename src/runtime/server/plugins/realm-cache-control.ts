import { setResponseHeader } from 'h3'
import { defineNitroPlugin } from 'nitropack/runtime'
import { PRIVATE_CACHE_CONTROL } from '../../utils/realm'

/**
 * A response rendered with a realm session may hold protected content, or at least the session state
 * in the payload: it must never be stored by a shared cache.
 * `beforeResponse` runs after `render:response`, where other modules set their Cache-Control header.
 */
export default defineNitroPlugin((nitroApp) => {
    nitroApp.hooks.hook('beforeResponse', (event) => {
        if (event.context.roadizRealm) setResponseHeader(event, 'cache-control', PRIVATE_CACHE_CONTROL)
    })
})
