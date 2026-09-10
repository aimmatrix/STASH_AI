// __tests__/receiptScanInclusiveVat.test.ts
//
// UK receipts print VAT-inclusive prices and then a "VAT @20%" line for
// information only. If that line were pushed as a 'tax' row it would be added
// on top of the items and every diner over-pays by 20%. resolveAddedTax keeps
// a tax only when the receipt balances WITH it; detectMissingTax covers the
// mirror (no tax line, rows short of the total) so the organiser doesn't
// silently absorb US-style added sales tax; scanReceipt runs both before
// building the synthetic rows. Multi-photo library picks are covered by
// capturedImageReaders.test.ts (camera path shares the reader).

import { readFileSync } from 'fs';
import { join } from 'path';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';
import { invokeGeminiProxy } from '../lib/gemini_v2';
import {
    createTaxCorrectionApplier,
    detectMissingTax,
    IMAGE_TOO_LARGE_MSG,
    IMAGE_UNREADABLE_MSG,
    MAX_IMAGE_B64_CHARS,
    MAX_RECEIPT_PAGES,
    MAX_RUN_B64_CHARS,
    nextStatedTotalAfterTaxAdd,
    readCapturedReceiptImages,
    RECEIPT_UNREADABLE_MSG,
    resolveAddedTax,
    RUN_TOO_LARGE_MSG,
    scanReceipt,
    TOO_MANY_PAGES_MSG,
} from '../lib/receiptScan';

