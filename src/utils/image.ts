import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Shrinks a picked photo before upload: max `maxWidth` px wide, JPEG at `quality`.
 * A typical 4–8 MB phone photo becomes ~200–400 KB, so uploads are much faster.
 * If anything goes wrong, the original image is returned so the upload still works.
 */
export const compressImage = async (
    uri: string,
    originalWidth?: number,
    maxWidth = 1080,
    quality = 0.7
): Promise<string> => {
    try {
        const context = ImageManipulator.manipulate(uri);
        // Only resize when the image is bigger than the target (never upscale)
        if (!originalWidth || originalWidth > maxWidth) {
            context.resize({ width: maxWidth });
        }
        const image = await context.renderAsync();
        const result = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
        return result.uri;
    } catch (error) {
        console.warn('Image compression failed, uploading original:', error);
        return uri;
    }
};
