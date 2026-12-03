import type { $Fetch, FetchContext } from 'ofetch'
import type { Plugin } from 'nuxt/app'
import { defineNuxtPlugin, tryUseNuxtApp, useRuntimeConfig } from '#imports'
import { defineRealmHook, isRealmApiUrl, wrapFetchCreate } from '../utils/fetch'
import { useRoadizRealmRequest } from '../composables/use-roadiz-realm-request'
import { useRoadizRealmApiUrl } from '../composables/use-roadiz-realm-session'

/**
 * Adds the realm credentials to the Roadiz API requests of the project's fetch instances (`$fetch.create()`,
 * i.e. `useRoadizFetchFactory()`), without any change to them: the requests whose `baseURL` is the Roadiz API URL.
 */
function createRealmHook() {
    // outside of a Nuxt context (i.e. a Nitro handler): not a page request
    if (!tryUseNuxtApp()) return

    // resolved now, in the Nuxt context: the hooks run without it
    const config = useRuntimeConfig()
    const fallbackApiUrl = useRoadizRealmApiUrl()
    const realmRequest = useRoadizRealmRequest()

    return defineRealmHook((context: FetchContext) => {
        const apiUrls = [
            import.meta.server ? config.realm.apiUrl : undefined,
            config.public.realm.apiUrl,
            fallbackApiUrl.value,
        ]

        if (isRealmApiUrl(context.options.baseURL, apiUrls)) realmRequest.onRequest(context)
    })
}

const plugin: Plugin = defineNuxtPlugin({
    name: 'roadiz-realm:fetch',
    enforce: 'pre',
    setup() {
        const $fetch = globalThis.$fetch as unknown as $Fetch | undefined

        if ($fetch) wrapFetchCreate($fetch, createRealmHook)

        if (import.meta.server) {
            // the browser requests are matched against `apiUrl` when `publicApiUrl` is not set
            const config = useRuntimeConfig()

            if (!config.public.realm.apiUrl && config.realm.apiUrl) useRoadizRealmApiUrl().value = config.realm.apiUrl
        }
    },
})

export default plugin
