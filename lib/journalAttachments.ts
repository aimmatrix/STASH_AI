/**
 * lib/journalAttachments.ts
 *
 * Pick + upload document/photo attachments for the shared per-goal journal, and
 * mint signed URLs to render them. Files live in the PRIVATE
 * `goal-journal-attachments` Supabase bucket, namespaced by goal id
 * (`<goalId>/<file>`), gated by the is_goal_member() RLS policy added in
 * 20260604120000_goal_journal_attachments.sql.
 *
 * The photo/file pickers are shared with chat (lib/chatAttachments) — they are
 * generic and already carry the lazy expo-image-picker guard + DocumentPicker
 * fallback. Upload technique mirrors AvatarPicker/chatAttachments (base64 →
 * Uint8Array via the Hermes atob shim), the proven RN-safe path for
 * supabase-storage.
 */
import { Image } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { pickChatImage, pickChatFile, type PickedFile } from './chatAttachments';

export type { PickedFile };

const BUCKET = 'goal-journal-attachments';
export const MAX_JOURNAL_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB per file (docs/PDFs run larger than chat photos)

/** Persisted descriptor for a journal `file` block's attachment. */
export interface JournalAttachment {
    /** Storage object path `<goalId>/<key>.<ext>` — used to mint signed URLs. */
    path: string;
    type: 'image' | 'file';
    name?: string | null;
    mime?: string | null;
    size?: number | null; // bytes
    width?: number | null; // image only (aspect ratio)
    height?: number | null; // image only
}

/** Launch the photo library (falls back to the Files picker). Returns null if cancelled. */
export const pickJournalImage = pickChatImage;

/** Launch the document picker for any file type. Returns null if cancelled. */
export const pickJournalFile = pickChatFile;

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

/**
 * Upload one picked file to the goal's journal folder and return its descriptor
 * for persisting on a `file` block. Throws on read/size/upload failure so the
 * caller can surface a single "couldn't attach" alert.
 */
export async function uploadJournalAttachment(goalId: string, file: PickedFile): Promise<JournalAttachment> {
    const b64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: FileSystem.EncodingType.Base64,
    });
    if (!b64) throw new Error('Could not read the selected file.');

    const bytes = base64ToUint8Array(b64);
    if (bytes.length > MAX_JOURNAL_ATTACHMENT_BYTES) {
        throw new Error('File is too large (max 15MB).');
    }

    const isImage =
        (file.mime ?? '').startsWith('image/') ||
        /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(file.name ?? '');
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

/** Best-effort delete of a journal object (called when a file block is removed). */
export async function deleteJournalAttachment(path: string): Promise<void> {
    if (!path) return;
    try {
        await supabase.storage.from(BUCKET).remove([path]);
    } catch {
        // Best-effort — never block the UI on storage cleanup.
    }
}

// ----------------------------------------------------------------------------
// Signed URLs — the bucket is private, so files render/open via short-lived
// signed URLs. Cache per path and refresh well before the 1h expiry.
// ----------------------------------------------------------------------------
const SIGN_TTL_SECONDS = 3600;
const signedCache = new Map<string, { url: string; expiresAt: number }>();

export async function getSignedJournalUrl(path: string): Promise<string | null> {
    if (!path) return null;
    const now = Date.now();
    const hit = signedCache.get(path);
    if (hit && hit.expiresAt > now) return hit.url;

    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGN_TTL_SECONDS);
    if (error || !data?.signedUrl) return null;
    // Refresh ~10 minutes before the URL actually expires.
    signedCache.set(path, { url: data.signedUrl, expiresAt: now + (SIGN_TTL_SECONDS - 600) * 1000 });
    return data.signedUrl;
}
