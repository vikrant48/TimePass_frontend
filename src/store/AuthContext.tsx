import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { getErrorMessage } from '../utils/errors';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config';

const STORAGE_KEY = 'timepass.auth';

interface AuthContextType {
    user: any;
    token: string | null;
    login: (email: string, password: string) => Promise<any>;
    register: (username: string, email: string, password: string) => Promise<void>;
    logout: () => void;
    setUser: (user: any) => void;
    updatePushToken: (pushToken: string) => Promise<void>;
    isLoading: boolean;
    /** True while the saved login is being restored on app start */
    isRestoring: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<any>(null);
    const [token, setToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isRestoring, setIsRestoring] = useState(true);
    const tokenRef = useRef<string | null>(null);
    tokenRef.current = token;

    const logout = () => {
        setUser(null);
        setToken(null);
        AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    };

    // 1. Restore the saved login when the app starts
    useEffect(() => {
        const restore = async () => {
            try {
                const saved = await AsyncStorage.getItem(STORAGE_KEY);
                if (!saved) return;

                const { user: savedUser, token: savedToken } = JSON.parse(saved);
                if (!savedUser?.id || !savedToken) return;

                setUser(savedUser);
                setToken(savedToken);

                // Check the token in the background and refresh the profile.
                // Only log out if the server explicitly rejects it (401) —
                // not on network errors, so a sleeping server doesn't log you out.
                axios.get(`${API_URL}/api/auth/profile/${savedUser.id}`, {
                    headers: { Authorization: `Bearer ${savedToken}` },
                })
                    .then(res => setUser((prev: any) => prev ? { ...prev, ...res.data } : prev))
                    .catch(err => {
                        if (err.response?.status === 401 || err.response?.status === 404) logout();
                    });
            } catch (error) {
                console.error('Error restoring login:', error);
            } finally {
                setIsRestoring(false);
            }
        };
        restore();
    }, []);

    // 2. Save the login whenever it changes
    useEffect(() => {
        if (isRestoring) return;
        if (user && token) {
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ user, token })).catch(() => {});
        }
    }, [user, token, isRestoring]);

    // 3. If any request says our token is no longer valid, log out
    useEffect(() => {
        const interceptor = axios.interceptors.response.use(
            response => response,
            error => {
                const message: string = error.response?.data?.message || '';
                if (error.response?.status === 401 && tokenRef.current && message.startsWith('Not authorized')) {
                    logout();
                }
                return Promise.reject(error);
            }
        );
        return () => axios.interceptors.response.eject(interceptor);
    }, []);

    const login = async (email: string, password: string) => {
        setIsLoading(true);
        try {
            const response = await axios.post(`${API_URL}/api/auth/login`, { email, password });
            setUser(response.data);
            setToken(response.data.token);
            return response.data;
        } catch (error) {
            console.error('Login error:', error);
            throw error;
        } finally {
            setIsLoading(false);
        }
    };

    const register = async (username: string, email: string, password: string) => {
        setIsLoading(true);
        try {
            const response = await axios.post(`${API_URL}/api/auth/register`, { username, email, password });
            setUser(response.data);
            setToken(response.data.token);
        } catch (error: any) {
            console.error('Register error:', error);
            throw new Error(getErrorMessage(error, 'Registration failed. Please try again.'));
        } finally {
            setIsLoading(false);
        }
    };

    const updatePushToken = async (pushToken: string) => {
        if (!token) return;
        try {
            await axios.post(`${API_URL}/api/auth/push-token`, { pushToken }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setUser((prev: any) => prev ? ({ ...prev, pushToken }) : null);
        } catch (error) {
            console.error('Error updating push token on backend:', error);
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            token,
            login,
            register,
            logout,
            setUser,
            updatePushToken,
            isLoading,
            isRestoring
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
