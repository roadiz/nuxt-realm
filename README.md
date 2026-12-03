# nuxt-realm

Roadiz realm authentication with Nuxt (3.16+ and 4).

Roadiz realms protect content with a password (`PasswordQuery` scheme) or a user JWT (`Bearer` scheme).
This module keeps the credentials in a sealed, `httpOnly` session cookie (h3 `useSession`): they never reach the browser JavaScript.

- The credentials are added to the Roadiz API requests of the project's fetch instances (`$fetch.create()`, i.e. `useRoadizFetchFactory()`) without any change to them.

- Server side, the protected content is rendered directly: the credentials are added to the Roadiz API requests made during the SSR.
- Client side, the Roadiz API requests of a protected page go through a proxy endpoint of the module, which adds the credentials.
- A response rendered with a realm session is sent with `Cache-Control: private, no-cache, no-store, must-revalidate`.

## Setup

```bash
pnpm add @roadiz/nuxt-realm
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
    modules: ['@roadiz/nuxt-realm'],
    realm: {
        // Roadiz API URL, `/api` prefix included (NUXT_REALM_API_URL)
        apiUrl: 'https://api.example.com/api',
    },
})
```

```dotenv
NUXT_REALM_API_URL=https://api.example.com/api
# Only when the browser calls the API with another URL than the server (internal server URL)
NUXT_PUBLIC_REALM_API_URL=
# Seals the session cookie: at least 32 characters (a random one is used in development when empty)
NUXT_REALM_SESSION_PASSWORD=
# Optional, sent as X-Api-Key by the server
NUXT_REALM_API_KEY=
```

### Options

| Option              | Default         | Description                                                                 |
|---------------------|-----------------|-----------------------------------------------------------------------------|
| `apiUrl`            | `''`            | Roadiz API URL, `/api` prefix included. Sent to the browser (page payload) when `publicApiUrl` is not set. `NUXT_REALM_API_URL` |
| `publicApiUrl`      | `''`            | Roadiz API URL as the browser calls it, when it differs from `apiUrl`. Defaults to `apiUrl`. `NUXT_PUBLIC_REALM_API_URL` |
| `fetch`             | `true`          | Adds the credentials to the requests of the `$fetch.create()` instances whose `baseURL` is `apiUrl` or `publicApiUrl`. `false`: call `useRoadizRealmRequest()` yourself. |
| `apiKey`            | `''`            | Sent as `X-Api-Key` with the module own requests (token, user), never by the proxy: the proxy relays the `X-Api-Key` header sent by the browser (your fetch instance) instead. `NUXT_REALM_API_KEY` |
| `apiHeaders`        | `{}`            | Other headers sent with the module own requests to the API, never by the proxy. |
| `tokenEndpoint`     | `'/token'`      | JWT endpoint (`Bearer` scheme), relative to `apiUrl`.                       |
| `userEndpoint`      | `'/users/me'`   | Authenticated user endpoint (`Bearer` scheme), relative to `apiUrl`.        |
| `routePrefix`       | `'/api/_realm'` | Prefix of the module endpoints.                                             |
| `session.name`      | `'roadiz-realm'`| Session cookie name.                                                        |
| `session.password`  | `''`            | Seals the session cookie, 32 characters min. `NUXT_REALM_SESSION_PASSWORD`  |
| `session.maxAge`    | `0`             | Session lifetime in seconds. `0`: until the browser closes.                 |
| `componentName`     | `'RoadizRealm'` | Name of the realm component.                                                |

## Usage

### 1. Add the credentials to the Roadiz requests

Nothing to do: the module adds the realm credentials to the read requests (`GET` / `HEAD`, relative URL) of every fetch instance made with `$fetch.create()` whose `baseURL` is the Roadiz API URL: `apiUrl` on the server, `publicApiUrl` (or else `apiUrl`) in the browser.
The match is exact (trailing slash ignored): an instance with another `baseURL` (another API, `https://api.example.com` without the `/api` prefix) is left as is.
Your `useRoadizFetchFactory()` stays unchanged:

```ts
// composables/use-roadiz-fetch-factory.ts
export function useRoadizFetchFactory() {
    return $fetch.create({
        baseURL: useApiUrl(), // the Roadiz API URL: `realm.apiUrl` / `realm.publicApiUrl`
        onRequest(context) {
            // locale, preview token...
        },
    })
}
```

