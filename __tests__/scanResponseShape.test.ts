/**
 * lib/scanParsing.ts scanResponseShape (analytics schema 2, final_design.md
 * §D.3): a separate pure pass over the raw `scan_transactions` reply that tells
 * an empty read from one the parser could not understand (both are `[]` to the
 * screen). The parser itself must not move: `GOLDEN` below is parseScanResult's
 * output over this corpus recorded with the UNMODIFIED parser (base f1dcad5b)
 * before scanResponseShape existed, and it must stay deep-equal.
 */
import { parseScanResult, SCAN_MAX_ROWS, scanResponseShape } from '../lib/scanParsing';

const TODAY = '2026-10-12';

const CORPUS: Record<string, string> = {
    empty: '',
    whitespace: '   \n\t ',
    prose: 'Sorry, I could not read the screenshot.',
    truncated: '{"transactions":[{"merchant":"Tesco","amount":4.2',
    invalidRows: '[{"merchant":"Tesco","amount":4.2,"date":"2026-10-11","category":"Food","confidence":0.9},{"merchant":"","amount":3},{"merchant":"Bad","amount":"abc"},null,"text",{"merchant":"Big","amount":5000000},{"merchant":"Pret","amount":"3.10","direction":"income","date":"2027-01-01"}]',
    fenced: '```json\n{"transactions":[{"merchant":"Lime","amount":1.5,"date":"2026-10-10","category":"Transport","confidence":0.4}]}\n```',
    objectWithoutList: '{"balance":{"amount":826.77,"currency":"GBP"}}',
    validList: '{"transactions":[{"merchant":"Netflix","amount":10.99,"date":"2026-10-01","category":"Subscriptions","isSubscription":true,"cycle":"monthly"},{"merchant":"Netflix","amount":10.99,"date":"2026-10-01","category":"Subscriptions"}],"balance":{"amount":100,"currency":"GBP"}}',
    proseWrapped: 'Here you go: [{"merchant":"Costa","amount":3.4}] Thanks!',
    emptyList: '[]',
    listNotArray: '{"transactions": "none"}',
    jsonNull: 'null',
    bareFence: '```\n[]\n```',
    brokenSalvage: 'oops {not json}',
};

/** parseScanResult(CORPUS[k], TODAY), recorded before the change. */
const GOLDEN: Record<string, unknown> = {
    "empty": [],
    "whitespace": [],
    "prose": [],
    "truncated": [],
    "invalidRows": [
        {
            "id": "scan-0-tesco|4.20|2026-10-11|ex",
            "merchant": "Tesco",
            "amount": 4.2,
            "direction": "expense",
            "dateISO": "2026-10-11",
            "category": "Food",
            "confidence": 0.9,
            "duplicate": false,
            "duplicateReason": null,
            "similarTo": null,
            "isSubscription": false,
            "suggestedCycle": null
        },
        {
            "id": "scan-1-pret|3.10|2026-10-12|inc",
            "merchant": "Pret",
            "amount": 3.1,
            "direction": "income",
            "dateISO": "2026-10-12",
            "category": "Other",
            "confidence": 1,
            "duplicate": false,
            "duplicateReason": null,
            "similarTo": null,
            "isSubscription": false,
            "suggestedCycle": null
        }
    ],
    "fenced": [
        {
            "id": "scan-0-lime|1.50|2026-10-10|exp",
            "merchant": "Lime",
            "amount": 1.5,
            "direction": "expense",
            "dateISO": "2026-10-10",
            "category": "Transport",
            "confidence": 0.4,
            "duplicate": false,
            "duplicateReason": null,
            "similarTo": null,
            "isSubscription": false,
            "suggestedCycle": null
        }
    ],
    "objectWithoutList": [],
    "validList": [
        {
            "id": "scan-0-netflix|10.99|2026-10-01",
            "merchant": "Netflix",
            "amount": 10.99,
            "direction": "expense",
            "dateISO": "2026-10-01",
            "category": "Subscriptions",
            "confidence": 1,
            "duplicate": false,
            "duplicateReason": null,
            "similarTo": null,
            "isSubscription": true,
            "suggestedCycle": "monthly"
        },
        {
            "id": "scan-1-netflix|10.99|2026-10-01",
            "merchant": "Netflix",
            "amount": 10.99,
            "direction": "expense",
            "dateISO": "2026-10-01",
            "category": "Subscriptions",
            "confidence": 1,
            "duplicate": true,
            "duplicateReason": "batch",
            "similarTo": null,
            "isSubscription": true,
            "suggestedCycle": null
        }
    ],
    "proseWrapped": [
        {
            "id": "scan-0-costa|3.40|2026-10-12|ex",
            "merchant": "Costa",
            "amount": 3.4,
            "direction": "expense",
            "dateISO": "2026-10-12",
            "category": "Other",
            "confidence": 1,
            "duplicate": false,
            "duplicateReason": null,
            "similarTo": null,
            "isSubscription": false,
            "suggestedCycle": null
        }
    ],
    "emptyList": [],
    "listNotArray": [],
    "jsonNull": [],
    "bareFence": [],
    "brokenSalvage": []
};

