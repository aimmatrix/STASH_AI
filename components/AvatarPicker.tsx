// components/AvatarPicker.tsx
//
// Circular avatar widget shown on the Profile screen. Tap to add / change /
// remove the user's profile picture. Upload flow:
//   1. Pick image via expo-document-picker (we don't use expo-image-picker — it
//      isn't installed; expo-document-picker covers our needs here).
//   2. Reject if >2 MB (matches the avatars bucket cap so the upload doesn't
//      bounce server-side after we've already burned a Gemini call).
//   3. Run through `validate-avatar` edge function (Gemini Vision safety
//      check). Refuse silently if Gemini flags it — we don't reveal the
//      reason, just "can't be used".
//   4. Upload to `avatars/<uid>/avatar-<ts>.<ext>` (timestamp avoids CDN cache
//      collisions when replacing a previous photo).
//   5. Persist the public URL via the `set_avatar_url` RPC.
//   6. Call refreshProfile() so AuthContext.avatarUrl propagates everywhere.
//
// Falls back to coloured initials (shared lib/avatarColor palette) when the
// user has no avatar set.

import { useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

// expo-image-picker is a native module — `require` lazily inside the picker so
// dev clients that haven't been rebuilt since install don't crash on import.
// When the native bridge is missing we transparently fall back to DocumentPicker
// (which uses the iOS Files app — still functional, just less elegant).
type ImagePickerModule = typeof import('expo-image-picker');
function loadImagePicker(): ImagePickerModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-image-picker') as ImagePickerModule;
    } catch {
        return null;
    }
}
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { avatarColor, avatarInitial } from '../lib/avatarColor';

const ACCEPTED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
];

const MAX_BYTES = 2 * 1024 * 1024; // matches the avatars bucket cap

type Props = {
    size?: number;
    currentUrl?: string | null;
    displayName: string;
    onUpdated?: (newUrl: string | null) => void;
};

// Map MIME → file extension for the storage key.
function extensionForMime(mime: string): string {
    switch (mime) {
        case 'image/jpeg':
            return 'jpg';
        case 'image/png':
            return 'png';
        case 'image/webp':
            return 'webp';
        case 'image/heic':
            return 'heic';
        case 'image/heif':
            return 'heif';
        default:
            return 'jpg';
    }
}

// Approximate decoded byte count from a base64 string — pure arithmetic, no
// allocation. base64 expands every 3 bytes to 4 chars (rounding up + padding).
function approxBytesFromBase64(b64: string): number {
    return Math.ceil((b64.length * 3) / 4);
}

