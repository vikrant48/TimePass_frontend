import { createNavigationContainerRef } from '@react-navigation/native';

/** Lets code outside screens (e.g. notification handlers) navigate. */
export const navigationRef = createNavigationContainerRef<any>();

/** Opens the screen a push notification points to. Returns false if it couldn't navigate yet. */
export const openFromNotification = (data: any): boolean => {
    if (!data?.type || !navigationRef.isReady()) return false;

    switch (data.type) {
        case 'DIRECT_MESSAGE':
            if (!data.senderId) return true;
            navigationRef.navigate('ChatDetail', {
                otherUser: { id: data.senderId, username: data.senderUsername || 'Chat' },
            });
            return true;
        case 'GROUP_MESSAGE':
            if (!data.groupId) return true;
            navigationRef.navigate('ChatDetail', {
                group: { id: data.groupId, name: data.groupName || 'Group' },
            });
            return true;
        case 'FRIEND_REQUEST':
            navigationRef.navigate('FriendRequests');
            return true;
        case 'GROUP_INVITE':
            navigationRef.navigate('Main', { screen: 'ChatsTab' });
            return true;
        default:
            return true;
    }
};
