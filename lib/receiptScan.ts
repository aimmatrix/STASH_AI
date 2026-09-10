// lib/receiptScan.ts
//
// IO layer for the receipt-scan → split-bill flow (Feature C).
// Mirrors the lazy-load + permission pattern from lib/scanTransactions.ts.
// Sends receipt image(s) to gemini-proxy's `scan_receipt_items` vision action
// and returns a typed ScannedReceipt with stable local ids on line items.

import * as FileSystem from 'expo-file-system/legacy';
import { currencyFractionDigits, currencyMinorUnitFactor, roundMoney, SUPPORTED_CURRENCIES } from '../constants/Currencies';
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
    /** A VAT figure the scan judged to be informational (prices already
     *  inclusive) and therefore did NOT add as a row. Surfaced on the review
     *  step so a mis-read subtotal-as-total can be corrected by the user. */
    droppedTax: number;
    /** The mirror of droppedTax: the receipt printed NO tax line but the rows
     *  fall short of the printed total by a tax-shaped amount. Surfaced with an
     *  "add as tax" affordance so the organiser doesn't silently absorb it. */
    missingTax: number;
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
    try {
        return await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    } catch {
        // Files can disappear between camera/picker hand-off and encoding.
        // Native filesystem errors are not source-keyed and would render in
        // English, so collapse them to the translated receipt error contract.
        throw new Error(IMAGE_UNREADABLE_MSG);
    }
}

// Gemini-proxy's ALLOWED_SCAN_MIMES / MAX_SCAN_IMAGE_B64_CHARS limits.
// Two accepted pages must always fit the aggregate budget; otherwise "up to 2"
// is still a conditional promise. The proxy permits 7M per image, but the
// client intentionally uses the tighter 6M limit so 2 × 6M <= 12M.
export const MAX_IMAGE_B64_CHARS = 6_000_000;

/** Combined base64 budget for one run. This is the real constraint on the page
 *  count: ~12M chars is already ~24MB of JS string, and supabase-js's
 *  JSON.stringify duplicates it on the way out, so raising it risks an OOM on a
 *  mid-range Android rather than a clean error. */
export const MAX_RUN_B64_CHARS = 12_000_000;

/** Pages one receipt run may send — long till rolls need more than one photo.
 *  Shared by the in-app camera (maxShots) and the library picker
 *  (selectionLimit); gemini-proxy's MAX_SCAN_IMAGES is 6, so stay under it.
 *
 *  2, not 5: neither the camera (takePictureAsync({ quality: 0.7 }) at full
 *  sensor resolution) nor expo-image-picker can downscale, and a 12MP JPEG at
 *  q≈0.7 is ~2.5-4MB → ~3.3-5.3M base64 chars. Five of those blow through
 *  MAX_RUN_B64_CHARS at photo 3 or 4, i.e. AFTER the user has taken all five —
 *  a promise we cannot keep. Two worst-case typical pages are ~10.6M chars and
 *  fit; three can reach ~15.9M and cannot be promised. Raising this needs real
 *  downscaling first (expo-image-manipulator is not a dependency here).
 *
 *  The capture-step copy in app/split-bill/scan.tsx and TOO_MANY_PAGES_MSG
 *  spell out "2" (source-keyed i18n can't interpolate) — the test pins them. */
export const MAX_RECEIPT_PAGES = 2;

// Thrown copy. These are source-keyed i18n keys: the review screen runs them
// through translateUiString, so they must be literals, never template strings.
export const RECEIPT_UNREADABLE_MSG = "We couldn't read that receipt. Try a clearer, straight-on photo.";
export const TOO_MANY_PAGES_MSG = 'Pick up to 2 photos of one receipt.';
export const RUN_TOO_LARGE_MSG = 'Those photos are too large together. Try fewer or smaller photos.';
export const IMAGE_TOO_LARGE_MSG = 'That photo is too large. Try a lower-resolution photo.';
export const IMAGE_UNREADABLE_MSG = 'Could not read that photo. Try again.';

/** Shared shape for both tax heuristics below. `rows` and `currency` default to
 *  the old flat-2p behaviour so a caller that only has the arithmetic still
 *  gets a sane (tight) window. */
export interface TaxBalanceInput {
    itemsSum: number;
    tax: number;
    service: number;
    discount: number;
    total: number;
    /** Number of 'item' rows OCR produced. More rows = more places to mis-read. */
    rows?: number;
    /** Drives the minor unit: 0.01 for GBP/USD, 0.001 for OMR (baisa). */
    currency?: string;
}

