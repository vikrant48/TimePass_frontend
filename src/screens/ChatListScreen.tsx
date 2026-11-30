import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../utils/errors';
import { showAlert } from '../utils/alert';
import { View, Text, FlatList, TouchableOpacity, Image, StyleSheet, ActivityIndicator, TextInput, RefreshControl } from 'react-native';
import axios from 'axios';
import { useAuth } from '../store/AuthContext';
import { API_URL } from '../config';
import { Users, UserPlus, Search } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { createSocket } from '../utils/socket';

/** "10:42 AM" today, "Yesterday", "Mon" this week, otherwise "12/03/26" */
const formatChatTime = (dateString?: string) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    const sixDaysAgo = new Date();
    sixDaysAgo.setDate(now.getDate() - 6);
    if (date > sixDaysAgo) return date.toLocaleDateString([], { weekday: 'short' });
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });
};

const ChatListScreen = ({ navigation }: any) => {
    const [people, setPeople] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [invites, setInvites] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [emailMatches, setEmailMatches] = useState<string[]>([]);
    const { token, user } = useAuth();
    const { theme } = useTheme();
    const socketRef = useRef<any>(null);
    const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

    const fetchData = useCallback(async () => {
        try {
            const [convRes, inviteRes] = await Promise.all([
                axios.get(`${API_URL}/api/messages/conversations`, authHeaders),
                axios.get(`${API_URL}/api/groups/invites`, authHeaders),
            ]);
            setPeople(convRes.data.people);
            setGroups(convRes.data.groups);
            setInvites(inviteRes.data);

            // Listen for new messages in all my groups
            socketRef.current?.emit('joinGroupRooms', convRes.data.groups.map((g: any) => g.id));
        } catch (error) {
            console.error('Error fetching chats:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [token]);

    // Refresh shortly after any live event (several events in a row = one refresh)
    const scheduleRefetch = useCallback(() => {
        if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
        refetchTimerRef.current = setTimeout(fetchData, 300);
    }, [fetchData]);

    useEffect(() => {
        socketRef.current = createSocket(token);
        ['newMessage', 'messageSent', 'newGroupMessage', 'newFriendRequest', 'groupInvitation', 'messageStatusUpdate']
            .forEach(event => socketRef.current.on(event, scheduleRefetch));

        fetchData();
        const unsubscribe = navigation.addListener('focus', fetchData);

        return () => {
            unsubscribe();
            socketRef.current?.disconnect();
            if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
        };
    }, [navigation, token]);

    // Show total unread messages as a badge on the "Chats" tab
    const totalUnread = people.reduce((sum, p) => sum + (p.unreadCount || 0), 0);
    useEffect(() => {
        navigation.setOptions({ tabBarBadge: totalUnread > 0 ? (totalUnread > 99 ? '99+' : totalUnread) : undefined });
    }, [totalUnread, navigation]);

    const handleSearch = (query: string) => {
        setSearchQuery(query);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

        if (query.trim().length < 2) {
            setEmailMatches([]);
            return;
        }

        // Also match by email on the server (debounced)
        searchTimerRef.current = setTimeout(async () => {
            setIsSearching(true);
            try {
                const res = await axios.get(`${API_URL}/api/auth/search`, { params: { query }, ...authHeaders });
                setEmailMatches(res.data.map((u: any) => u.id));
            } catch (error) {
                console.error('Search Error:', error);
            } finally {
                setIsSearching(false);
            }
        }, 400);
    };

    const q = searchQuery.trim().toLowerCase();
    const filteredPeople = q
        ? people.filter(p => p.username.toLowerCase().includes(q) || emailMatches.includes(p.id))
        : people;
    const filteredGroups = q ? groups.filter(g => g.name.toLowerCase().includes(q)) : groups;
    const friends = filteredPeople.filter(p => p.connection.status === 'ACCEPTED');
    const others = filteredPeople.filter(p => p.connection.status !== 'ACCEPTED');

    const handleAddFriend = async (receiverId: string) => {
        try {
            await axios.post(`${API_URL}/api/friends/send`, { receiverId }, authHeaders);
            showAlert('Request Sent', 'Friend request sent successfully.');
            fetchData();
        } catch (error: any) {
            showAlert("Couldn't send request", getErrorMessage(error));
        }
    };

    const handleInviteAction = async (groupId: string, status: 'ACCEPTED' | 'REJECTED') => {
        try {
            await axios.post(`${API_URL}/api/groups/respond`, { groupId, status }, authHeaders);
            fetchData();
        } catch (error: any) {
            showAlert("Couldn't respond to invitation", getErrorMessage(error));
        }
    };

    /** Short text for the last message, e.g. "You: 📷 Photo" or "Rahul: hi" */
    const previewText = (m: any, isGroupChat: boolean) => {
        if (!m) return null;
        let text: string = m.content;
        if (m.isDeleted) text = 'This message was deleted';
        else if (text.startsWith('PHOTO_SHARE|')) text = '📷 Photo';
        else if (text.startsWith('VOICE_MESSAGE|')) text = '🎤 Voice message';
        else if (text.startsWith('POST_SHARE|')) text = '📝 Shared a post';

        if (m.senderId === user.id) return `You: ${text}`;
        if (isGroupChat && m.senderUsername) return `${m.senderUsername}: ${text}`;
        return text;
    };

    const Avatar = ({ uri, name }: { uri?: string; name: string }) => (
        <Image
            source={{ uri: uri || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random` }}
            style={[styles.avatar, { backgroundColor: theme.colors.background }]}
        />
    );

    const UnreadBadge = ({ count }: { count: number }) =>
        count > 0 ? (
            <View style={[styles.unreadBadge, { backgroundColor: theme.colors.accent }]}>
                <Text style={styles.unreadText}>{count > 99 ? '99+' : count}</Text>
            </View>
        ) : null;

    // A friend: tap opens the chat, like WhatsApp
    const renderFriend = (item: any) => {
        const preview = previewText(item.lastMessage, false);
        const hasUnread = item.unreadCount > 0;
        return (
            <TouchableOpacity
                style={[styles.chatItem, { borderBottomColor: theme.colors.border }]}
                onPress={() => navigation.navigate('ChatDetail', { otherUser: item })}
            >
                <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: item.id })}>
                    <Avatar uri={item.avatar} name={item.username} />
                </TouchableOpacity>
                <View style={styles.chatInfo}>
                    <View style={styles.row}>
                        <Text style={[styles.username, { color: theme.colors.text }]} numberOfLines={1}>{item.username}</Text>
                        <Text style={[styles.time, { color: hasUnread ? theme.colors.accent : theme.colors.subtext }]}>
                            {formatChatTime(item.lastMessage?.createdAt)}
                        </Text>
                    </View>
                    <View style={styles.row}>
                        <Text
                            style={[
                                styles.lastMessage,
                                { color: hasUnread ? theme.colors.text : theme.colors.subtext },
                                hasUnread && styles.lastMessageUnread,
                                item.lastMessage?.isDeleted && styles.lastMessageDeleted,
                            ]}
                            numberOfLines={1}
                        >
                            {preview ?? 'Say hi 👋'}
                        </Text>
                        <UnreadBadge count={item.unreadCount} />
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    // Not a friend yet: tap opens their profile, with Add / Pending / Respond button
    const renderPerson = (item: any) => {
        const status = item.connection.status;
        return (
            <View style={[styles.chatItem, { borderBottomColor: theme.colors.border }]}>
                <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: item.id })}>
                    <Avatar uri={item.avatar} name={item.username} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.chatInfo} onPress={() => navigation.navigate('UserProfile', { userId: item.id })}>
                    <Text style={[styles.username, { color: theme.colors.text }]}>{item.username}</Text>
                    <Text style={[styles.lastMessage, { color: theme.colors.subtext }]}>
                        {status === 'PENDING' ? 'Request sent' : status === 'PENDING_RECEIVED' ? 'Wants to be your friend' : 'Not connected'}
                    </Text>
                </TouchableOpacity>

                {status === 'PENDING_RECEIVED' ? (
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: theme.colors.primary }]}
                        onPress={() => navigation.navigate('FriendRequests')}
                    >
                        <Text style={styles.actionText}>Respond</Text>
                    </TouchableOpacity>
                ) : status === 'PENDING' ? (
                    <View style={[styles.actionBtn, { backgroundColor: theme.colors.border }]}>
                        <Text style={[styles.disabledText, { color: theme.colors.subtext }]}>Pending</Text>
                    </View>
                ) : (
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: theme.colors.accent }]}
                        onPress={() => handleAddFriend(item.id)}
                    >
                        <Text style={styles.actionText}>Add</Text>
                    </TouchableOpacity>
                )}
            </View>
        );
    };

    const renderGroup = (item: any) => {
        const preview = previewText(item.lastMessage, true);
        return (
            <TouchableOpacity
                style={[styles.chatItem, { borderBottomColor: theme.colors.border }]}
                onPress={() => navigation.navigate('ChatDetail', { group: item })}
            >
                <View style={[styles.avatar, styles.groupAvatar, { backgroundColor: theme.colors.background }]}>
                    <Users color={theme.colors.subtext} size={30} />
                </View>
                <View style={styles.chatInfo}>
                    <View style={styles.row}>
                        <Text style={[styles.username, { color: theme.colors.text }]} numberOfLines={1}>{item.name}</Text>
                        <Text style={[styles.time, { color: theme.colors.subtext }]}>{formatChatTime(item.lastMessage?.createdAt)}</Text>
                    </View>
                    <Text
                        style={[styles.lastMessage, { color: theme.colors.subtext }, item.lastMessage?.isDeleted && styles.lastMessageDeleted]}
                        numberOfLines={1}
                    >
                        {preview ?? `${item._count?.members || 0} members · No messages yet`}
                    </Text>
                </View>
            </TouchableOpacity>
        );
    };

    const renderInvite = (item: any) => (
        <View style={[styles.chatItem, { borderBottomColor: theme.colors.border, backgroundColor: theme.dark ? '#2C2C14' : '#fff9c4' }]}>
            <View style={[styles.avatar, styles.groupAvatar, { backgroundColor: theme.colors.background }]}>
                <UserPlus color={theme.colors.subtext} size={24} />
            </View>
            <View style={styles.chatInfo}>
                <Text style={[styles.username, { color: theme.colors.text }]}>Invited to: {item.group.name}</Text>
                <View style={styles.inviteActions}>
                    <TouchableOpacity
                        style={[styles.smallBtn, { backgroundColor: theme.colors.accent }]}
                        onPress={() => handleInviteAction(item.groupId, 'ACCEPTED')}
                    >
                        <Text style={styles.btnText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.smallBtn, { backgroundColor: theme.colors.error }]}
                        onPress={() => handleInviteAction(item.groupId, 'REJECTED')}
                    >
                        <Text style={styles.btnText}>Reject</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );

    if (loading) {
        return (
            <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
        );
    }

    const section = (title: string, items: any[], kind: string) =>
        items.length > 0 ? [{ type: 'header', title, id: `header-${kind}` }, ...items.map(i => ({ ...i, kind }))] : [];

    const listData = [
        ...section('Group Invitations', invites, 'invite'),
        ...section('Chats', friends, 'friend'),
        ...section('Groups', filteredGroups, 'group'),
        ...section(q ? 'People' : 'Find People', others, 'person'),
    ];

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            <View style={[styles.searchContainer, { backgroundColor: theme.colors.card, borderBottomColor: theme.colors.border }]}>
                <Search color={theme.colors.subtext} size={20} />
                <TextInput
                    style={[styles.searchInput, { color: theme.colors.text }]}
                    placeholder="Search people or groups..."
                    placeholderTextColor={theme.colors.subtext}
                    value={searchQuery}
                    onChangeText={handleSearch}
                />
                {isSearching && <ActivityIndicator size="small" color={theme.colors.primary} style={{ marginLeft: 10 }} />}
            </View>

            <TouchableOpacity
                style={[styles.createGroupBtn, { backgroundColor: theme.colors.primary }]}
                onPress={() => navigation.navigate('CreateGroup')}
            >
                <Users color="#fff" size={20} />
                <Text style={styles.createGroupText}>Create New Group</Text>
            </TouchableOpacity>

            <FlatList
                data={listData}
                keyExtractor={(item: any) => `${item.kind || 'h'}-${item.id}`}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => { setRefreshing(true); fetchData(); }}
                        tintColor={theme.colors.primary}
                    />
                }
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Text style={[styles.emptyText, { color: theme.colors.subtext }]}>
                            {q ? 'No one found.' : 'No chats yet. Add friends to start chatting!'}
                        </Text>
                    </View>
                }
                renderItem={({ item }: any) => {
                    if (item.type === 'header') {
                        return (
                            <View style={[styles.sectionHeader, { backgroundColor: theme.dark ? '#1E1E1E' : '#f8f8f8' }]}>
                                <Text style={[styles.sectionHeaderLines, { color: theme.colors.subtext }]}>{item.title}</Text>
                            </View>
                        );
                    }
                    if (item.kind === 'invite') return renderInvite(item);
                    if (item.kind === 'group') return renderGroup(item);
                    if (item.kind === 'friend') return renderFriend(item);
                    return renderPerson(item);
                }}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderBottomWidth: 1,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 16,
        paddingVertical: 5,
    },
    chatItem: { flexDirection: 'row', padding: 16, borderBottomWidth: 1, alignItems: 'center' },
    avatar: { width: 56, height: 56, borderRadius: 28 },
    chatInfo: { marginLeft: 14, flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    username: { fontSize: 17, fontWeight: 'bold', flexShrink: 1 },
    time: { fontSize: 12, marginLeft: 8 },
    lastMessage: { fontSize: 14, marginTop: 4, flex: 1 },
    lastMessageUnread: { fontWeight: '600' },
    lastMessageDeleted: { fontStyle: 'italic' },
    unreadBadge: {
        minWidth: 22,
        height: 22,
        borderRadius: 11,
        paddingHorizontal: 6,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 8,
        marginTop: 4,
    },
    unreadText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
    actionBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
    actionText: { color: '#fff', fontWeight: 'bold' },
    disabledText: { fontWeight: 'bold' },
    createGroupBtn: { flexDirection: 'row', padding: 12, margin: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    createGroupText: { color: '#fff', fontWeight: 'bold', marginLeft: 8 },
    sectionHeader: { padding: 8, paddingHorizontal: 16 },
    sectionHeaderLines: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase' },
    groupAvatar: { justifyContent: 'center', alignItems: 'center' },
    inviteActions: { flexDirection: 'row', marginTop: 8 },
    smallBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, marginRight: 8 },
    btnText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
    emptyContainer: { padding: 40, alignItems: 'center' },
    emptyText: { fontSize: 15, textAlign: 'center' },
});

export default ChatListScreen;