const EXPECTED_SHAPE: Record<string, { shape: string; listLength: number }> = {
    empty: { shape: 'empty_text', listLength: 0 },
    whitespace: { shape: 'empty_text', listLength: 0 },
    prose: { shape: 'unparseable', listLength: 0 },
    truncated: { shape: 'unparseable', listLength: 0 },
    invalidRows: { shape: 'list', listLength: 7 },
    fenced: { shape: 'list', listLength: 1 },
    objectWithoutList: { shape: 'no_list', listLength: 0 },
    validList: { shape: 'list', listLength: 2 },
    proseWrapped: { shape: 'list', listLength: 1 },
    emptyList: { shape: 'list', listLength: 0 },
    listNotArray: { shape: 'no_list', listLength: 0 },
    jsonNull: { shape: 'no_list', listLength: 0 },
    bareFence: { shape: 'list', listLength: 0 },
    brokenSalvage: { shape: 'unparseable', listLength: 0 },
};

describe('parseScanResult is unchanged (golden corpus)', () => {
    it.each(Object.keys(CORPUS))('%s', (key) => {
        expect(parseScanResult(CORPUS[key], TODAY)).toEqual(GOLDEN[key]);
    });

    it('the corpus and the golden record cover the same cases', () => {
        expect(Object.keys(GOLDEN).sort()).toEqual(Object.keys(CORPUS).sort());
        expect(Object.keys(EXPECTED_SHAPE).sort()).toEqual(Object.keys(CORPUS).sort());
    });
});

describe('scanResponseShape', () => {
    it.each(Object.keys(CORPUS))('%s', (key) => {
        expect(scanResponseShape(CORPUS[key])).toEqual(EXPECTED_SHAPE[key]);
    });

    it('agrees with the parser: rows only ever come from a list, and never more than it held', () => {
        for (const key of Object.keys(CORPUS)) {
            const rows = parseScanResult(CORPUS[key], TODAY);
            const read = scanResponseShape(CORPUS[key]);
            if (rows.length > 0) expect(read.shape).toBe('list');
            expect(rows.length).toBeLessThanOrEqual(read.listLength);
        }
    });

    it('the dropped-invalid count is the list length less the parsed rows', () => {
        const read = scanResponseShape(CORPUS.invalidRows);
        expect(read.listLength - parseScanResult(CORPUS.invalidRows, TODAY).length).toBe(5);
    });

    it('SCAN_MAX_ROWS is the parser\'s own cap: past it valid rows are cut, not dropped as invalid', () => {
        const valid = Array.from({ length: SCAN_MAX_ROWS + 15 }, (_v, i) => ({ merchant: `Shop ${i}`, amount: 1 + i, date: '2026-10-01' }));
        const raw = JSON.stringify(valid);
        expect(parseScanResult(raw, TODAY)).toHaveLength(SCAN_MAX_ROWS);
        expect(scanResponseShape(raw)).toEqual({ shape: 'list', listLength: SCAN_MAX_ROWS + 15 });
        expect(parseScanResult(JSON.stringify(valid.slice(0, SCAN_MAX_ROWS - 1)), TODAY)).toHaveLength(SCAN_MAX_ROWS - 1);
    });

    it('never throws, whatever it is handed', () => {
        const odd: unknown[] = [
            undefined, null, 42, {}, [], true, Symbol('x'), '```json', '{', ']', '[[[[', '{"transactions":[]',
            'x'.repeat(100_000), `[${'{"a":1},'.repeat(5000)}{"a":1}]`,
        ];
        for (const raw of odd) {
            expect(() => scanResponseShape(raw as string)).not.toThrow();
            const read = scanResponseShape(raw as string);
            expect(['empty_text', 'unparseable', 'no_list', 'list']).toContain(read.shape);
            expect(Number.isInteger(read.listLength) && read.listLength >= 0).toBe(true);
        }
        expect(scanResponseShape(undefined as unknown as string)).toEqual({ shape: 'empty_text', listLength: 0 });
        expect(scanResponseShape(`[${'{"a":1},'.repeat(5000)}{"a":1}]`)).toEqual({ shape: 'list', listLength: 5001 });
    });
});
