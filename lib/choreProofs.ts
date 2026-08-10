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
import { base64ToUint8Array } from './base64';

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

// ----------------------------------------------------------------------------
// Safety check — chore proofs are visible to every member of the family group,
// so they go through the same Gemini moderation the profile picture uses
// (`validate-avatar`, context 'chore_proof').
//
// Policy: block ONLY on an explicit unsafe verdict. Network failure, rate
// limiting, 5xx, or a degraded (classifier-unavailable) response all let the
// upload through — a broken classifier must never brick a teenager's chore
// submission. The edge function already fails open on its side; this is the
// second half of the same contract.
// ----------------------------------------------------------------------------

/** Mime types the validate-avatar edge function accepts. Others skip the check. */
const MODERATED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
/** validate-avatar rejects payloads over 2 MB (413), well under our 10 MB cap. */
const MODERATION_MAX_BYTES = 2 * 1024 * 1024;

export const UNSAFE_PROOF_MESSAGE = "This photo can't be used as chore proof. Please choose a different one.";

async function assertProofIsSafe(b64: string, mime: string, byteLength: number): Promise<void> {
    if (!MODERATED_MIME.has(mime)) {
        console.warn(`[choreProofs] ${mime} is not moderatable — skipping safety check`);
        return;
    }
    // expo-image-manipulator is not a dependency, so there is no clean way to
    // downscale for the 2 MB moderation cap. Rather than block a legitimate
    // upload we skip the check and log it. If a compressor is added later, resize
    // here instead of returning.
    if (byteLength > MODERATION_MAX_BYTES) {
        console.warn(`[choreProofs] photo is ${byteLength}B (> ${MODERATION_MAX_BYTES}B) — skipping safety check`);
        return;
    }

    let data: unknown;
    try {
        const res = await supabase.functions.invoke('validate-avatar', {
            body: { image_base64: b64, mime_type: mime, context: 'chore_proof' },
        });
        // Non-2xx (429 / 400 / 413 / 5xx) surfaces here with data === null. The
        // unsafe verdict is a 200, so it never lands in this branch.
        if (res.error) {
            console.warn('[choreProofs] safety check unavailable — allowing upload:', res.error.message);
            return;
        }
        data = res.data;
    } catch (e) {
        console.warn('[choreProofs] safety check threw — allowing upload:', e instanceof Error ? e.message : String(e));
        return;
    }

    const result = data as { ok?: boolean; reason?: string } | null;
    if (result?.ok === false && result.reason === 'unsafe') {
        throw new Error(UNSAFE_PROOF_MESSAGE);
    }
    if (result?.ok !== true) {
        console.warn('[choreProofs] unexpected safety response — allowing upload:', JSON.stringify(result)?.slice(0, 200));
    }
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
 * read/size/moderation/upload failure so the caller can surface a single alert.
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

    // Moderate BEFORE the object exists in the bucket — throws on an explicit
    // unsafe verdict, which the caller surfaces as a single alert.
    await assertProofIsSafe(b64, contentType, bytes.length);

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
