import axios from 'axios';
import { API_URL } from '../config';

// Don't let a request hang forever. Render's free plan can take ~60s to wake up.
axios.defaults.timeout = 90000;

/** How long a request may take before we tell the user the server is waking up */
const SLOW_AFTER_MS = 4000;

type Listener = (isSlow: boolean) => void;
const listeners = new Set<Listener>();
let slowCount = 0;

const notify = () => listeners.forEach(l => l(slowCount > 0));

const finish = (config: any) => {
    if (!config) return;
    clearTimeout(config.__slowTimer);
    if (config.__isSlow) {
        config.__isSlow = false;
        slowCount = Math.max(0, slowCount - 1);
        notify();
    }
};

axios.interceptors.request.use(config => {
    const c: any = config;
    c.__slowTimer = setTimeout(() => {
        c.__isSlow = true;
        slowCount += 1;
        notify();
    }, SLOW_AFTER_MS);
    return config;
});

axios.interceptors.response.use(
    response => {
        finish(response.config);
        return response;
    },
    error => {
        finish(error.config);
        return Promise.reject(error);
    }
);

/** Subscribe to "a request is taking unusually long" changes. Returns an unsubscribe function. */
export const subscribeServerSlow = (listener: Listener) => {
    listeners.add(listener);
    listener(slowCount > 0);
    return () => {
        listeners.delete(listener);
    };
};

/** Ping the server so it starts waking up while the user is still on the login screen. */
export const wakeUpServer = () => {
    axios.get(`${API_URL}/`).catch(() => {});
};
