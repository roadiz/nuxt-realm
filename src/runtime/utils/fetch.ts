import type { $Fetch, FetchContext, FetchOptions } from 'ofetch'
import { withoutTrailingSlash } from 'ufo'

type FetchHook = (context: FetchContext) => void | Promise<void>
type FetchCreate = $Fetch['create']

const WRAPPED = Symbol.for('roadiz-realm:fetch-create')
const realmHooks = new WeakSet<FetchHook>()

/**
 * Whether a request `baseURL` is the Roadiz API URL: an exact match (trailing slash ignored), so the credentials
 * are never sent to another API, nor to another path of the same host.
 */
export function isRealmApiUrl(baseURL: string | undefined, apiUrls: readonly (string | undefined)[]): boolean {
    if (!baseURL) return false

    const base = withoutTrailingSlash(baseURL)

    return apiUrls.some(url => !!url && withoutTrailingSlash(url) === base)
}

/**
 * Marks a hook as the realm one, so an instance never gets it twice.
 */
export function defineRealmHook(hook: FetchHook): FetchHook {
    realmHooks.add(hook)

    return hook
}

function toArray<T>(value: T | T[] | undefined): T[] {
    return Array.isArray(value) ? value : value ? [value] : []
}

/**
 * Appends the realm hook, last, to the `onRequest` hooks of every instance made with `$fetch.create()`:
 * ofetch doesn't merge the hooks of the instance with the ones of its parent, so `$fetch` defaults wouldn't do.
 * `createHook` is called for each new instance: undefined leaves it as is (i.e. no Nuxt context).
 * Idempotent: `$fetch` is wrapped once, even if the plugin runs for every server request.
 */
export function wrapFetchCreate($fetch: $Fetch, createHook: () => FetchHook | undefined): void {
    const target = $fetch as $Fetch & { [WRAPPED]?: true }

    if (target[WRAPPED]) return

    const create = $fetch.create

    const wrappedCreate: FetchCreate = (defaults: FetchOptions = {}, globalOptions) => {
        const hooks = toArray(defaults.onRequest as FetchHook | FetchHook[] | undefined)
        const hook = hooks.some(h => realmHooks.has(h)) ? undefined : createHook()

        return create(hook ? { ...defaults, onRequest: [...hooks, hook] } : defaults, globalOptions)
    }

    target.create = wrappedCreate
    target[WRAPPED] = true
}
