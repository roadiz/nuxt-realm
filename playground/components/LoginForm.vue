<script setup lang="ts">
const { login } = useRoadizRealm()
const credentials = reactive({ username: '', password: '' })
const error = ref('')

async function submit() {
    error.value = ''

    await login(credentials).catch(() => {
        error.value = 'Invalid credentials'
    })
}
</script>

<template>
    <form @submit.prevent="submit">
        <label>
            Username
            <input
                v-model="credentials.username"
                name="username"
                autocomplete="username"
                required
            >
        </label>
        <label>
            Password
            <input
                v-model="credentials.password"
                name="password"
                type="password"
                autocomplete="current-password"
                required
            >
        </label>
        <button type="submit">
            Log in
        </button>
        <p
            v-if="error"
            role="alert"
        >
            {{ error }}
        </p>
    </form>
</template>
