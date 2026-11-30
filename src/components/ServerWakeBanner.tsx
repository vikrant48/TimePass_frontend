import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { subscribeServerSlow } from '../utils/serverStatus';

/**
 * Shows a small banner at the top of the screen whenever a request is taking
 * longer than usual (typically Render's free server waking up from sleep).
 */
const ServerWakeBanner = () => {
    const [isSlow, setIsSlow] = useState(false);
    const insets = useSafeAreaInsets();

    useEffect(() => subscribeServerSlow(setIsSlow), []);

    if (!isSlow) return null;

    return (
        <View pointerEvents="none" style={[styles.wrapper, { top: insets.top + 8 }]}>
            <View style={styles.banner}>
                <ActivityIndicator size="small" color="#fff" />
                <View style={styles.textWrap}>
                    <Text style={styles.title}>Connecting to server…</Text>
                    <Text style={styles.subtitle}>The server may be waking up. This can take up to a minute.</Text>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    wrapper: {
        position: 'absolute',
        left: 0,
        right: 0,
        alignItems: 'center',
        paddingHorizontal: 16,
        zIndex: 1000,
        elevation: 1000,
    },
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(20, 20, 20, 0.92)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
        maxWidth: 480,
        width: '100%',
    },
    textWrap: {
        marginLeft: 12,
        flex: 1,
    },
    title: {
        color: '#fff',
        fontWeight: '700',
        fontSize: 14,
    },
    subtitle: {
        color: '#ddd',
        fontSize: 12,
        marginTop: 2,
    },
});

export default ServerWakeBanner;