const num = (v: number | undefined): number => (Number.isFinite(v) ? (v as number) : 0);

/**
 * How far the two readings may miss the printed total and still count as
 * "balanced".
 *
 * A flat 0.02 was wrong twice over. It is row-count-blind: OCR noise is
 * per-line, so a 40-line till roll where one price is read 5p out is a normal
 * scan, not a broken one — yet 0.05 > 0.02 kept a £10 informational VAT and
 * billed a diner £29.55 for £25 of food. And it is currency-blind: 0.02 is two
 * pence in GBP but twenty baisa in OMR.
 *
 * The rule: one minor unit per item row (a mis-read digit is usually ±1 unit),
 * floored at 2 units so a 1-2 row receipt still tolerates ordinary rounding,
 * and ceilinged at 50 units (£0.50) so a 200-line roll can't open a window wide
 * enough to swallow a small real charge. On top of that the window never
 * reaches half the tax itself: a tax that was genuinely added on top leaves the
 * without-tax reading a full `tax` away from the total, so capping at tax/2
 * makes dropping a real added tax arithmetically impossible.
 */
/** All of the comparisons below run in whole minor units (pence / baisa /
 *  cents). Comparing floats directly made the window off-by-one at its own
 *  boundary — `60 - 59.98` is 0.020000000000004547, which fails a `<= 0.02`
 *  test — and money arithmetic should not depend on which side of a binary
 *  fraction a subtraction lands. */
const toMinorUnits = (amount: number, currency: string): number =>
    Math.round(amount * currencyMinorUnitFactor(currency));

/** Rows-worth of OCR noise, in minor units: one per row, floor 2, ceiling 50. */
const rowNoiseUnits = (rows: number): number => Math.min(Math.max(Math.round(rows), 2), 50);

function balanceToleranceUnits(taxUnits: number, rows: number): number {
    return Math.min(rowNoiseUnits(rows), Math.floor(taxUnits / 2));
}

/**
 * Drops a VAT figure the receipt prints for information only.
 *
 * UK receipts almost always show VAT-inclusive prices and then print
 * "VAT @20% £4.20" near the bottom — that line is NOT added to the total. The
 * OCR prompt is told this, but the guard is here too: if the item rows already
 * reach the printed total without the tax, the tax was inclusive and adding it
 * would over-charge everyone by 20%. When the receipt only balances WITH the
 * tax, it was added on top and stays.
 */
export function resolveAddedTax(input: TaxBalanceInput): number {
    const tax = num(input.tax);
    const total = num(input.total);
    if (tax <= 0 || total <= 0) return Math.max(0, tax);
    // A tax larger than the entire printed bill is corrupt OCR, not evidence
    // of inclusive VAT. Keep it visible for reconciliation instead of silently
    // deleting a plainly inconsistent money row.
    if (tax > total) return tax;
    const currency = input.currency ?? 'GBP';
    // discount is contracted to be positive; a negative one is a mis-read, and
    // letting it through would inflate the without-tax reading toward the total.
    const withoutTax = num(input.itemsSum) + num(input.service) - Math.max(0, num(input.discount));
    const totalUnits = toMinorUnits(total, currency);
    const taxUnits = toMinorUnits(tax, currency);
    const withoutUnits = toMinorUnits(withoutTax, currency);
    const fitsWithout = Math.abs(withoutUnits - totalUnits);
    const fitsWith = Math.abs(withoutUnits + taxUnits - totalUnits);
    // Drop only when the receipt genuinely balances WITHOUT the tax and that
    // reading beats the with-tax one. If neither reading reconciles, keep the
    // tax and let reconcileReceipt show the gap rather than hide a real charge.
    const eps = balanceToleranceUnits(taxUnits, num(input.rows));
    return fitsWithout <= eps && fitsWithout < fitsWith ? 0 : tax;
}

/**
 * The mirror of resolveAddedTax: a receipt that printed no tax line at all but
 * whose rows fall short of the printed total.
 *
 * resolveAddedTax can only ever REMOVE a tax. The OCR prompt now tells the
 * model to return tax=0 whenever prices look VAT-inclusive, so the opposite
 * failure is live: a US receipt of $50 food + $4 sales tax read as tax=0 splits
 * $25/$25 and leaves the organiser quietly paying the $4. Returns the shortfall
 * so the review step can offer to add it as a tax row.
 *
 * Returns 0 unless the gap is (a) bigger than the same OCR-noise window used
 * above, so ordinary rounding isn't dressed up as tax, and (b) no more than
 * 35% of the total — beyond that the gap is a missed page or a mis-read total,
 * not a tax rate, and calling it "tax" would be a guess with someone's money.
 */
