import { randomBytes } from 'node:crypto'
import { addComponent, addImports, addPlugin, addServerHandler, addServerPlugin, createResolver, defineNuxtModule, useLogger } from '@nuxt/kit'
import { defu } from 'defu'
import { joinURL } from 'ufo'
import { getCachingRouteRules, getNitropackVersion, isOlderVersion, MIN_SAFE_NITROPACK_VERSION } from './nitro-cache'

export interface ModuleOptions {
    /**
     * Roadiz API URL, `/api` prefix included (i.e. `https://api.example.com/api`). Sent to the browser
     * (in the page payload) when `publicApiUrl` is not set: set `publicApiUrl` when it is an internal URL.
     * @env NUXT_REALM_API_URL
     */
    apiUrl: string
    /**
     * Roadiz API URL as the browser calls it, when it differs from `apiUrl` (i.e. the server calls the API
     * with an internal URL). Defaults to `apiUrl`.
     * @env NUXT_PUBLIC_REALM_API_URL
     */
    publicApiUrl: string
    /**
     * Adds the realm credentials to the Roadiz API requests of the project's fetch instances (`$fetch.create()`),
     * without any change to them: the requests whose `baseURL` is `apiUrl` or `publicApiUrl`.
     * `false`: call `useRoadizRealmRequest()` in your fetch instance.
     */
    fetch: boolean
    /**
     * Roadiz API key, sent as `X-Api-Key` with the module own requests (token, user), never by the proxy:
     * the proxy relays the `X-Api-Key` header sent by the browser instead.
     * @env NUXT_REALM_API_KEY
     */
    apiKey: string
    /** Other headers sent with the server requests to the Roadiz API. */
    apiHeaders: Record<string, string>
    /** JWT endpoint (`Bearer` scheme), relative to `apiUrl`. */
    tokenEndpoint: string
    /** Authenticated user endpoint (`Bearer` scheme), relative to `apiUrl`. */
    userEndpoint: string
    /** Prefix of the module endpoints (session, login, proxy...). */
    routePrefix: string
    session: {
        /** Session cookie name. */
        name: string
        /**
         * Password sealing the session cookie, at least 32 characters. A random one is used in development when empty.
         * @env NUXT_REALM_SESSION_PASSWORD
         */
        password: string
        /** Session lifetime, in seconds. Defaults to the browser session. */
        maxAge: number
    }
    /** Name of the realm component. */
    componentName: string
}

export * from './runtime/types'

