import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export const api = axios.create({
    baseURL: API_URL
});

const TOKEN_KEY = 'token';
const REFRESH_KEY = 'refreshToken';

const readToken = () => localStorage.getItem(TOKEN_KEY);
const readRefreshToken = () => localStorage.getItem(REFRESH_KEY);

const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
};

api.interceptors.request.use((config) => {
    const token = readToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

/**
 * Exchange the refresh token for a new access token.
 *
 * It goes through a bare axios instance so it cannot re-enter this
 * interceptor and recurse.
 */
let refreshInFlight = null;

const refreshAccessToken = async () => {
    const refreshToken = readRefreshToken();
    if (!refreshToken) return null;

    // Only one refresh at a time — concurrent 401s share the same promise.
    if (!refreshInFlight) {
        refreshInFlight = axios
            .post(`${API_URL}/auth/refresh-token`, { refreshToken })
            .then((res) => {
                const token = res.data?.accessToken;
                if (token) {
                    localStorage.setItem(TOKEN_KEY, token);
                    if (res.data?.refreshToken) {
                        localStorage.setItem(REFRESH_KEY, res.data.refreshToken);
                    }
                }
                return token || null;
            })
            .catch(() => null)
            .finally(() => { refreshInFlight = null; });
    }
    return refreshInFlight;
};

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const status = error.response?.status;
        const original = error.config;

        // A 401 may simply mean the short-lived access token expired. If a
        // refresh token is held, exchange it and retry the request once.
        if (status === 401 && original && !original._retried && readRefreshToken()) {
            original._retried = true;
            const token = await refreshAccessToken();
            if (token) {
                original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
                return api(original);
            }
        }

        // Only sign the user out when the request actually carried a session.
        // A 401 from a public endpoint must not sign a visitor out or bounce
        // them back to /login.
        if (status === 401 && readToken()) {
            clearSession();
            if (!window.location.pathname.startsWith('/login')) {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

const authService = {
    login: async (email, password) => {
        const res = await api.post('/auth/login', { email, password });
        return res.data;
    },
    register: async (payload) => {
        const res = await api.post('/auth/register', payload);
        return res.data;
    },
    resendOTP: async (email, purpose) => {
        const res = await api.post('/auth/resend-otp', { email, purpose });
        return res.data;
    },
    verifyOTP: async (email, otp) => {
        const res = await api.post('/auth/verify-otp', { email, otp });
        return res.data;
    },
    getPermissions: async () => {
        const res = await api.get('/auth/permissions');
        return res.data;
    },
    /** Public — the sign-up screen needs the role list and password policy. */
    getRegistrationOptions: async () => {
        const res = await api.get('/auth/registration-options');
        return res.data;
    },
    refreshToken: async (refreshToken) => {
        const res = await api.post('/auth/refresh-token', { refreshToken });
        return res.data;
    },
    logout: async (refreshToken) => {
        const res = await api.post('/auth/logout', { refreshToken });
        return res.data;
    },
    forgotPassword: async (email) => {
        const res = await api.post('/auth/forgot-password', { email });
        return res.data;
    },
    resetPassword: async (token, newPassword) => {
        const res = await api.post('/auth/reset-password', { token, newPassword });
        return res.data;
    },
    googleAuth: async (token) => {
        const res = await api.post('/auth/google-oauth', { token });
        return res.data;
    },
    getMe: async (token) => {
        // use basic axios to avoid interceptor loop if token is invalid
        const res = await axios.get(`${API_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        return res.data;
    }
};

export default authService;
