import { setResponseHeader } from 'h3'
import { defineNitroPlugin } from 'nitropack/runtime'
import { PRIVATE_CACHE_CONTROL } from '../../utils/realm'

/**
 * A response rendered with a realm session may hold protected content, or at least the session state
 * in the payload: it must never be stored by a shared cache.
 */
export default defineNitroPlugin((nitroApp) => {
    // Pages: `response.headers` is applied after the `render:response` hooks (it wins over the Cache-Control
    // set by other modules there) and inside the handler cached by Nitro (`swr`, `isr`, `cache` route rules),
    // which then doesn't store the response.
    nitroApp.hooks.hook('render:response', (response, { event }) => {
        if (event.context.roadizRealm) {
            response.headers = { ...response.headers, 'cache-control': PRIVATE_CACHE_CONTROL }
        }
    })

    // Any other response (module endpoints, proxy, server routes)
    nitroApp.hooks.hook('beforeResponse', (event) => {
        if (event.context.roadizRealm) setResponseHeader(event, 'cache-control', PRIVATE_CACHE_CONTROL)
    })
})