export default defineNuxtModule<ModuleOptions>({
    meta: {
        name: '@roadiz/nuxt-realm',
        configKey: 'realm',
        compatibility: {
            nuxt: '>=3.16.0',
        },
    },
    defaults: {
        apiUrl: '',
        publicApiUrl: '',
        fetch: true,
        apiKey: '',
        apiHeaders: {},
        tokenEndpoint: '/token',
        userEndpoint: '/users/me',
        routePrefix: '/api/_realm',
        session: {
            name: 'roadiz-realm',
            password: '',
            maxAge: 0,
        },
        componentName: 'RoadizRealm',
    },
    setup(options, nuxt) {
        const resolver = createResolver(import.meta.url)
        const logger = useLogger('nuxt-realm')
        const runtimeConfig = nuxt.options.runtimeConfig

        runtimeConfig.realm = defu(runtimeConfig.realm, {
            apiUrl: options.apiUrl,
            apiKey: options.apiKey,
            apiHeaders: options.apiHeaders,
            tokenEndpoint: options.tokenEndpoint,
            userEndpoint: options.userEndpoint,
            session: options.session,
        })
        runtimeConfig.public.realm = defu(runtimeConfig.public.realm, {
            routePrefix: options.routePrefix,
            apiUrl: options.publicApiUrl,
        })

        if (nuxt.options.dev && !runtimeConfig.realm.session.password && !process.env.NUXT_REALM_SESSION_PASSWORD) {
            runtimeConfig.realm.session.password = randomBytes(32).toString('hex')
            logger.warn('No session password (NUXT_REALM_SESSION_PASSWORD): using a random one, the realm sessions end when the server restarts.')
        }

        // App
        addImports([
            { name: 'useRoadizRealm', from: resolver.resolve('./runtime/composables/use-roadiz-realm') },
            { name: 'useRoadizRealmProvider', from: resolver.resolve('./runtime/composables/use-roadiz-realm-provider') },
            { name: 'ROADIZ_REALM_KEY', from: resolver.resolve('./runtime/composables/use-roadiz-realm') },
            { name: 'useRoadizRealmSession', from: resolver.resolve('./runtime/composables/use-roadiz-realm-session') },
            { name: 'useRoadizRealmRequest', from: resolver.resolve('./runtime/composables/use-roadiz-realm-request') },
        ])
        addComponent({
            name: options.componentName,
            filePath: resolver.resolve('./runtime/components/RoadizRealm'),
        })
        addPlugin({
            src: resolver.resolve('./runtime/plugins/realm-state.server'),
            mode: 'server',
        })

        if (options.fetch) {
            addPlugin(resolver.resolve('./runtime/plugins/realm-fetch'))
        }

        // Server
        // The module routes are per-user: never cached by Nitro, even under a `/**` `swr` / `isr` / `cache` rule
        // (the cached handler would also drop the request headers the proxy relies on).
        const routesPattern = joinURL(options.routePrefix, '**')

        nuxt.options.routeRules ||= {}
        nuxt.options.routeRules[routesPattern] = { ...nuxt.options.routeRules[routesPattern], cache: false }

        // The pages rendered with a realm session are sent as `private`: only recent nitropack versions refuse
        // to store them in the Nitro cache
        nuxt.hook('nitro:config', (nitroConfig) => {
            const cachingRules = getCachingRouteRules(nitroConfig.routeRules, [routesPattern])

            if (!cachingRules.length) return

            const version = getNitropackVersion(nuxt.options.rootDir)

            if (version && isOlderVersion(version, MIN_SAFE_NITROPACK_VERSION)) {
                logger.warn(`Route rules cache responses with Nitro (${cachingRules.join(', ')}), but nitropack ${version} stores the \`private\` ones: a page rendered with a realm session could be served to other visitors. Upgrade nitropack to ${MIN_SAFE_NITROPACK_VERSION} or later.`)
            }
        })

        addServerHandler({
            middleware: true,
            handler: resolver.resolve('./runtime/server/middleware/realm-session'),
        })
        addServerPlugin(resolver.resolve('./runtime/server/plugins/realm-cache-control'))

        const endpoints = [
            { route: 'session', method: 'get', handler: 'session.get' },
            { route: 'password', method: 'post', handler: 'password.post' },
            { route: 'attach', method: 'post', handler: 'attach.post' },
            { route: 'login', method: 'post', handler: 'login.post' },
            { route: 'logout', method: 'post', handler: 'logout.post' },
            { route: 'user', method: 'get', handler: 'user.get' },
        ] as const

        for (const { route, method, handler } of endpoints) {
            addServerHandler({
                route: joinURL(options.routePrefix, route),
                method,
                handler: resolver.resolve(`./runtime/server/api/${handler}`),
            })
        }

        addServerHandler({
            route: joinURL(options.routePrefix, 'proxy/**'),
            handler: resolver.resolve('./runtime/server/api/proxy'),
        })
    },
})

declare module '@nuxt/schema' {
    interface RuntimeConfig {
        realm: {
            apiUrl: string
            apiKey: string
            apiHeaders: Record<string, string>
            tokenEndpoint: string
            userEndpoint: string
            session: ModuleOptions['session']
        }
    }
    interface PublicRuntimeConfig {
        realm: {
            routePrefix: string
            apiUrl: string
        }
    }
}
