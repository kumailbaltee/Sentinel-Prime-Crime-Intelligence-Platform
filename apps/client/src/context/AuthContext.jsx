import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import authService, { api } from '../services/authService';

const AuthContext = createContext();

const TOKEN_KEY = 'token';
const REFRESH_KEY = 'refreshToken';

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(localStorage.getItem(TOKEN_KEY) || null);
    const [loading, setLoading] = useState(true);

    const clearSession = useCallback(() => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        setToken(null);
        setUser(null);
    }, []);

    useEffect(() => {
        const loadUser = async () => {
            if (!token) {
                setLoading(false);
                return;
            }
            try {
                const userData = await authService.getMe(token);
                setUser(userData);
            } catch (err) {
                // The access token may simply have expired. A held refresh
                // token is exchanged before the session is abandoned.
                const refreshed = await api
                    .post('/auth/refresh-token', { refreshToken: localStorage.getItem(REFRESH_KEY) })
                    .then(res => res.data?.accessToken)
                    .catch(() => null);

                if (refreshed) {
                    localStorage.setItem(TOKEN_KEY, refreshed);
                    setToken(refreshed);
                    try {
                        setUser(await authService.getMe(refreshed));
                    } catch (e) {
                        clearSession();
                    }
                } else {
                    clearSession();
                }
            } finally {
                setLoading(false);
            }
        };
        loadUser();
    }, [token, clearSession]);

    const login = (newToken, newUser, refreshToken) => {
        localStorage.setItem(TOKEN_KEY, newToken);
        if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
        setToken(newToken);
        setUser(newUser);
    };

    const logout = () => {
        const refreshToken = localStorage.getItem(REFRESH_KEY);
        if (refreshToken) {
            authService.logout(refreshToken).catch(() => {});
        }
        clearSession();
    };

    const isAuthenticated = () => !!token;

    const hasRole = (roles) => {
        if (!user) return false;
        return roles.includes(user.role);
    };

    /** Does the signed-in role hold a permission? */
    const can = (permission) => {
        if (!user) return false;
        return (user.permissions || []).includes(permission);
    };

    return (
        <AuthContext.Provider
            value={{ user, token, loading, login, logout, isAuthenticated, hasRole, can }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
