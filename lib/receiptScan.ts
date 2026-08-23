// lib/receiptScan.ts
//
// IO layer for the receipt-scan → split-bill flow (Feature C).
// Mirrors the lazy-load + permission pattern from lib/scanTransactions.ts.
// Sends receipt image(s) to gemini-proxy's `scan_receipt_items` vision action
// and returns a typed ScannedReceipt with stable local ids on line items.

import * as FileSystem from 'expo-file-system/legacy';
import { roundMoney } from '../constants/Currencies';
import { invokeGeminiProxy } from './gemini_v2';
import type { LineItemKind, SplitLineItem } from './splitMath';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PickedReceiptImage {
    uri: string;
    base64: string;
    mimeType: string;
}

export interface ScannedReceipt {
    merchant: string;
    total: number;
    currency: string;
    date: string | null;
    /** Line items with stable local IDs. Includes 'item' rows plus synthetic
     *  'tax'/'service'/'discount' rows when the receipt shows those charges. */
    lineItems: SplitLineItem[];
    /** Raw tax/service/discount totals preserved separately so the review step
     *  can display editable rows for them. */
    tax: number;
    service: number;
    discount: number;
}

// ─── Lazy image-picker loader (mirrors scanTransactions.ts) ──────────────────

type ImagePickerModule = typeof import('expo-image-picker');
function loadImagePicker(): ImagePickerModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-image-picker') as ImagePickerModule;
    } catch {
        return null;
    }
}

async function readBase64(uri: string): Promise<string> {
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
}

// Gemini-proxy's ALLOWED_SCAN_MIMES / MAX_SCAN_IMAGE_B64_CHARS limits.
const MAX_IMAGE_B64_CHARS = 7_000_000;

// ─── Counter for stable local IDs ─────────────────────────────────────────────

let _localIdCounter = 0;
function makeLocalId(): string {
    return `local-${++_localIdCounter}-${Date.now()}`;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Capture a receipt image from the camera OR pick from the photo library.
 * Returns [] when the user cancels or permission is denied.
 * Mode: 'camera' uses launchCameraAsync; 'library' uses launchImageLibraryAsync.
 */
export async function captureReceiptImage(
    mode: 'camera' | 'library',
): Promise<PickedReceiptImage[]> {
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) return [];

    let result: Awaited<ReturnType<typeof ImagePicker.launchCameraAsync>>;

    if (mode === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return [];
        result = await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.6,
            base64: true,
        });
    } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return [];
        result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.6,
            base64: true,
            allowsMultipleSelection: false,
        });
    }

    if (result.canceled || !result.assets?.length) return [];

    const asset = result.assets[0];
    const base64 = asset.base64 ?? (await readBase64(asset.uri));
    if (!base64) throw new Error('Could not read the selected image.');
    if (base64.length > MAX_IMAGE_B64_CHARS) {
        throw new Error('The image is too large (max ~5MB). Try a lower-resolution photo.');
    }
    return [{ uri: asset.uri, base64, mimeType: asset.mimeType ?? 'image/jpeg' }];
}

/**
 * Read photos taken by the in-app camera (components/StashCamera.tsx) into the
 * base64 shape scanReceipt wants. The camera hands back file URIs only — it
 * never touches the bytes — so the read and the size ceiling live here, next
 * to the picker path that shares them.
 *
 * Throws on an unreadable or oversized frame so the caller surfaces one alert,
 * matching captureReceiptImage.
 */
export async function readCapturedReceiptImages(
    shots: { uri: string }[],
): Promise<PickedReceiptImage[]> {
    const images: PickedReceiptImage[] = [];
    for (const shot of shots) {
        const base64 = await readBase64(shot.uri);
        if (!base64) throw new Error('Could not read the captured photo.');
        if (base64.length > MAX_IMAGE_B64_CHARS) {
            throw new Error('The photo is too large (max ~5MB). Try a lower-resolution photo.');
        }
        // takePictureAsync writes JPEG, and the library picker is quality-capped
        // to the same on the way in.
        images.push({ uri: shot.uri, base64, mimeType: 'image/jpeg' });
    }
    return images;
}

/**
 * Send receipt image(s) to gemini-proxy's `scan_receipt_items` action and
 * parse the response into a typed ScannedReceipt.
 *
 * Tax/service/discount values > 0 are pushed as synthetic kind rows so the
 * claim step can assign them to participants.
 */
export async function scanReceipt(
    images: PickedReceiptImage[],
    currencyCode: string,
): Promise<ScannedReceipt> {
    const raw = await invokeGeminiProxy('scan_receipt_items', {
        images: images.map((img) => ({ data: img.base64, mimeType: img.mimeType })),
        currencyCode,
    });

    // invokeGeminiProxy returns the raw JSON string from the proxy.
    let parsed: {
        merchant?: string;
        total?: number;
        currency?: string;
        date?: string | null;
        line_items?: {
            name?: string;
            qty?: number;
            unit_price?: number;
            line_total?: number;
        }[];
        tax?: number;
        service?: number;
        discount?: number;
    };

    try {
        // invokeGeminiProxy may already have slice to first {..last }
        const str = typeof raw === 'string' ? raw : JSON.stringify(raw);
        parsed = JSON.parse(str);
    } catch {
        parsed = {};
    }

    const merchant = parsed.merchant ?? '';
    const total = typeof parsed.total === 'number' ? parsed.total : 0;
    const currency = parsed.currency ?? currencyCode;
    const date = parsed.date ?? null;
    const tax = typeof parsed.tax === 'number' ? parsed.tax : 0;
    const service = typeof parsed.service === 'number' ? parsed.service : 0;
    const discount = typeof parsed.discount === 'number' ? parsed.discount : 0;

    // Build 'item' rows from line_items.
    const lineItems: SplitLineItem[] = (parsed.line_items ?? []).map((li) => {
        const qty = typeof li.qty === 'number' && li.qty > 0 ? li.qty : 1;
        const unitPrice = typeof li.unit_price === 'number' ? li.unit_price : 0;
        const lineTotal =
            typeof li.line_total === 'number' ? li.line_total : roundMoney(qty * unitPrice, currency);
        return {
            id: makeLocalId(),
            name: li.name ?? 'Item',
            quantity: qty,
            unitPrice,
            lineTotal,
            kind: 'item' as LineItemKind,
        };
    });

    // Push synthetic rows for tax / service / discount when present.
    if (tax > 0) {
        lineItems.push({
            id: makeLocalId(),
            name: 'Tax / VAT',
            quantity: 1,
            unitPrice: tax,
            lineTotal: tax,
            kind: 'tax',
        });
    }
    if (service > 0) {
        lineItems.push({
            id: makeLocalId(),
            name: 'Service charge',
            quantity: 1,
            unitPrice: service,
            lineTotal: service,
            kind: 'service',
        });
    }
    if (discount > 0) {
        lineItems.push({
            id: makeLocalId(),
            name: 'Discount',
            quantity: 1,
            unitPrice: discount,
            lineTotal: discount,
            kind: 'discount',
        });
    }

    return { merchant, total, currency, date, lineItems, tax, service, discount };
}
