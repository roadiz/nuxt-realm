/**
 * The project's Roadiz fetch instance, with the realm credentials.
 */
export function useRoadizFetchFactory() {
    const realmRequest = useRoadizRealmRequest()

    return $fetch.create({
        baseURL: useRuntimeConfig().public.apiUrl,
        headers: { accept: 'application/ld+json' },
        onRequest(context) {
            // ...locale, preview token, etc.

            // last: may send the request to the realm proxy
            realmRequest.onRequest(context)
        },
    })
}
