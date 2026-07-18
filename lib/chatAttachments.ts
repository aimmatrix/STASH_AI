/**
 * lib/chatAttachments.ts
 *
 * Pick + upload image/file attachments for group-goal chat, and mint signed
 * URLs to render them. Files live in the PRIVATE `goal-chat-attachments`
 * Supabase bucket, namespaced by goal id (`<goalId>/<file>`), gated by the
 * is_goal_member() RLS policy added in 20260604000000_goal_chat_attachments.sql.
 *
 * Upload technique mirrors components/AvatarPicker.tsx (base64 → Uint8Array via
 * the Hermes atob shim), which is the proven RN-safe path for supabase-storage.
 */
import { Image } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import type { ChatAttachment } from '../hooks/useGoalChat';

const BUCKET = 'goal-chat-attachments';
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB per file

export interface PickedFile {
    uri: string;
    mime: string | null;
    name: string | null;
    width?: number;
    height?: number;
}

// expo-image-picker is a native module — load lazily so a dev client that
// hasn't been rebuilt since install falls back to DocumentPicker instead of
// crashing on import (same guard as AvatarPicker).
type ImagePickerModule = typeof import('expo-image-picker');
function loadImagePicker(): ImagePickerModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-image-picker') as ImagePickerModule;
    } catch {
        return null;
    }
}

function base64ToUint8Array(b64: string): Uint8Array {
    const binary = globalThis.atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

const MIME_EXT: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'image/gif': 'gif',
    'application/pdf': 'pdf',
};

function extFor(file: PickedFile): string {
    const fromName = file.name?.includes('.') ? file.name.split('.').pop()?.toLowerCase() : null;
    if (fromName && fromName.length <= 5) return fromName;
    if (file.mime && MIME_EXT[file.mime]) return MIME_EXT[file.mime];
    return file.mime?.startsWith('image/') ? 'jpg' : 'bin';
}

function randomKey(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Best-effort image dimensions for a local URI (picker often omits them). */
function measureImage(uri: string): Promise<{ width: number; height: number } | null> {
    return new Promise((resolve) => {
        Image.getSize(
            uri,
            (width, height) => resolve({ width, height }),
            () => resolve(null),
        );
    });
}

/** Launch the photo library (falls back to the Files picker). Returns null if cancelled. */
export async function pickChatImage(): Promise<PickedFile | null> {
    const ImagePicker = loadImagePicker();
    if (ImagePicker) {
        try {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) return null;
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                quality: 0.85,
                base64: false,
                selectionLimit: 1,
            });
            if (result.canceled || !result.assets?.[0]) return null;
            const a = result.assets[0];
            return { uri: a.uri, mime: a.mimeType ?? 'image/jpeg', name: a.fileName ?? null, width: a.width, height: a.height };
        } catch {
            // Native bridge missing → fall through to DocumentPicker.
        }
    }
    const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: true,
        multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const a = result.assets[0];
    return { uri: a.uri, mime: a.mimeType ?? 'image/jpeg', name: a.name ?? null };
}

/** Launch the document picker for any file type. Returns null if cancelled. */
export async function pickChatFile(): Promise<PickedFile | null> {
    const result = await DocumentPicker.getDocumentAsync({
        type: ['*/*'],
        copyToCacheDirectory: true,
        multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const a = result.assets[0];
    return { uri: a.uri, mime: a.mimeType ?? null, name: a.name ?? null };
}

/**
 * Upload one picked file to the goal's folder and return its descriptor for
 * persisting on the message row. Throws on read/size/upload failure so the
 * caller can surface a single "couldn't attach" alert.
 */
export async function uploadChatAttachment(goalId: string, file: PickedFile): Promise<ChatAttachment> {
    const b64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
    });
    if (!b64) throw new Error('Could not read the selected file.');

    const bytes = base64ToUint8Array(b64);
    if (bytes.length > MAX_ATTACHMENT_BYTES) {
        throw new Error('File is too large (max 10MB).');
    }

    const isImage = (file.mime ?? '').startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(file.name ?? '');
    const contentType = file.mime ?? (isImage ? 'image/jpeg' : 'application/octet-stream');
    const path = `${goalId}/${randomKey()}.${extFor(file)}`;

    const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, {
        contentType,
        upsert: false,
    });
    if (error) throw error;

    let { width, height } = file;
    if (isImage && (!width || !height)) {
        const measured = await measureImage(file.uri);
        if (measured) {
            width = measured.width;
            height = measured.height;
        }
    }

    return {
        path,
        type: isImage ? 'image' : 'file',
        name: file.name,
        mime: contentType,
        size: bytes.length,
        width: width ?? null,
        height: height ?? null,
    };
}

/** Best-effort delete of a chat object (called when a pending attachment is removed/abandoned). */
export async function deleteChatAttachment(path: string): Promise<void> {
    if (!path) return;
    try {
        await supabase.storage.from(BUCKET).remove([path]);
    } catch {
        // Best-effort — never block the UI on storage cleanup.
    }
}

// ----------------------------------------------------------------------------
// Signed URLs — the bucket is private, so images render via short-lived signed
// URLs. Cache per path and refresh well before the 1h expiry to avoid flicker
// on an inverted FlatList that re-renders cells frequently.
// ----------------------------------------------------------------------------
const SIGN_TTL_SECONDS = 3600;
const signedCache = new Map<string, { url: string; expiresAt: number }>();

export async function getSignedChatUrl(path: string, opts?: { forceRefresh?: boolean }): Promise<string | null> {
    if (!path) return null;
    const now = Date.now();
    if (opts?.forceRefresh) {
        // Bypass + replace the cache entry — used when the cached URL 404s
        // (e.g. it was minted, then went stale/rotated) so the retry doesn't
        // just hand back the same broken URL.
        signedCache.delete(path);
    } else {
        const hit = signedCache.get(path);
        if (hit && hit.expiresAt > now) return hit.url;
    }

    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGN_TTL_SECONDS);
    if (error || !data?.signedUrl) return null;
    // Refresh ~10 minutes before the URL actually expires.
    signedCache.set(path, { url: data.signedUrl, expiresAt: now + (SIGN_TTL_SECONDS - 600) * 1000 });
    return data.signedUrl;
}
