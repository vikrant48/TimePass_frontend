import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import MainNavigator from './src/navigation/MainNavigator';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider, useAuth } from './src/store/AuthContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { registerForPushNotificationsAsync } from './src/utils/notificationHelper';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ServerWakeBanner from './src/components/ServerWakeBanner';
import { wakeUpServer } from './src/utils/serverStatus';
import { useAppUpdates } from './src/utils/appUpdates';
import { navigationRef, openFromNotification } from './src/navigation/navigationRef';
import { Platform } from 'react-native';

function AppInner() {
  const { theme } = useTheme();
  const { user, token, updatePushToken } = useAuth();
  // A notification tapped before we could navigate (app starting / not logged in yet)
  const pendingNotificationRef = React.useRef<any>(null);
  const handledNotificationIds = React.useRef(new Set<string>());
  const userRef = React.useRef<any>(null);
  userRef.current = user;

  // Download new app versions automatically (EAS Update)
  useAppUpdates();

  // Start waking up the (free-tier) server right away, before the user logs in
  React.useEffect(() => {
    wakeUpServer();
  }, []);

  React.useEffect(() => {
    if (token && user && !user.pushToken) {
      registerForPushNotificationsAsync().then(pushToken => {
        if (pushToken) {
          updatePushToken(pushToken);
        }
      });
    }
  }, [token, user]);

  // Try to open the screen for a tapped notification; keep it for later if we can't yet
  const handleNotificationResponse = (response: Notifications.NotificationResponse) => {
    // Each tap is handled only once
    const id = response.notification.request.identifier;
    if (handledNotificationIds.current.has(id)) return;
    handledNotificationIds.current.add(id);

    const data = response.notification.request.content.data;
    if (!userRef.current || !openFromNotification(data)) {
      pendingNotificationRef.current = data;
    }
  };

  // Tapping a notification opens the matching chat / screen
  React.useEffect(() => {
    if (Platform.OS === 'web') return;

    const subscription = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);

    // The app was closed and launched by tapping a notification
    Notifications.getLastNotificationResponseAsync()
      .then(response => {
        if (response) handleNotificationResponse(response);
      })
      .catch(() => {});

    return () => subscription.remove();
  }, []);

  // Once logged in and navigation is ready, open any notification that was waiting
  const flushPendingNotification = React.useCallback(() => {
    if (user && pendingNotificationRef.current && openFromNotification(pendingNotificationRef.current)) {
      pendingNotificationRef.current = null;
    }
  }, [user]);

  React.useEffect(() => {
    // Wait a tick so the logged-in screens are mounted
    const t = setTimeout(flushPendingNotification, 300);
    return () => clearTimeout(t);
  }, [flushPendingNotification]);

  return (
    <NavigationContainer theme={theme} ref={navigationRef} onReady={flushPendingNotification}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <MainNavigator />
      <ServerWakeBanner />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ThemeProvider>
          <AppInner />
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
