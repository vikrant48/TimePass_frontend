import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { showAlert } from './alert';

/** Don't check more often than this when the app comes back to the foreground */
const MIN_CHECK_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Over-the-air updates (EAS Update): when the app opens or returns to the
 * foreground, download any new version in the background and offer to restart.
 * If the user picks "Later", the update is applied automatically on next launch.
 */
export const useAppUpdates = () => {
    const lastCheckRef = useRef(0);
    const promptedRef = useRef(false);

    useEffect(() => {
        // Updates only work in real builds (APK), not in Expo Go / dev / web
        if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;

        const check = async () => {
            if (promptedRef.current) return;
            if (Date.now() - lastCheckRef.current < MIN_CHECK_INTERVAL_MS) return;
            lastCheckRef.current = Date.now();

            try {
                const result = await Updates.checkForUpdateAsync();
                if (!result.isAvailable) return;

                await Updates.fetchUpdateAsync();
                promptedRef.current = true;
                showAlert('Update ready 🎉', 'A new version of TimePass has been downloaded.', [
                    { text: 'Later', style: 'cancel' },
                    { text: 'Restart now', onPress: () => Updates.reloadAsync().catch(() => {}) },
                ]);
            } catch (error) {
                // No internet or update server unreachable: just try again later
                console.log('Update check failed:', error);
            }
        };

        check();
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') check();
        });
        return () => subscription.remove();
    }, []);
};
