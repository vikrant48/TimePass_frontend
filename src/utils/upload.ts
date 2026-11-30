import axios from 'axios';
import { Platform } from 'react-native';
import { API_URL } from '../config';

/**
 * Uploads a local file (image or audio) to S3 through the backend and returns its public URL.
 * Does NOT create a post.
 */
export const uploadFile = async (uri: string, token: string | null, fallbackName: string, fallbackType: string): Promise<string> => {
    const formData = new FormData();

    if (Platform.OS === 'web') {
        const blob = await fetch(uri).then(r => r.blob());
        formData.append('file', blob, fallbackName);
    } else {
        const filename = uri.split('/').pop() || fallbackName;
        const match = /\.(\w+)$/.exec(filename);
        const type = match && fallbackType.startsWith('image') ? `image/${match[1]}` : fallbackType;
        formData.append('file', { uri, name: filename, type } as any);
    }

    const response = await axios.post(`${API_URL}/api/upload`, formData, {
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
        },
    });

    return response.data.url;
};

/** True if the URI points to a file on this device (not yet uploaded). */
export const isLocalUri = (uri: string) =>
    !!uri && (uri.startsWith('file:') || uri.startsWith('blob:') || uri.startsWith('data:') || uri.startsWith('content:') || uri.startsWith('ph:'));
