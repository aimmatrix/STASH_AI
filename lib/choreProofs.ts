/**
 * lib/choreProofs.ts
 *
 * Pick + upload chore-completion proof photos, and mint signed URLs to
 * render them. Files live in the PRIVATE `family-chore-proofs` Supabase
 * bucket, namespaced by chore id (`<choreId>/<file>`).
 *
 * Cloned from lib/chatAttachments.ts (goal-chat attachments) — same picker
 * idiom (lazy expo-image-picker with a DocumentPicker fallback) and same
 * base64 → Uint8Array Hermes-shim upload path proven in AvatarPicker.
 */
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';

const BUCKET = 'family-chore-proofs';
export const MAX_PROOF_BYTES = 10 * 1024 * 1024; // 10 MB per file

export interface PickedProof {
    uri: string;
    mime: string | null;
    name: string | null;
    width?: number;
    height?: number;
}

// expo-image-picker is a native module — load lazily so a dev client that
// hasn't been rebuilt since install falls back to DocumentPicker instead of
// crashing on import (same guard as AvatarPicker / chatAttachments).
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
};

function extFor(file: PickedProof): string {
    const fromName = file.name?.includes('.') ? file.name.split('.').pop()?.toLowerCase() : null;
    if (fromName && fromName.length <= 5) return fromName;
    if (file.mime && MIME_EXT[file.mime]) return MIME_EXT[file.mime];
    return 'jpg';
}

function randomKey(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Launch the photo library (falls back to the Files picker). Returns null if cancelled. */
export async function pickProofImage(): Promise<PickedProof | null> {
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

/**
 * Upload one picked proof image to the chore's folder and return its
 * storage path for persisting via `submit_family_chore_proof`. Throws on
 * read/size/upload failure so the caller can surface a single alert.
 */
export async function uploadChoreProof(choreId: string, file: PickedProof): Promise<{ path: string }> {
    const b64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
    });
    if (!b64) throw new Error('Could not read the selected photo.');

    const bytes = base64ToUint8Array(b64);
    if (bytes.length > MAX_PROOF_BYTES) {
        throw new Error('Photo is too large (max 10MB).');
    }

    const contentType = file.mime ?? 'image/jpeg';
    const path = `${choreId}/${randomKey()}.${extFor(file)}`;

    const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, {
        contentType,
        upsert: false,
    });
    if (error) throw error;

    return { path };
}

/**
 * Best-effort delete of a proof object. Called when the upload succeeded but
 * `submit_family_chore_proof` did not: without this every retry leaves another
 * orphaned copy in the bucket that nothing will ever reference or clean up.
 * Mirrors deleteChatAttachment in lib/chatAttachments.ts.
 */
export async function deleteChoreProof(path: string): Promise<void> {
    if (!path) return;
    try {
        await supabase.storage.from(BUCKET).remove([path]);
    } catch {
        // Best-effort — never block the error the caller is about to surface.
    }
}

// ----------------------------------------------------------------------------
// Signed URLs — the bucket is private, so proof photos render via
// short-lived signed URLs. Cache per path and refresh well before the 1h
// expiry (same idiom as lib/chatAttachments.ts's getSignedChatUrl).
// ----------------------------------------------------------------------------
const SIGN_TTL_SECONDS = 3600;
const signedCache = new Map<string, { url: string; expiresAt: number }>();

export async function getSignedProofUrl(path: string, opts?: { forceRefresh?: boolean }): Promise<string | null> {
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
