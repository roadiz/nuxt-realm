export default defineNuxtConfig({
    modules: ['../src/module'],
    devtools: { enabled: false },
    runtimeConfig: {
        public: {
            // NUXT_PUBLIC_API_URL
            apiUrl: 'https://api.example.com/api',
        },
    },
    compatibilityDate: '2025-07-15',
    realm: {
        // NUXT_REALM_API_URL
        apiUrl: 'https://api.example.com/api',
    },
})
