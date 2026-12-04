import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { showAlert } from './alert';
import { getErrorMessage } from './errors';

export type PhotoAsset = ImagePicker.ImagePickerAsset;

export interface PhotoOptions {
    /** Let the user crop the photo (only possible when picking a single photo) */
    allowsEditing?: boolean;
    aspect?: [number, number];
    /** How many photos can be picked from the gallery at once (default 1) */
    selectionLimit?: number;
}

/** Open the camera and return the photo taken (empty if cancelled or not allowed) */
export const takePhoto = async (options: PhotoOptions = {}): Promise<PhotoAsset[]> => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') {
        showAlert(
            'Camera access needed',
            permission.canAskAgain
                ? 'Allow camera access to take photos.'
                : 'Camera access is turned off. Turn it on in your phone Settings → Apps → TimePass → Permissions.'
        );
        return [];
    }

    const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: !!options.allowsEditing,
        aspect: options.aspect,
        quality: 1, // compressed once by compressImage()
    });
    return result.canceled ? [] : result.assets;
};

/** Open the photo gallery and return the chosen photos (empty if cancelled) */
export const chooseFromGallery = async (options: PhotoOptions = {}): Promise<PhotoAsset[]> => {
    const limit = Math.max(1, options.selectionLimit ?? 1);
    const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: limit === 1 && !!options.allowsEditing,
        allowsMultipleSelection: limit > 1,
        selectionLimit: limit,
        aspect: options.aspect,
        quality: 1, // compressed once by compressImage()
    });
    return result.canceled ? [] : result.assets;
};

/**
 * Ask "Camera or Gallery?" and return the photos. On web there is no camera
 * choice, so the file picker opens directly.
 */
export const pickPhotos = (options: PhotoOptions = {}): Promise<PhotoAsset[]> => {
    if (Platform.OS === 'web') return chooseFromGallery(options);

    return new Promise(resolve => {
        let done = false;
        const run = (picker: () => Promise<PhotoAsset[]>) => {
            if (done) return;
            done = true;
            picker().then(resolve, error => {
                showAlert("Couldn't open photos", getErrorMessage(error));
                resolve([]);
            });
        };

        Alert.alert('Add photo', undefined, [
            { text: 'Cancel', style: 'cancel', onPress: () => run(async () => []) },
            { text: 'Gallery', onPress: () => run(() => chooseFromGallery(options)) },
            { text: 'Camera', onPress: () => run(() => takePhoto(options)) },
        ], { cancelable: true, onDismiss: () => run(async () => []) });
    });
};
