/**
 * The image picker and the in-app camera write their files into the app's
 * cache directory. The scan screens promise a photo is read and never kept,
 * so every copy that is dropped, cancelled or finished with is deleted here.
 *
 * Its own module (only expo-file-system) so components/StashCamera can use it
 * without pulling in the scan pipeline. lib/scanTransactions re-exports it.
 */
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Best-effort delete of the copies the image picker made in the app's cache
 * directory. Anything outside it (a camera-roll original, a document) is never
 * touched. Never throws: the OS clears the cache directory eventually.
 */
export async function deletePickerCacheCopies(uris: readonly (string | null | undefined)[]): Promise<void> {
    const cacheDir = FileSystem.cacheDirectory;
    if (!cacheDir) return;
    await Promise.all(uris.map(async (uri) => {
        if (typeof uri !== 'string' || !uri.startsWith(cacheDir)) return;
        try {
            await FileSystem.deleteAsync(uri, { idempotent: true });
        } catch {
            /* best-effort */
        }
    }));
}
