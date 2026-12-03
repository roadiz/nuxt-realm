import { describe, expect, it, vi } from 'vitest'
import type { FetchContext } from 'ofetch'
import { createFetch } from 'ofetch'
import { defineRealmHook, isRealmApiUrl, wrapFetchCreate } from '../src/runtime/utils/fetch'

function createTestFetch() {
    const fetch = vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } }))

    return { $fetch: createFetch({ fetch: fetch as unknown as typeof globalThis.fetch }), fetch }
}

describe('isRealmApiUrl', () => {
    it('matches the API URL exactly, trailing slash ignored', () => {
        expect(isRealmApiUrl('https://api.example.com/api', ['https://api.example.com/api'])).toBe(true)
        expect(isRealmApiUrl('https://api.example.com/api/', ['', 'https://api.example.com/api'])).toBe(true)
    })

    it('does not match another API, another path or no base URL', () => {
        const apiUrls = ['https://api.example.com/api']

        expect(isRealmApiUrl('https://other.example.com/api', apiUrls)).toBe(false)
        expect(isRealmApiUrl('https://api.example.com', apiUrls)).toBe(false)
        expect(isRealmApiUrl('https://api.example.com/api/v2', apiUrls)).toBe(false)
        expect(isRealmApiUrl(undefined, apiUrls)).toBe(false)
        expect(isRealmApiUrl('https://api.example.com/api', [undefined, ''])).toBe(false)
    })
})

describe('wrapFetchCreate', () => {
    it('runs the realm hook last, after the instance hooks', async () => {
        const { $fetch } = createTestFetch()
        const calls: string[] = []

        wrapFetchCreate($fetch, () => defineRealmHook(() => {
            calls.push('realm')
        }))

        const instance = $fetch.create({
            baseURL: 'https://api.example.com/api',
            onRequest() {
                calls.push('project')
            },
        })

        await instance('/web_response_by_path')

        expect(calls).toEqual(['project', 'realm'])
    })

    it('lets the realm hook change the request', async () => {
        const { $fetch, fetch } = createTestFetch()

        wrapFetchCreate($fetch, () => defineRealmHook((context: FetchContext) => {
            context.options.baseURL = '/api/_realm/proxy'
        }))

        await $fetch.create({ baseURL: 'https://api.example.com/api' })('/web_response_by_path')

        expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe('/api/_realm/proxy/web_response_by_path')
    })

    it('keeps the hooks array of the instance', async () => {
        const { $fetch } = createTestFetch()
        const hooks = [() => {}]

        wrapFetchCreate($fetch, () => defineRealmHook(() => {}))
        $fetch.create({ onRequest: hooks })

        expect(hooks).toHaveLength(1)
    })

    it('wraps once and never adds the realm hook twice', async () => {
        const { $fetch } = createTestFetch()
        const realmHook = defineRealmHook(vi.fn())
        const createHook = vi.fn(() => realmHook)

        wrapFetchCreate($fetch, createHook)
        wrapFetchCreate($fetch, createHook)

        await $fetch.create({ onRequest: [realmHook] })('/foo')
        await $fetch.create({})('/foo')

        expect(createHook).toHaveBeenCalledTimes(1)
        expect(realmHook).toHaveBeenCalledTimes(2)
    })

    it('leaves the instance as is without a realm hook', async () => {
        const { $fetch } = createTestFetch()
        const onRequest = vi.fn()

        wrapFetchCreate($fetch, () => undefined)
        await $fetch.create({ onRequest })('/foo')

        expect(onRequest).toHaveBeenCalledTimes(1)
    })
})
