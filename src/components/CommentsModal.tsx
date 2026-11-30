import React, { useEffect, useState } from 'react';
import {
    View, Text, Modal, FlatList, TextInput, TouchableOpacity, Image,
    StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { X } from 'lucide-react-native';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../store/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { showAlert } from '../utils/alert';
import { getErrorMessage } from '../utils/errors';
import { timeAgo } from '../utils/time';

interface CommentsModalProps {
    visible: boolean;
    postId: string | null;
    onClose: () => void;
    onCommentAdded?: (comment: any) => void;
    onPressUser?: (userId: string) => void;
}

const CommentsModal: React.FC<CommentsModalProps> = ({ visible, postId, onClose, onCommentAdded, onPressUser }) => {
    const [comments, setComments] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [text, setText] = useState('');
    const [posting, setPosting] = useState(false);
    const { token, user } = useAuth();
    const { theme } = useTheme();

    useEffect(() => {
        if (!visible || !postId) return;
        setLoading(true);
        setComments([]);
        axios.get(`${API_URL}/api/posts/${postId}/comments`, { headers: { Authorization: `Bearer ${token}` } })
            .then(res => setComments(res.data))
            .catch(error => showAlert("Couldn't load comments", getErrorMessage(error)))
            .finally(() => setLoading(false));
    }, [visible, postId]);

    const handlePost = async () => {
        const content = text.trim();
        if (!content || !postId || posting) return;
        setPosting(true);
        try {
            const res = await axios.post(`${API_URL}/api/posts/${postId}/comment`, { content }, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setComments(prev => [...prev, res.data]);
            setText('');
            onCommentAdded?.(res.data);
        } catch (error) {
            showAlert("Couldn't post comment", getErrorMessage(error));
        } finally {
            setPosting(false);
        }
    };

    const openProfile = (userId?: string) => {
        if (!userId || !onPressUser) return;
        onClose();
        onPressUser(userId);
    };

    const avatarUri = (u: any) =>
        u?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(u?.username || 'User')}&background=random`;

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView
                style={[styles.container, { backgroundColor: theme.colors.card }]}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
                    <View style={{ width: 24 }} />
                    <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Comments</Text>
                    <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <X color={theme.colors.text} size={24} />
                    </TouchableOpacity>
                </View>

                {loading ? (
                    <View style={styles.center}>
                        <ActivityIndicator size="large" color={theme.colors.primary} />
                    </View>
                ) : (
                    <FlatList
                        data={comments}
                        keyExtractor={item => item.id}
                        contentContainerStyle={comments.length === 0 ? styles.emptyContainer : styles.list}
                        ListEmptyComponent={
                            <Text style={[styles.emptyText, { color: theme.colors.subtext }]}>
                                No comments yet.{'\n'}Be the first to comment!
                            </Text>
                        }
                        renderItem={({ item }) => (
                            <View style={styles.commentRow}>
                                <TouchableOpacity onPress={() => openProfile(item.user?.id)}>
                                    <Image source={{ uri: avatarUri(item.user) }} style={styles.avatar} />
                                </TouchableOpacity>
                                <View style={styles.commentBody}>
                                    <Text style={{ color: theme.colors.text }}>
                                        <Text style={styles.username} onPress={() => openProfile(item.user?.id)}>
                                            {item.user?.username}{' '}
                                        </Text>
                                        {item.content}
                                    </Text>
                                    <Text style={[styles.time, { color: theme.colors.subtext }]}>{timeAgo(item.createdAt)}</Text>
                                </View>
                            </View>
                        )}
                    />
                )}

                <View style={[styles.inputRow, { borderTopColor: theme.colors.border }]}>
                    <Image source={{ uri: avatarUri(user) }} style={styles.avatarSmall} />
                    <TextInput
                        style={[styles.input, { color: theme.colors.text, backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}
                        placeholder="Add a comment..."
                        placeholderTextColor={theme.colors.subtext}
                        value={text}
                        onChangeText={setText}
                        multiline
                        maxLength={1000}
                    />
                    <TouchableOpacity onPress={handlePost} disabled={!text.trim() || posting}>
                        {posting ? (
                            <ActivityIndicator size="small" color={theme.colors.primary} />
                        ) : (
                            <Text style={[styles.postText, { color: theme.colors.primary, opacity: text.trim() ? 1 : 0.4 }]}>Post</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, paddingTop: Platform.OS === 'ios' ? 50 : 0 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
    },
    headerTitle: { fontSize: 17, fontWeight: 'bold' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    list: { paddingVertical: 8 },
    emptyContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
    emptyText: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
    commentRow: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 10 },
    avatar: { width: 36, height: 36, borderRadius: 18, marginRight: 12 },
    commentBody: { flex: 1 },
    username: { fontWeight: 'bold' },
    time: { fontSize: 12, marginTop: 4 },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderTopWidth: 1,
    },
    avatarSmall: { width: 32, height: 32, borderRadius: 16, marginRight: 10 },
    input: {
        flex: 1,
        maxHeight: 100,
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 8,
        marginRight: 10,
        fontSize: 14,
    },
    postText: { fontWeight: 'bold', fontSize: 15 },
});

export default CommentsModal;
