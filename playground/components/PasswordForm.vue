<script setup lang="ts">
const { authWithPassword } = useRoadizRealm()
const password = ref('')
const error = ref('')

async function submit() {
    error.value = ''

    await authWithPassword(password.value).catch(() => {
        error.value = 'Wrong password'
    })
}
</script>

<template>
    <form @submit.prevent="submit">
        <label>
            Password
            <input
                v-model="password"
                name="password"
                type="password"
                autocomplete="current-password"
                required
            >
        </label>
        <button type="submit">
            Submit
        </button>
        <p
            v-if="error"
            role="alert"
        >
            {{ error }}
        </p>
    </form>
</template>
