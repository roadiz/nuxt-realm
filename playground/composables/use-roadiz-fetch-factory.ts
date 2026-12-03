/**
 * The project's Roadiz fetch instance, unchanged: the module adds the realm credentials to the requests
 * whose `baseURL` is the Roadiz API URL (`realm.apiUrl` / `realm.publicApiUrl`).
 */
export function useRoadizFetchFactory() {
    return $fetch.create({
        baseURL: useRuntimeConfig().public.apiUrl,
        headers: { accept: 'application/ld+json' },
        onRequest() {
            // ...locale, preview token, etc.
        },
    })
}