The realm hook runs after the `onRequest` hooks of the instance, so a preview token still wins over the user JWT.
The page is identified by the current route path.
Client side, the requests of a protected page are sent to the module proxy; when it refuses a request (401 / 403: logout in another tab, expired or revoked JWT), the realm state is fetched again: the next requests of the page are sent straight to the API.

If the server calls the API with an internal URL (`http://api` in Docker), set `realm.apiUrl` to this URL and `realm.publicApiUrl` to the public one: without `publicApiUrl`, `apiUrl` is sent to the browser in the page payload.

#### Manual setup

The automatic setup doesn't handle:

- an `onRequest` option given to a single request (`fetch(url, { onRequest })`): ofetch replaces the instance hooks with it;
- the requests made in a route middleware: the current route is still the previous one (`/` during the SSR).

For those, call `useRoadizRealmRequest()` where the fetch instance is created, then its `onRequest` **last** in the hook that runs: the `onRequest` of the request, or the one of the instance with the target path in a route middleware (`realmRequest.onRequest(context, to.path)`).
It is safe alongside the automatic setup. Set `realm.fetch: false` to only use the manual one.

```ts
export function useRoadizFetchFactory() {
    const realmRequest = useRoadizRealmRequest()

    return $fetch.create({
        baseURL: useApiUrl(),
        onRequest(context) {
            // locale, preview token...

            realmRequest.onRequest(context)
        },
    })
}
```

### 2. Provide the realm of the page

`<RoadizRealm>` is renderless: it provides the realm of a web response to its descendants and exposes its state to its default slot.

```vue
<template>
    <RoadizRealm
        v-slot="{ realm, isAuthenticated }"
        :response="webResponse"
    >
        <main>
            <RealmForm v-if="realm?.behaviour === 'hide_blocks' && !isAuthenticated" />
            <BlockFactory v-else :blocks="webResponse.blocks" />
        </main>
    </RoadizRealm>
</template>
```

| Prop       | Description                                                                         |
|------------|-------------------------------------------------------------------------------------|
| `response` | The Roadiz web response of the page.                                                |
| `path`     | Page path passed to `/web_response_by_path`, when it differs from the route path (i.e. without the locale prefix). Defaults to the route path. The credentials are always stored for the route path. |
| `dataKeys` | Keys of the data to refresh once authenticated (`refreshNuxtData`). Defaults to all.|

Slot props: `realm`, `isAuthenticated`, `hasPassword`, `loggedIn`, `isPasswordScheme`, `isBearerScheme`.

`useRoadizRealmProvider(response, { path, dataKeys })` does the same from a `<script setup>`.

### 3. Authenticate

Any descendant reads the realm with `useRoadizRealm()`:

```ts
const {
    realm, // ComputedRef<RoadizSecureRealm | undefined>
    isPasswordScheme,
    isBearerScheme,
    hasPassword, // a password is stored for this realm
    loggedIn, // a user is authenticated
    isAuthenticated, // credentials are stored and the content is not hidden anymore
    authWithPassword, // (password) => Promise<void>, rejects on a wrong password
    login, // ({ username, password }) => Promise<void>, rejects on wrong credentials
    logout, // () => Promise<void>
    refresh, // () => Promise<void>
} = useRoadizRealm()
```

#### Password (`PasswordQuery` scheme)

```vue
<script setup lang="ts">
const { authWithPassword } = useRoadizRealm()
const password = ref('')

function submit() {
    return authWithPassword(password.value)
}
</script>
```

The password is checked against the web response of the page, stored in the session, then the page data is fetched again.
On another page of the same realm (i.e. a child page), the stored password is sent automatically after the first load.

#### User (`Bearer` scheme)

```ts
const { login, logout } = useRoadizRealm()

await login({ username, password })
```

`useRoadizRealmSession()` gives access to the session outside of a realm:

```ts
const {
    state, // ComputedRef<RealmState>: public session state (no credentials)
    loggedIn, // ComputedRef<boolean>: a user is authenticated
    fetch, // () => Promise<RealmSessionResponse>: fetches the session state again
    authWithPassword, // (path, password, routePath?) => Promise<RealmSessionResponse>, see `POST /api/_realm/password`
    attach, // (path, realmId) => Promise<RealmSessionResponse>, see `POST /api/_realm/attach`
    login, // ({ username, password }) => Promise<RealmSessionResponse>
    logout, // () => Promise<RealmSessionResponse>
    fetchUser, // <T>() => Promise<T>: authenticated Roadiz user
} = useRoadizRealmSession()
```

