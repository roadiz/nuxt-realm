<script setup lang="ts">
import type { RoadizWebResponse } from '@roadiz/types'

const route = useRoute()
const fetch = useRoadizFetchFactory()
const { data: webResponse } = await useAsyncData(`web-response-${route.path}`, () =>
    fetch<RoadizWebResponse>('/web_response_by_path', { query: { path: route.path } }))
</script>

<template>
    <RoadizRealm
        v-slot="{ realm, isAuthenticated, isPasswordScheme, isBearerScheme }"
        :response="webResponse ?? undefined"
    >
        <nav>
            <NuxtLink to="/">
                Home
            </NuxtLink>
            <NuxtLink to="/protected">
                Protected
            </NuxtLink>
            <NuxtLink to="/protected/child">
                Protected child
            </NuxtLink>
            <NuxtLink to="/members">
                Members
            </NuxtLink>
        </nav>
        <main>
            <template v-if="realm && realm.behaviour === 'hide_blocks' && !isAuthenticated">
                <PasswordForm v-if="isPasswordScheme" />
                <LoginForm v-else-if="isBearerScheme" />
            </template>
            <pre v-else>{{ webResponse?.blocks }}</pre>
        </main>
    </RoadizRealm>
</template>
