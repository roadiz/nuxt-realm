import type { RoadizSecureRealm, RoadizWebResponse } from '@roadiz/types'
import type { PropType, SlotsType } from 'vue'
import { defineComponent } from 'vue'
import { useRoadizRealmProvider } from '../composables/use-roadiz-realm-provider'

export interface RoadizRealmSlotProps {
    realm: RoadizSecureRealm | undefined
    isAuthenticated: boolean
    hasPassword: boolean
    loggedIn: boolean
    isPasswordScheme: boolean
    isBearerScheme: boolean
}

/**
 * Renderless component: provides the realm of a web response to its descendants (see `useRoadizRealm()`)
 * and exposes its state to the default slot.
 */
export default defineComponent({
    name: 'RoadizRealm',
    props: {
        response: {
            type: Object as PropType<RoadizWebResponse>,
            default: undefined,
        },
        /** Page path, as passed to `/web_response_by_path`, when it differs from the route path. */
        path: {
            type: String,
            default: undefined,
        },
        /** Keys of the data to refresh once authenticated. Defaults to all. */
        dataKeys: {
            type: [String, Array] as PropType<string | string[]>,
            default: undefined,
        },
    },
    slots: Object as SlotsType<{ default: RoadizRealmSlotProps }>,
    setup(props, { slots }) {
        const context = useRoadizRealmProvider(() => props.response, {
            path: () => props.path,
            dataKeys: () => props.dataKeys,
        })

        return () => slots.default?.({
            realm: context.realm.value,
            isAuthenticated: context.isAuthenticated.value,
            hasPassword: context.hasPassword.value,
            loggedIn: context.loggedIn.value,
            isPasswordScheme: context.isPasswordScheme.value,
            isBearerScheme: context.isBearerScheme.value,
        })
    },
})