// Decode base64 → Uint8Array using the global atob shim (available in Hermes
// via the supabase-js polyfill and on web natively). Kept tiny to avoid a
// `base64-arraybuffer` dependency.
function base64ToUint8Array(b64: string): Uint8Array {
    const binary = globalThis.atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

export default function AvatarPicker({
    size = 96,
    currentUrl,
    displayName,
    onUpdated,
}: Props) {
    const { user, refreshProfile } = useAuth();
    const [busy, setBusy] = useState(false);

    const hasAvatar = !!currentUrl;
    const initial = avatarInitial(displayName);
    const bgColor = avatarColor(displayName || (user?.email ?? '') || 'user');

    const persistAvatarUrl = async (newUrl: string | null): Promise<boolean> => {
        const { data, error } = await supabase.rpc('set_avatar_url', { p_url: newUrl });
        if (error) {
            Alert.alert('Could not save', error.message || 'Try again in a moment.');
            return false;
        }
        if (data && (data as { ok?: boolean }).ok === false) {
            const msg = (data as { message?: string }).message ?? 'Could not save your photo.';
            Alert.alert('Could not save', msg);
            return false;
        }
        return true;
    };

    const handleAddOrChange = async () => {
        if (!user?.id || busy) return;
        setBusy(true);
        try {
            // Prefer the native photo library (expo-image-picker). When the
            // native module isn't linked (dev client not yet rebuilt), fall
            // through to the Files-app picker so the user is not blocked.
            const ImagePicker = loadImagePicker();
            let fileUri: string | null = null;
            let fileMime: string | null = null;

            if (ImagePicker) {
                try {
                    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (!perm.granted) {
                        Alert.alert(
                            'Photo access needed',
                            'Allow photo library access in Settings to choose a profile picture.',
                        );
                        setBusy(false);
                        return;
                    }
                    const result = await ImagePicker.launchImageLibraryAsync({
                        mediaTypes: ImagePicker.MediaTypeOptions.Images,
                        allowsEditing: true,
                        aspect: [1, 1],
                        quality: 0.8,
                        base64: false,
                        selectionLimit: 1,
                    });
                    if (result.canceled) {
                        setBusy(false);
                        return;
                    }
                    fileUri = result.assets[0].uri;
                    fileMime = result.assets[0].mimeType ?? null;
                } catch (err) {
                    // Native module exists at JS layer but the bridge is missing
                    // (common when the dev client hasn't been rebuilt). Fall through.
                    console.warn('[AvatarPicker] ImagePicker failed, falling back to DocumentPicker:', err);
                }
            }

            if (!fileUri) {
                const result = await DocumentPicker.getDocumentAsync({
                    type: ACCEPTED_MIME_TYPES,
                    copyToCacheDirectory: true,
                    multiple: false,
                });
                if (result.canceled) {
                    setBusy(false);
                    return;
                }
                fileUri = result.assets[0].uri;
                fileMime = result.assets[0].mimeType ?? null;
            }

            const file = { uri: fileUri, mimeType: fileMime };
            const mimeType = (file.mimeType && ACCEPTED_MIME_TYPES.includes(file.mimeType))
                ? file.mimeType
                : 'image/jpeg';

            // 1. Read the file as base64 (works for local cache URIs).
            const b64 = await FileSystem.readAsStringAsync(file.uri, {
                encoding: FileSystem.EncodingType.Base64,
            });
            if (!b64) {
                Alert.alert('Could not read photo', 'Please try a different image.');
                setBusy(false);
                return;
            }

            // 2. Size check (matches the bucket cap so we fail fast).
            if (approxBytesFromBase64(b64) > MAX_BYTES) {
                Alert.alert('Image too large', 'Pick something under 2MB.');
                setBusy(false);
                return;
            }

            // 3. Run through Gemini Vision safety check.
            const { data: validation, error: validateErr } = await supabase.functions.invoke(
                'validate-avatar',
                { body: { image_base64: b64, mime_type: mimeType } },
            );
            if (validateErr) {
                Alert.alert('Could not check photo', 'Please try again in a moment.');
                setBusy(false);
                return;
            }
            if (!validation || (validation as { ok?: boolean }).ok !== true) {
                const reason = (validation as { reason?: string } | null)?.reason;
                if (reason === 'too_big') {
                    Alert.alert('Image too large', 'Pick something under 2MB.');
                } else {
                    // Don't reveal Gemini reasoning to the user — just refuse.
                    Alert.alert(
                        "Can't use this photo",
                        "This image can't be used as a profile picture.",
                    );
                }
                setBusy(false);
                return;
            }

            // 4. Upload to storage. Path: <uid>/avatar-<ts>.<ext> so each new
            //    upload gets a fresh URL (CDN caches the public URL by path).
            const ext = extensionForMime(mimeType);
            const filePath = `${user.id}/avatar-${Date.now()}.${ext}`;
            const bytes = base64ToUint8Array(b64);
            const { error: uploadErr } = await supabase.storage
                .from('avatars')
                .upload(filePath, bytes, {
                    contentType: mimeType,
                    upsert: true,
                });
            if (uploadErr) {
                Alert.alert('Upload failed', uploadErr.message || 'Try again in a moment.');
                setBusy(false);
                return;
            }

            const { data: publicData } = supabase.storage.from('avatars').getPublicUrl(filePath);
            const publicUrl = publicData?.publicUrl ?? null;
            if (!publicUrl) {
                Alert.alert('Upload failed', 'Could not resolve the photo URL.');
                setBusy(false);
                return;
            }

            // 5. Persist via set_avatar_url RPC.
            const ok = await persistAvatarUrl(publicUrl);
            if (!ok) {
                setBusy(false);
                return;
            }

            // 6. Best-effort: delete the OLD avatar object so we don't accrue
            //    orphaned blobs every time the user changes their photo. Only
            //    attempt this if the previous URL was inside our own folder.
            if (currentUrl) {
                try {
                    const marker = `/avatars/${user.id}/`;
                    const idx = currentUrl.indexOf(marker);
                    if (idx >= 0) {
                        const oldPath = currentUrl.slice(idx + '/avatars/'.length);
                        if (oldPath && oldPath !== filePath) {
                            await supabase.storage.from('avatars').remove([oldPath]).catch(() => {});
                        }
                    }
                } catch {
                    // Best-effort cleanup — never block on this.
                }
            }

            // 7. Refresh AuthContext so the new URL propagates app-wide.
            await refreshProfile();
            onUpdated?.(publicUrl);
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Something went wrong.';
            Alert.alert('Could not update photo', msg);
        } finally {
            setBusy(false);
        }
    };

    const handleRemove = async () => {
        if (!user?.id || busy) return;
        setBusy(true);
        try {
            const ok = await persistAvatarUrl(null);
            if (!ok) {
                setBusy(false);
                return;
            }
            // Best-effort: scrub the storage object too.
            if (currentUrl) {
                try {
                    const marker = `/avatars/${user.id}/`;
                    const idx = currentUrl.indexOf(marker);
                    if (idx >= 0) {
                        const oldPath = currentUrl.slice(idx + '/avatars/'.length);
                        if (oldPath) {
                            await supabase.storage.from('avatars').remove([oldPath]).catch(() => {});
                        }
                    }
                } catch {
                    // ignore
                }
            }
            await refreshProfile();
            onUpdated?.(null);
        } finally {
            setBusy(false);
        }
    };

    const handlePress = () => {
        if (busy) return;
        if (hasAvatar) {
            Alert.alert(
                'Profile photo',
                undefined,
                [
                    { text: 'Change photo', onPress: handleAddOrChange },
                    { text: 'Remove photo', style: 'destructive', onPress: handleRemove },
                    { text: 'Cancel', style: 'cancel' },
                ],
                { cancelable: true },
            );
        } else {
            Alert.alert(
                'Profile photo',
                undefined,
                [
                    { text: 'Add photo', onPress: handleAddOrChange },
                    { text: 'Cancel', style: 'cancel' },
                ],
                { cancelable: true },
            );
        }
    };

    const dim = { width: size, height: size, borderRadius: size / 2 };

    return (
        <Pressable
            onPress={handlePress}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={hasAvatar ? 'Change profile photo' : 'Add profile photo'}
            testID="avatar-picker"
            style={({ pressed }) => [styles.wrapper, pressed && !busy && styles.pressed]}
        >
            {hasAvatar ? (
                <Image source={{ uri: currentUrl as string }} style={[dim, styles.image]} />
            ) : (
                <View style={[dim, styles.initialsCircle, { backgroundColor: bgColor }]}>
                    <Text style={[styles.initialsText, { fontSize: size * 0.42 }]}>
                        {initial}
                    </Text>
                </View>
            )}
            {busy ? (
                <View style={[dim, styles.busyOverlay]}>
                    <ActivityIndicator color="#FFFFFF" />
                </View>
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        alignSelf: 'center',
    },
    pressed: {
        opacity: 0.85,
    },
    image: {
        backgroundColor: '#1F2937',
    },
    initialsCircle: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    initialsText: {
        color: '#0A0A0A',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    busyOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
});