// jest.mock() factories are hoisted above these imports by babel-plugin-jest-hoist.
jest.mock('expo-file-system/legacy', () => ({
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));

const proxy = invokeGeminiProxy as jest.MockedFunction<typeof invokeGeminiProxy>;
const readB64 = readAsStringAsync as jest.MockedFunction<typeof readAsStringAsync>;

const IMG = [{ uri: 'file://a.jpg', base64: 'b64', mimeType: 'image/jpeg' }];

beforeEach(() => {
    proxy.mockReset();
    readB64.mockReset();
});

describe('resolveAddedTax', () => {
    it('drops a VAT line when the items already reach the printed total (inclusive)', () => {
        expect(resolveAddedTax({ itemsSum: 60, tax: 10, service: 0, discount: 0, total: 60 })).toBe(0);
    });

    it('keeps a VAT line when the receipt only balances with it (added on top)', () => {
        expect(resolveAddedTax({ itemsSum: 50, tax: 10, service: 0, discount: 0, total: 60 })).toBe(10);
    });

    it('accounts for service and discount before deciding', () => {
        // items 50 + service 5 − discount 5 = 50 = total → VAT informational.
        expect(resolveAddedTax({ itemsSum: 50, tax: 10, service: 5, discount: 5, total: 50 })).toBe(0);
        // items 50 + service 5 + tax 10 = 65 = total → VAT added.
        expect(resolveAddedTax({ itemsSum: 50, tax: 10, service: 5, discount: 0, total: 65 })).toBe(10);
    });

    it('keeps the tax when there is no printed total to check against', () => {
        expect(resolveAddedTax({ itemsSum: 50, tax: 10, service: 0, discount: 0, total: 0 })).toBe(10);
    });

    it('keeps the tax when neither reading reconciles (mis-read line on a long roll)', () => {
        // items 196, tax 10, total 200: without = 4 off, with = 6 off. Closer,
        // but NOT balanced — keep the tax and let reconcile show the gap.
        expect(resolveAddedTax({ itemsSum: 196, tax: 10, service: 0, discount: 0, total: 200 })).toBe(10);
    });

    it('tolerates a couple of pence of rounding on an inclusive receipt', () => {
        expect(resolveAddedTax({ itemsSum: 59.99, tax: 10, service: 0, discount: 0, total: 60 })).toBe(0);
    });

    it('keeps the tax on a tie rather than silently dropping a real charge', () => {
        // items 55, tax 10, total 60: without = 5 off, with = 5 off.
        expect(resolveAddedTax({ itemsSum: 55, tax: 10, service: 0, discount: 0, total: 60 })).toBe(10);
    });

    // ── Defect 1: the flat 2p window ────────────────────────────────────────
    // A 40-line UK till roll, £60 of VAT-inclusive items, printed "VAT £10.00",
    // printed total £60. OCR reads one line 5p low. Under the old absolute
    // EPS = 0.02 the 5p gap kept the £10 and pushed a tax row, so two diners
    // split £30.45/£29.55 instead of £30/£30 — the friend paying £29.55 for
    // £25 of food. The window must scale with the row count.
    it('drops inclusive VAT on a long till roll despite >2p of OCR noise', () => {
        expect(
            resolveAddedTax({
                itemsSum: 59.95,
                tax: 10,
                service: 0,
                discount: 0,
                total: 60,
                rows: 40,
                currency: 'GBP',
            }),
        ).toBe(0);
    });

    it('scales the window one minor unit per row, and stops there', () => {
        const at = (itemsSum: number, rows: number) =>
            resolveAddedTax({ itemsSum, tax: 10, service: 0, discount: 0, total: 60, rows, currency: 'GBP' });
        // 10 rows → 10p of slack: 10p in, 11p out.
        expect(at(59.9, 10)).toBe(0);
        expect(at(59.89, 10)).toBe(10);
        // 3 rows → 3p of slack, so the 10p gap that passed above now fails.
        expect(at(59.9, 3)).toBe(10);
    });

    it('floors the window at two minor units for a one- or two-row receipt', () => {
        const at = (itemsSum: number, rows: number) =>
            resolveAddedTax({ itemsSum, tax: 10, service: 0, discount: 0, total: 60, rows, currency: 'GBP' });
        expect(at(59.98, 1)).toBe(0);
        expect(at(59.97, 1)).toBe(10);
    });

    it('ceilings the window at 50 minor units so a huge roll cannot swallow a charge', () => {
        const at = (itemsSum: number) =>
            resolveAddedTax({ itemsSum, tax: 10, service: 0, discount: 0, total: 60, rows: 400, currency: 'GBP' });
        expect(at(59.5)).toBe(0);
        expect(at(59.49)).toBe(10);
    });

    it('measures the window in the currency minor unit, not in pence (OMR = 3dp)', () => {
        const omr = (itemsSum: number) =>
            resolveAddedTax({ itemsSum, tax: 10, service: 0, discount: 0, total: 60, rows: 10, currency: 'OMR' });
        // 10 rows in OMR = 10 baisa = 0.010, not 0.10.
        expect(omr(59.99)).toBe(0);
        expect(omr(59.985)).toBe(10);
        // The old flat 0.02 was 20 baisa in OMR — twice the real allowance.
        expect(omr(59.98)).toBe(10);
    });

    it('never drops a tax that was genuinely added on top, at any row count', () => {
        // The tax/2 cap on the window makes this arithmetically impossible: a
        // real added tax leaves the without-tax reading a full `tax` away.
        for (const rows of [1, 5, 40, 200, 5000]) {
            expect(
                resolveAddedTax({ itemsSum: 50, tax: 4, service: 0, discount: 0, total: 54, rows, currency: 'USD' }),
            ).toBe(4);
        }
    });

    // ── Degenerate inputs ───────────────────────────────────────────────────
    it('keeps an absurd tax that exceeds the total even when rows otherwise balance', () => {
        expect(resolveAddedTax({ itemsSum: 60, tax: 100, service: 0, discount: 0, total: 60 })).toBe(100);
    });

    it('keeps the tax when the total is negative (no usable total to check)', () => {
        expect(resolveAddedTax({ itemsSum: 50, tax: 10, service: 0, discount: 0, total: -60 })).toBe(10);
    });

    it('clamps a negative discount instead of letting it fake a balance', () => {
        // discount is contracted positive. Un-clamped, −10 turns items 50 into
        // 60, which "balances" the £60 total and drops a real £10 tax.
        expect(resolveAddedTax({ itemsSum: 50, tax: 10, service: 0, discount: -10, total: 60 })).toBe(10);
    });

    it('keeps the tax when no line items were read at all', () => {
        expect(resolveAddedTax({ itemsSum: 0, tax: 10, service: 0, discount: 0, total: 10, rows: 0 })).toBe(10);
    });

    it('treats a non-finite figure as zero rather than producing NaN', () => {
        expect(
            resolveAddedTax({ itemsSum: NaN, tax: 10, service: 0, discount: 0, total: 60 }),
        ).toBe(10);
    });
});

// ── Defect 2: the guard was one-directional ─────────────────────────────────
// resolveAddedTax can only REMOVE a tax. The OCR prompt now returns tax=0
// whenever prices look VAT-inclusive, so a US receipt ($50 food + $4 sales tax,
// total $54) read as tax=0 split $25/$25 and left the organiser paying $29.
describe('detectMissingTax', () => {
    it('reports the shortfall on a US receipt whose tax line was read as zero', () => {
        expect(
            detectMissingTax({ itemsSum: 50, tax: 0, service: 0, discount: 0, total: 54, rows: 5, currency: 'USD' }),
        ).toBe(4);
    });

    it('stays quiet when the rows already reach the total', () => {
        expect(
            detectMissingTax({ itemsSum: 54, tax: 0, service: 0, discount: 0, total: 54, rows: 5, currency: 'USD' }),
        ).toBe(0);
    });

    it('stays quiet when a tax row was already read', () => {
        expect(
            detectMissingTax({ itemsSum: 50, tax: 4, service: 0, discount: 0, total: 54, rows: 5, currency: 'USD' }),
        ).toBe(0);
    });

    it('does not dress ordinary OCR rounding up as tax', () => {
        // 3p short across 40 rows is noise, not a tax line.
        expect(
            detectMissingTax({ itemsSum: 59.97, tax: 0, service: 0, discount: 0, total: 60, rows: 40, currency: 'GBP' }),
        ).toBe(0);
    });

    it('refuses a gap too large to be a tax rate (missed page, not tax)', () => {
        expect(
            detectMissingTax({ itemsSum: 50, tax: 0, service: 0, discount: 0, total: 200, rows: 5, currency: 'GBP' }),
        ).toBe(0);
    });

    it('accounts for service and a clamped negative discount', () => {
        // items 46 + service 4 = 50, total 54 → 4 of tax.
        expect(
            detectMissingTax({ itemsSum: 46, tax: 0, service: 4, discount: 0, total: 54, rows: 5, currency: 'USD' }),
        ).toBe(4);
        // A negative discount un-clamped would read as items 54 and hide the tax.
        expect(
            detectMissingTax({ itemsSum: 50, tax: 0, service: 0, discount: -4, total: 54, rows: 5, currency: 'USD' }),
        ).toBe(4);
    });

    it('stays quiet on a negative total or an empty item list', () => {
        expect(detectMissingTax({ itemsSum: 50, tax: 0, service: 0, discount: 0, total: -54 })).toBe(0);
        expect(detectMissingTax({ itemsSum: 0, tax: 0, service: 0, discount: 0, total: 54 })).toBe(0);
    });

    it('rounds the shortfall to the currency minor unit (OMR = 3dp)', () => {
        // 2.501 rial, not 2.50: a 2dp-only reading would lose the baisa.
        expect(
            detectMissingTax({ itemsSum: 50, tax: 0, service: 0, discount: 0, total: 52.501, rows: 5, currency: 'OMR' }),
        ).toBe(2.501);
    });
});

// ── Defect 3: "Add it back" could rewrite a £60 bill as £10 ─────────────────
describe('nextStatedTotalAfterTaxAdd', () => {
    it('adds the VAT to the printed total when the user says it was a subtotal', () => {
        expect(
            nextStatedTotalAfterTaxAdd({ parsedTotal: 60, amount: 10, direction: 'dropped', currency: 'GBP' }),
        ).toBe('70.00');
    });

    it('leaves the total alone when the field is empty or unparsed', () => {
        // The bug: `parseMoneyInput(statedTotal) || 0` made one tap while the
        // user was retyping the Total record a £60 bill as £10 of VAT.
        for (const parsedTotal of [null, 0, NaN]) {
            expect(
                nextStatedTotalAfterTaxAdd({ parsedTotal, amount: 10, direction: 'dropped', currency: 'GBP' }),
            ).toBeNull();
        }
    });

    it('never moves the total in the missing-tax direction', () => {
        // There the printed total already contains the tax; only the row is new.
        expect(
            nextStatedTotalAfterTaxAdd({ parsedTotal: 54, amount: 4, direction: 'missing', currency: 'USD' }),
        ).toBeNull();
    });

    it('ignores a non-positive amount', () => {
        expect(
            nextStatedTotalAfterTaxAdd({ parsedTotal: 60, amount: 0, direction: 'dropped', currency: 'GBP' }),
        ).toBeNull();
    });

    it('formats to the currency minor unit, not always two places', () => {
        expect(
            nextStatedTotalAfterTaxAdd({ parsedTotal: 60, amount: 2.5, direction: 'dropped', currency: 'OMR' }),
        ).toBe('62.500');
    });
});

describe('createTaxCorrectionApplier', () => {
    it('applies one dropped-tax correction, with a local id and guarded total arithmetic', () => {
        const apply = createTaxCorrectionApplier();
        const first = apply({ parsedTotal: 60, amount: 10, direction: 'dropped', currency: 'GBP' });
        expect(first).toEqual({
            row: {
                id: expect.stringMatching(/^local-\d+-\d+$/),
                name: 'Tax / VAT',
                quantity: 1,
                unitPrice: 10,
                lineTotal: 10,
                kind: 'tax',
            },
            nextTotal: '70.00',
        });
        // The original onPress checked React state, so two taps in one frame
        // appended two tax rows (with the same Date.now id). The synchronous
        // applier must reject the second call before state commits.
        expect(apply({ parsedTotal: 60, amount: 10, direction: 'dropped', currency: 'GBP' })).toBeNull();
    });

    it('can add missing tax without rewriting the printed total', () => {
        const apply = createTaxCorrectionApplier();
        const correction = apply({ parsedTotal: 54, amount: 4, direction: 'missing', currency: 'USD' });
        expect(correction?.row.lineTotal).toBe(4);
        expect(correction?.nextTotal).toBeNull();
    });

    it('does not consume the one-shot latch for an invalid amount', () => {
        const apply = createTaxCorrectionApplier();
        expect(apply({ parsedTotal: 60, amount: 0, direction: 'dropped', currency: 'GBP' })).toBeNull();
        expect(apply({ parsedTotal: 60, amount: 10, direction: 'dropped', currency: 'GBP' })).not.toBeNull();
    });
});

describe('scanReceipt', () => {
    it('does not emit a tax row for an inclusive-VAT receipt', async () => {
        proxy.mockResolvedValue(
            JSON.stringify({
                merchant: 'Nandos',
                total: 30,
                currency: 'GBP',
                line_items: [
                    { name: 'Chicken', qty: 1, unit_price: 18, line_total: 18 },
                    { name: 'Chips', qty: 2, unit_price: 6, line_total: 12 },
                ],
                tax: 5,
                service: 0,
                discount: 0,
            }),
        );
        const r = await scanReceipt(IMG, 'GBP');
        expect(r.lineItems.map((li) => li.kind)).toEqual(['item', 'item']);
        expect(r.tax).toBe(0);
        expect(r.droppedTax).toBe(5);
        expect(r.missingTax).toBe(0);
        expect(r.total).toBe(30);
    });

    it('emits a tax row when VAT was charged on top', async () => {
        proxy.mockResolvedValue(
            JSON.stringify({
                merchant: 'Diner',
                total: 36,
                currency: 'USD',
                line_items: [{ name: 'Burger', qty: 1, unit_price: 30, line_total: 30 }],
                tax: 6,
                service: 0,
                discount: 0,
            }),
        );
        const r = await scanReceipt(IMG, 'USD');
        expect(r.lineItems.map((li) => li.kind)).toEqual(['item', 'tax']);
        expect(r.tax).toBe(6);
        expect(r.droppedTax).toBe(0);
        expect(r.missingTax).toBe(0);
    });

    it('passes the row count through, so a noisy long roll still drops the VAT', async () => {
        // 40 rows of £1.50 = £60, one read 5p low → 59.95 against a £60 total.
        const rows = Array.from({ length: 40 }, (_, i) => ({
            name: `Item ${i}`,
            qty: 1,
            unit_price: i === 0 ? 1.45 : 1.5,
            line_total: i === 0 ? 1.45 : 1.5,
        }));
        proxy.mockResolvedValue(
            JSON.stringify({ merchant: 'Cafe', total: 60, currency: 'GBP', line_items: rows, tax: 10, service: 0, discount: 0 }),
        );
        const r = await scanReceipt(IMG, 'GBP');
        expect(r.lineItems.some((li) => li.kind === 'tax')).toBe(false);
        expect(r.droppedTax).toBe(10);
    });

    it('surfaces a tax the model failed to report rather than letting one diner absorb it', async () => {
        proxy.mockResolvedValue(
            JSON.stringify({
                merchant: 'Diner',
                total: 54,
                currency: 'USD',
                line_items: [{ name: 'Food', qty: 1, unit_price: 50, line_total: 50 }],
                tax: 0,
                service: 0,
                discount: 0,
            }),
        );
        const r = await scanReceipt(IMG, 'USD');
        expect(r.tax).toBe(0);
        expect(r.droppedTax).toBe(0);
        expect(r.missingTax).toBe(4);
    });

    it('normalizes the model currency before OMR money arithmetic', async () => {
        proxy.mockResolvedValue(
            JSON.stringify({
                merchant: 'Cafe',
                total: 52.501,
                currency: ' omr ',
                line_items: [{ name: 'Food', qty: 1, unit_price: 50, line_total: 50 }],
                tax: 0,
                service: 0,
                discount: 0,
            }),
        );
        const r = await scanReceipt(IMG, 'GBP');
        expect(r.currency).toBe('OMR');
        expect(r.missingTax).toBe(2.501);
    });

    it('throws a readable error instead of an empty receipt when the proxy returns non-JSON', async () => {
        proxy.mockResolvedValue('{"merchant":"A"},{"merchant":"B"}');
        await expect(scanReceipt(IMG, 'GBP')).rejects.toThrow(RECEIPT_UNREADABLE_MSG);
    });

    it("throws on the prompt's own unreadable contract, which is valid JSON", async () => {
        // The prompt documents `line_items:[] / total:0` for an unreadable
        // photo. That parses, so the JSON.parse catch never fired and the user
        // landed on an empty review screen with no explanation.
        proxy.mockResolvedValue('{"merchant":"","total":0,"line_items":[]}');
        await expect(scanReceipt(IMG, 'GBP')).rejects.toThrow(RECEIPT_UNREADABLE_MSG);
    });

    it('throws the readable contract when the proxy returns JSON null', async () => {
        proxy.mockResolvedValue('null');
        await expect(scanReceipt(IMG, 'GBP')).rejects.toThrow(RECEIPT_UNREADABLE_MSG);
    });

    it('ignores malformed line-item entries instead of crashing the review flow', async () => {
        proxy.mockResolvedValue(
            '{"merchant":"Cafe","total":12.5,"currency":"GBP","line_items":[null,42,"bad",{"name":"Tea","qty":1,"unit_price":12.5,"line_total":12.5}]}',
        );
        const r = await scanReceipt(IMG, 'GBP');
        expect(r.lineItems).toHaveLength(1);
        expect(r.lineItems[0]).toMatchObject({ name: 'Tea', lineTotal: 12.5, kind: 'item' });
    });

    it('still accepts a receipt with a total but no readable rows', async () => {
        proxy.mockResolvedValue('{"merchant":"Cafe","total":12.5,"currency":"GBP","line_items":[]}');
        const r = await scanReceipt(IMG, 'GBP');
        expect(r.total).toBe(12.5);
    });

    it('sends every page to the proxy in order and stays under its image cap', async () => {
        proxy.mockResolvedValue(
            '{"merchant":"Cafe","total":10,"currency":"GBP","line_items":[{"name":"Tea","qty":1,"unit_price":10,"line_total":10}]}',
        );
        const pages = Array.from({ length: MAX_RECEIPT_PAGES }, (_, i) => ({
            uri: `file://${i}.jpg`,
            base64: `b64-${i}`,
            mimeType: 'image/jpeg',
        }));
        await scanReceipt(pages, 'GBP');
        const payload = proxy.mock.calls[0][1] as { images: { data: string }[] };
        expect(payload.images.map((im) => im.data)).toEqual(pages.map((p) => p.base64));
    });
});

// ── Defect 4: the page count has to match what the budget and the copy say ──
describe('MAX_RECEIPT_PAGES', () => {
    const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

    it("stays under gemini-proxy's own MAX_SCAN_IMAGES", () => {
        const proxySrc = read('supabase/functions/gemini-proxy/index.ts');
        const caps = [...proxySrc.matchAll(/MAX_SCAN_IMAGES\s*=\s*(\d+)/g)].map((m) => Number(m[1]));
        expect(caps.length).toBeGreaterThan(0);
        for (const cap of caps) expect(MAX_RECEIPT_PAGES).toBeLessThanOrEqual(cap);
    });

    it('matches the number the capture-step copy actually promises', () => {
        // Source-keyed i18n cannot interpolate, so the English key spells the
        // number out. Read the real key rather than hardcoding it twice.
        const screen = read('app/split-bill/scan.tsx');
        const promise = screen.match(/Long receipt\? Add up to (\d+) photos/);
        expect(promise).not.toBeNull();
        expect(Number(promise![1])).toBe(MAX_RECEIPT_PAGES);
    });

    it('matches the number the too-many-pages error spells out', () => {
        expect(TOO_MANY_PAGES_MSG).toContain(String(MAX_RECEIPT_PAGES));
    });

    it('is a promise the run budget can actually keep', () => {
        // This uses the production per-page bound, not an estimated JPEG size:
        // every individually accepted page must fit in one accepted run.
        expect(MAX_RECEIPT_PAGES * MAX_IMAGE_B64_CHARS).toBeLessThanOrEqual(MAX_RUN_B64_CHARS);
    });
});

describe('readCapturedReceiptImages', () => {
    it('refuses a run that would exceed the combined base64 budget', async () => {
        // Three pages at 45% of the run cap each — every one is under the
        // per-image cap, so only the aggregate check can catch this.
        readB64.mockResolvedValue('x'.repeat(Math.floor(MAX_RUN_B64_CHARS * 0.45)));
        await expect(
            readCapturedReceiptImages([{ uri: 'file://1.jpg' }, { uri: 'file://2.jpg' }, { uri: 'file://3.jpg' }]),
        ).rejects.toThrow(RUN_TOO_LARGE_MSG);
    });

    it('accepts a run that fits', async () => {
        readB64.mockResolvedValue('x'.repeat(1000));
        const out = await readCapturedReceiptImages([{ uri: 'file://1.jpg' }, { uri: 'file://2.jpg' }]);
        expect(out).toHaveLength(2);
        expect(out[0].mimeType).toBe('image/jpeg');
    });

    it('rejects a single oversized frame with its own message', async () => {
        readB64.mockResolvedValue('x'.repeat(MAX_IMAGE_B64_CHARS + 1));
        await expect(readCapturedReceiptImages([{ uri: 'file://1.jpg' }])).rejects.toThrow(IMAGE_TOO_LARGE_MSG);
    });

    it('translates filesystem read failures into the stable unreadable-image message', async () => {
        readB64.mockRejectedValue(new Error('File not found'));
        await expect(readCapturedReceiptImages([{ uri: 'file://missing.jpg' }]))
            .rejects.toThrow(IMAGE_UNREADABLE_MSG);
    });
});

// ── Defect 6: thrown copy must be translatable, not just translated ─────────
describe('thrown scan messages', () => {
    const LOCALES = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;
    const MESSAGES = [
        RECEIPT_UNREADABLE_MSG,
        TOO_MANY_PAGES_MSG,
        RUN_TOO_LARGE_MSG,
        IMAGE_TOO_LARGE_MSG,
        IMAGE_UNREADABLE_MSG,
    ];

    it('are plain literals, so translateUiString can key off them', () => {
        // A `${...}` message never matches a source-keyed table — the review
        // screen would alert raw English in every locale.
        for (const msg of MESSAGES) expect(msg).not.toMatch(/\$\{/);
    });

    it('have an entry in all seven locales', () => {
        for (const lang of LOCALES) {
            const table = SUPPLEMENTAL_TRANSLATIONS[lang];
            expect(table).toBeDefined();
            for (const msg of MESSAGES) {
                expect(`${lang}: ${msg} → ${table![msg] ?? 'MISSING'}`).not.toContain('MISSING');
            }
        }
    });

    it('are alerted through translateUiString on the review screen', () => {
        const screen = readFileSync(join(__dirname, '..', 'app/split-bill/scan.tsx'), 'utf8');
        expect(screen).toContain("Alert.alert(translateUiString('Scan failed'), translateUiString(msg))");
    });
});

describe('receipt scan integration guards', () => {
    const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

    it('rejects an oversized image batch in the live proxy before model invocation', () => {
        const proxy = read('supabase/functions/gemini-proxy/index.ts');
        expect(proxy).toMatch(/MAX_SCAN_RUN_B64_CHARS\s*=\s*12_000_000/);
        expect(proxy).toContain('scanRunB64Chars += data.length');
        expect(proxy).toContain('scanRunB64Chars > MAX_SCAN_RUN_B64_CHARS');
        const aggregateGuard = proxy.indexOf('scanRunB64Chars > MAX_SCAN_RUN_B64_CHARS');
        expect(aggregateGuard)
            .toBeLessThan(proxy.indexOf('imageParts.push({ inlineData', aggregateGuard));
    });

    it('keeps both tax actions visible above the line-item list and styled as warnings', () => {
        const screen = read('app/split-bill/scan.tsx');
        const warnings = screen.indexOf('{droppedTax > 0 && (');
        const items = screen.indexOf('{/* Line items */}');
        expect(warnings).toBeGreaterThan(-1);
        expect(warnings).toBeLessThan(items);
        expect(screen).toContain("applyTaxCorrection('dropped')");
        expect(screen).toContain("applyTaxCorrection('missing')");
        const warningStyle = screen.match(/taxWarning:\s*\{([^}]+)\}/)?.[1] ?? '';
        expect(warningStyle).toContain('borderWidth: 1');
        expect(warningStyle).toContain('borderColor:');
        expect(warningStyle).toContain('backgroundColor:');
    });

    it('uses currency-aware digits for OMR throughout the receipt split screen', () => {
        const screen = read('app/split-bill/scan.tsx');
        expect(screen).toContain('const billDigits = currencyFractionDigits(billCurrency)');
        expect(screen).not.toMatch(/roundMoney\([^;\n]*\)\.toFixed\(2\)/);
        expect(screen).not.toContain('droppedTax.toFixed(2)');
    });

    it('registers typed analytics for heuristic decisions and user corrections', () => {
        const screen = read('app/split-bill/scan.tsx');
        const analytics = read('lib/analytics.ts');
        const registry = JSON.parse(read('lib/analyticsFeatures.json')) as {
            events: Record<string, string>;
        };
        expect(screen).toContain('Analytics.receiptTaxHeuristic({');
        expect(screen).toContain('Analytics.receiptTaxCorrected({');
        expect(analytics).toContain("track('receipt_tax_heuristic', p)");
        expect(analytics).toContain("track('receipt_tax_corrected', p)");
        expect(registry.events.receipt_tax_heuristic).toBe('scanner');
        expect(registry.events.receipt_tax_corrected).toBe('scanner');
    });

    it('pins the no-server-ahead-of-client deployment warning in code and the runbook', () => {
        const proxy = read('supabase/functions/gemini-proxy/index.ts');
        const runbook = read('docs/deploy/split-bill-pay-flow-2026-09-10.md');
        expect(proxy).toContain('DO NOT DEPLOY THIS FUNCTION AHEAD OF THE APP BUILD');
        expect(runbook).toContain('Do **not** deploy `gemini-proxy`');
        expect(runbook).toContain('ship the EAS build first');
    });
});