export function detectMissingTax(input: TaxBalanceInput): number {
    const total = num(input.total);
    const itemsSum = num(input.itemsSum);
    if (num(input.tax) > 0 || total <= 0 || itemsSum <= 0) return 0;
    const currency = input.currency ?? 'GBP';
    const withoutTax = itemsSum + num(input.service) - Math.max(0, num(input.discount));
    const shortfallUnits = toMinorUnits(total, currency) - toMinorUnits(withoutTax, currency);
    if (shortfallUnits <= 0) return 0;
    // Row noise only — not balanceToleranceUnits. Here the gap IS the candidate
    // tax, so a tax/2 cap would shrink the window in proportion to the very
    // number being tested and re-label ordinary rounding as tax.
    if (shortfallUnits <= rowNoiseUnits(num(input.rows))) return 0;
    if (shortfallUnits > toMinorUnits(total, currency) * 0.35) return 0;
    return shortfallUnits / currencyMinorUnitFactor(currency);
}

/**
 * The Total field's new value after the user adds a tax row back on the review
 * screen, or null when the total must be left exactly as it is.
 *
 * Lives here, not in the screen's onPress, because it is money arithmetic and
 * it had no test coverage while it did: the original
 * `roundMoney(parseMoneyInput(statedTotal) || 0 + amount)` rewrote a £60 bill
 * as £10 whenever the user had cleared the field to retype it.
 *
 * 'dropped': the printed total was really a subtotal (that is what tapping
 * "add it back" asserts), so the true total is subtotal + VAT and the field
 * moves with the new row — otherwise the row lands as an instant unreconciled
 * gap. 'missing': the printed total already contains the tax, so only the row
 * is added and the receipt's printed figure stays the source of truth.
 */
export function nextStatedTotalAfterTaxAdd(input: {
    parsedTotal: number | null;
    amount: number;
    direction: 'dropped' | 'missing';
    currency: string;
}): string | null {
    const { parsedTotal, amount, direction, currency } = input;
    if (direction !== 'dropped') return null;
    if (!Number.isFinite(amount) || amount <= 0) return null;
    // No readable total (cleared mid-edit, or unparsed) → never invent one from
    // 0, which would record the whole bill as just the tax.
    if (parsedTotal === null || !Number.isFinite(parsedTotal) || parsedTotal <= 0) return null;
    return roundMoney(parsedTotal + amount, currency).toFixed(currencyFractionDigits(currency));
}

// ─── Counter for stable local IDs ─────────────────────────────────────────────

let _localIdCounter = 0;
/** Collision-free row id. Exported because the review screen adds rows too, and
 *  `id-${Date.now()}` there gave two rows the same key on a fast double-tap. */
export function makeLocalId(): string {
    return `local-${++_localIdCounter}-${Date.now()}`;
}

export interface TaxCorrectionInput {
    parsedTotal: number | null;
    amount: number;
    direction: 'dropped' | 'missing';
    currency: string;
}

export interface TaxCorrection {
    row: SplitLineItem;
    nextTotal: string | null;
}

/**
 * Creates the per-scan tax escape hatch. The synchronous closure is the latch:
 * React state updates are asynchronous, so two taps in one frame must be
 * rejected before either setState runs. A fresh applier is created after each
 * successful scan.
 */
