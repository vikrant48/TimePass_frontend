import { Alert, AlertButton, Platform } from 'react-native';

/**
 * Cross-platform replacement for Alert.alert.
 * React Native's Alert.alert does nothing on web, so on web we fall back to
 * window.alert / window.confirm.
 */
export const showAlert = (title: string, message?: string, buttons?: AlertButton[]) => {
    if (Platform.OS !== 'web') {
        Alert.alert(title, message, buttons);
        return;
    }

    const text = [title, message].filter(Boolean).join('\n\n');
    const actions = (buttons || []).filter(b => b.style !== 'cancel' && b.onPress);

    if (actions.length === 0) {
        window.alert(text);
        buttons?.find(b => b.onPress)?.onPress?.();
        return;
    }

    if (actions.length === 1) {
        if (window.confirm(text)) actions[0]?.onPress?.();
        return;
    }

    // Several options (e.g. "Edit" / "Unsend"): ask about each one in turn
    for (const action of actions) {
        if (window.confirm(`${text}\n\n${action.text}?`)) {
            action.onPress?.();
            return;
        }
    }
};