Each call updates `state`. Unlike `useRoadizRealm()`, these methods don't refresh the page data.

## Endpoints

| Route                           | Description                                                                                       |
|---------------------------------|---------------------------------------------------------------------------------------------------|
| `GET /api/_realm/session`       | Public session state (no credentials).                                                            |
| `POST /api/_realm/password`     | `{ path, password, routePath? }`: checks the password against the web response of `path`, stores it for `routePath` (defaults to `path`). |
| `POST /api/_realm/attach`       | `{ path, realmId }`: sends stored credentials with the requests of another route path.            |
| `POST /api/_realm/login`        | `{ username, password }`: gets and stores a user JWT.                                             |
| `POST /api/_realm/logout`       | Forgets the user JWT and the page paths of the `Bearer` realms. The realm passwords are kept.     |
| `GET /api/_realm/user`          | Authenticated Roadiz user.                                                                        |
| `GET /api/_realm/proxy/**`      | Roadiz API proxy (`GET` / `HEAD` only) for the route path given by the `x-roadiz-realm-path` header. Refused (403) without stored credentials for this path. Sends the realm credentials and the `Accept`, `Authorization` and `X-Api-Key` headers of the browser request, never `apiKey` / `apiHeaders`. A 401 forgets the user JWT only when the user endpoint refuses it too. |

The `POST` endpoints only accept same-origin JSON requests (`Content-Type: application/json`, parameters allowed, `Sec-Fetch-Site: same-origin` when sent), against login CSRF.
The public state lists only the page paths whose requests still carry credentials.
Paths are limited to 256 characters.

## HTTP cache

A response rendered with a realm session, and every module endpoint response, is sent as `private`.
The anonymous responses don't get any session cookie, so they stay cacheable.

The module routes (`/api/_realm/**`) are never cached by Nitro, even under a `/**` route rule.
A page rendered with a realm session is not stored by the Nitro cache (`swr`, `isr`, `cache` route rules) either, with nitropack 2.14.0 or later: older versions store `private` responses, and the module warns at build when route rules cache responses with such a version.
But a page cached by Nitro is served as is to every visitor, a visitor with a realm session included: don't cache the protected pages with route rules.

If a reverse proxy (Varnish...) caches the pages, it must not serve a cached page to a request carrying the session cookie (`roadiz-realm`) nor cache the response to such a request.
With [`@rezo-zero/nuxt-cache-control`](https://github.com/rezozero/nuxt-cache-control), add the cookie to `noCacheCookies`.

## Limits

- The session is a cookie (4 KB max): only the last 20 protected page paths are kept, fewer if the session grows over 2500 characters (long JWT). A page dropped from the list is attached again on its next visit. Once no path is left to drop, the oldest passwords of the realms no remaining path refers to are forgotten too: the visitor enters them again.
- The JWT is not refreshed: once expired (`exp` claim), it is forgotten on the next request and the user must log in again. A JWT revoked before its expiry is forgotten when the proxy or `/user` gets a 401, but a server-rendered page still sends it until then.
- Only read requests (`GET` / `HEAD`) carry the realm credentials: a form posted from a protected page is sent without them.
- The `deny` behaviour (the API answers 401 / 403 to the web response) is not handled.

## Migrating from 0.x (Nuxt 2)

- `@nuxtjs/auth-next` is not used anymore: remove the `roadiz` strategy, the auth provider and the i18n plugin.
- `<roadiz-realm>` keeps its name and slot props. The `realm`, `realmAuthWithPassword`, `realmHasPassword`, `realmIsBearerScheme`, `realmIsPasswordScheme` and `realmIsAuthenticated` injections are replaced with `useRoadizRealm()`.
- `$auth.loginWith('roadiz', { data })` becomes `useRoadizRealm().login(data)`, `$auth.loggedIn` becomes `useRoadizRealm().loggedIn`.
- The `$roadiz` axios interceptor is not needed anymore: the module adds the credentials to the `$fetch.create()` instances whose `baseURL` is the Roadiz API URL.

## Development

```bash
pnpm install
pnpm dev:prepare
pnpm dev # playground
pnpm lint
pnpm test
pnpm test:types
```