export function createTaxCorrectionApplier(): (input: TaxCorrectionInput) => TaxCorrection | null {
    let applied = false;
    return (input) => {
        if (applied || !Number.isFinite(input.amount) || input.amount <= 0) return null;
        applied = true;
        return {
            row: {
                id: makeLocalId(),
                name: 'Tax / VAT',
                quantity: 1,
                unitPrice: input.amount,
                lineTotal: input.amount,
                kind: 'tax',
            },
            nextTotal: nextStatedTotalAfterTaxAdd(input),
        };
    };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Capture a receipt image from the camera OR pick from the photo library.
 * Returns [] when the user cancels or permission is denied.
 * Mode: 'camera' uses launchCameraAsync (one frame); 'library' uses
 * launchImageLibraryAsync and lets the user pick up to MAX_RECEIPT_PAGES photos
 * of one receipt, in the order they were selected.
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
            allowsMultipleSelection: true,
            selectionLimit: MAX_RECEIPT_PAGES,
            orderedSelection: true,
        });
    }

    if (result.canceled || !result.assets?.length) return [];
    // selectionLimit is honoured by iOS 14+ and the Android Photo Picker, but
    // not by every legacy picker — refuse rather than silently drop pages.
    if (result.assets.length > MAX_RECEIPT_PAGES) {
        throw new Error(TOO_MANY_PAGES_MSG);
    }

    const images: PickedReceiptImage[] = [];
    let runChars = 0;
    for (const asset of result.assets) {
        const base64 = asset.base64 ?? (await readBase64(asset.uri));
        if (!base64) throw new Error(IMAGE_UNREADABLE_MSG);
        if (base64.length > MAX_IMAGE_B64_CHARS) {
            throw new Error(IMAGE_TOO_LARGE_MSG);
        }
        runChars += base64.length;
        if (runChars > MAX_RUN_B64_CHARS) throw new Error(RUN_TOO_LARGE_MSG);
        images.push({ uri: asset.uri, base64, mimeType: asset.mimeType ?? 'image/jpeg' });
    }
    return images;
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
    let runChars = 0;
    for (const shot of shots) {
        const base64 = await readBase64(shot.uri);
        if (!base64) throw new Error(IMAGE_UNREADABLE_MSG);
        if (base64.length > MAX_IMAGE_B64_CHARS) {
            throw new Error(IMAGE_TOO_LARGE_MSG);
        }
        runChars += base64.length;
        if (runChars > MAX_RUN_B64_CHARS) throw new Error(RUN_TOO_LARGE_MSG);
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
    type RawReceiptLineItem = {
        name?: string;
        qty?: number;
        unit_price?: number;
        line_total?: number;
    };
    let parsed: {
        merchant?: string;
        total?: number;
        currency?: string;
        date?: string | null;
        line_items?: unknown[];
        tax?: number;
        service?: number;
        discount?: number;
    };

    try {
        // invokeGeminiProxy may already have slice to first {..last }
        const str = typeof raw === 'string' ? raw : JSON.stringify(raw);
        parsed = JSON.parse(str);
    } catch {
        // Surface a failed read as an error (the capture step alerts it)
        // instead of landing on an empty review screen with no explanation.
        throw new Error(RECEIPT_UNREADABLE_MSG);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(RECEIPT_UNREADABLE_MSG);
    }

    // The prompt's documented unreadable contract is `line_items:[] / total:0`,
    // which parses fine — so JSON.parse succeeding is not evidence of a read.
    // Without this the "unreadable" path lands on an empty review screen with
    // no explanation, which is exactly what RECEIPT_UNREADABLE_MSG exists for.
    const rawLineItems = Array.isArray(parsed.line_items)
        ? parsed.line_items.filter(
            (item): item is RawReceiptLineItem =>
                item !== null && typeof item === 'object' && !Array.isArray(item),
        )
        : [];
    if (rawLineItems.length === 0 && !(typeof parsed.total === 'number' && parsed.total > 0)) {
        throw new Error(RECEIPT_UNREADABLE_MSG);
    }

    const merchant = parsed.merchant ?? '';
    const total = typeof parsed.total === 'number' ? parsed.total : 0;
    const requestedCurrency = currencyCode.trim().toUpperCase();
    const modelCurrency = typeof parsed.currency === 'string' ? parsed.currency.trim().toUpperCase() : '';
    const currency = modelCurrency in SUPPORTED_CURRENCIES
        ? modelCurrency
        : requestedCurrency in SUPPORTED_CURRENCIES
            ? requestedCurrency
            : 'GBP';
    const date = parsed.date ?? null;
    const rawTax = typeof parsed.tax === 'number' ? parsed.tax : 0;
    const service = typeof parsed.service === 'number' ? parsed.service : 0;
    const discount = typeof parsed.discount === 'number' ? parsed.discount : 0;

    // Build 'item' rows from line_items.
    const lineItems: SplitLineItem[] = rawLineItems.map((li) => {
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

    // A VAT line the receipt prints for information only (prices already
    // inclusive) must not become a charge on top — see resolveAddedTax.
    const itemsSum = lineItems.reduce((s, li) => s + li.lineTotal, 0);
    const balance = { itemsSum, service, discount, total, rows: lineItems.length, currency };
    const tax = resolveAddedTax({ ...balance, tax: rawTax });
    const droppedTax = rawTax > 0 && tax === 0 ? roundMoney(rawTax, currency) : 0;
    // …and the opposite: no tax line at all, but the rows don't reach the total.
    const missingTax = detectMissingTax({ ...balance, tax: rawTax });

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

    return { merchant, total, currency, date, lineItems, tax, service, discount, droppedTax, missingTax };
}
