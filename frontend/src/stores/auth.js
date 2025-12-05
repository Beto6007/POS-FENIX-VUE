import { defineStore } from 'pinia';
import axios from 'axios';
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';

export const useAuthStore = defineStore('auth', () => {
    const user = ref(JSON.parse(localStorage.getItem('user')) || null);
    const token = ref(localStorage.getItem('token') || null);
    const router = useRouter();

    const isAuthenticated = computed(() => !!token.value);

    async function login(email, password) {
        try {
            const response = await axios.post('http://localhost:3000/api/login', { email, password });
            token.value = response.data.token;
            user.value = response.data.user;

            localStorage.setItem('token', token.value);
            localStorage.setItem('user', JSON.stringify(user.value));

            return true;
        } catch (error) {
            console.error('Login error:', error);
            throw error.response?.data?.error || 'Error al iniciar sesión';
        }
    }

    function logout() {
        token.value = null;
        user.value = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        // router.push('/login'); // We can handle redirect in component or here
    }

    return { user, token, isAuthenticated, login, logout };
});
