/**
 * Freshness + sync guard for the tax assistant's reference data.
 *
 * There are two halves to every region's tax data and they live in different
 * places: the CLIENT engine data (lib/tax/regions/data/<code>.ts, plus the
 * bespoke UK figures in lib/tax/brackets.ts) and the SERVER knowledge library
 * the model actually reads (supabase/functions/_shared/regionTaxKnowledge.ts).
 * Nothing in the type system ties them together, so they have historically
 * drifted — ES and NL sat on tax year 2025 for months after every other region
 * had rolled to 2026, and the UK stayed labelled 2025/26 into the 2026/27 year.
 *
 * These tests make that drift a build failure instead of a wrong answer in
 * someone's tax chat.
 */

import {
    HMRC_REFERENCE_DOCS,
    buildHmrcKnowledgeContext,
} from '../supabase/functions/_shared/hmrcKnowledge';
import { REGION_TAX_KNOWLEDGE } from '../supabase/functions/_shared/regionTaxKnowledge';
import {
    EUROPE_MODELS,
    TAX_CARD_CODES,
    TAX_CHAT_CODES,
    getTaxModel,
    resolveTaxChatModel,
    resolveTaxJurisdiction,
} from '../lib/tax/regions/registry';
import { GB_CHAT_MODEL } from '../lib/tax/regions/data/gb';
import { UK_TAX_YEAR_LABEL } from '../lib/tax/brackets';
import { regionCitations } from '../lib/tax/regions/citations';

/**
 * The UK tax year label for a given date: it runs 6 April → 5 April, so
 * anything before 6 April belongs to the year that started the previous April.
 * 2026-09-02 → '2026/27'; 2027-03-01 → '2026/27'; 2027-04-06 → '2027/28'.
 */
function currentUkTaxYearLabel(now: Date): string {
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth(); // 0-indexed; 3 = April
    const day = now.getUTCDate();
    const startYear = month > 3 || (month === 3 && day >= 6) ? year : year - 1;
    return `${startYear}/${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** Parse the leading 4-digit year out of a label like '2026', '2026/27' or '2026–27'. */
function leadingYear(taxYearLabel: string): number {
    const match = taxYearLabel.match(/\d{4}/);
    expect(match).not.toBeNull();
    return Number(match![0]);
}

describe('currentUkTaxYearLabel', () => {
    it.each([
        ['2026-09-02', '2026/27'],
        ['2026-04-06', '2026/27'],
        ['2026-04-05', '2025/26'],
        ['2027-03-31', '2026/27'],
        ['2027-04-06', '2027/28'],
        ['2029-12-01', '2029/30'],
    ])('maps %s to %s', (iso, expected) => {
        expect(currentUkTaxYearLabel(new Date(`${iso}T12:00:00Z`))).toBe(expected);
    });
});

describe('every chat-reachable region has server knowledge', () => {
    it('covers every dashboard tax-card code', () => {
        const missing = [...TAX_CARD_CODES].filter((code) => !REGION_TAX_KNOWLEDGE[code]);
        expect(missing).toEqual([]);
    });

    it('covers every Europe-picker country', () => {
        const missing = Object.keys(EUROPE_MODELS).filter((code) => !REGION_TAX_KNOWLEDGE[code]);
        expect(missing).toEqual([]);
    });

    it('covers GB — the UK routes through the same tax_chat action', () => {
        expect(REGION_TAX_KNOWLEDGE.GB).toBeDefined();
        expect(REGION_TAX_KNOWLEDGE.GB.name).toBe('United Kingdom');
        expect(TAX_CHAT_CODES.has('GB')).toBe(true);
    });

    it('covers every code the chat can resolve a model for', () => {
        const missing = [...TAX_CHAT_CODES].filter((code) => !REGION_TAX_KNOWLEDGE[code]);
        expect(missing).toEqual([]);
    });

    it('keeps GB on the bespoke UK calculator while giving the chat a GB model', () => {
        // The calculator contract must NOT change: GB is still 'uk'.
        expect(resolveTaxJurisdiction('GB')).toEqual({ kind: 'uk' });
        // ...but the chat entry point accepts GB.
        expect(resolveTaxChatModel('GB')).toBe(GB_CHAT_MODEL);
        expect(resolveTaxChatModel('gb')).toBe(GB_CHAT_MODEL);
        // GB is deliberately absent from the generic engine lookups.
        expect(getTaxModel('GB')).toBeNull();
        expect(TAX_CARD_CODES.has('GB')).toBe(false);
    });

    it('has no knowledge entry for a region the app cannot reach', () => {
        const orphans = Object.keys(REGION_TAX_KNOWLEDGE).filter(
            (code) => !TAX_CHAT_CODES.has(code),
        );
        expect(orphans).toEqual([]);
    });
});

describe('engine data and server knowledge agree on the tax year', () => {
    it.each([...TAX_CARD_CODES].sort())('%s tax year matches', (code) => {
        const model = getTaxModel(code);
        expect(model).not.toBeNull();
        expect(REGION_TAX_KNOWLEDGE[code].taxYear).toBe(model!.taxYearLabel);
    });

    it('GB tax year matches across brackets.ts, the chat model and the knowledge entry', () => {
        expect(GB_CHAT_MODEL.taxYearLabel).toBe(UK_TAX_YEAR_LABEL);
        expect(REGION_TAX_KNOWLEDGE.GB.taxYear).toBe(UK_TAX_YEAR_LABEL);
    });

    it('names match too, so the chat header and the model prompt agree', () => {
        for (const code of TAX_CHAT_CODES) {
            const model = code === 'GB' ? GB_CHAT_MODEL : getTaxModel(code);
            expect(model).not.toBeNull();
            expect(REGION_TAX_KNOWLEDGE[code].name).toBe(model!.name);
        }
    });
});

describe('no region is serving a stale tax year', () => {
    const now = new Date();
    const currentCalendarYear = now.getFullYear();

    it.each(Object.keys(REGION_TAX_KNOWLEDGE).sort())(
        '%s is not older than the current calendar year',
        (code) => {
            const label = REGION_TAX_KNOWLEDGE[code].taxYear;
            expect(leadingYear(label)).toBeGreaterThanOrEqual(currentCalendarYear);
        },
    );

    it('the UK is pinned to the tax year that is actually running today', () => {
        expect(UK_TAX_YEAR_LABEL).toBe(currentUkTaxYearLabel(now));
    });
});

describe('HMRC reference library', () => {
    it('has unique ids', () => {
        const ids = HMRC_REFERENCE_DOCS.map((doc) => doc.id);
        expect(ids).toEqual([...new Set(ids)]);
    });

    it('uses [ref:id]-safe ids — the model emits them and both sides parse them', () => {
        for (const doc of HMRC_REFERENCE_DOCS) {
            expect(doc.id).toMatch(/^[a-z0-9_]+$/);
        }
    });

    it('links only to https UK government domains', () => {
        for (const doc of HMRC_REFERENCE_DOCS) {
            const url = new URL(doc.url);
            expect(url.protocol).toBe('https:');
            // gov.uk for HMRC, gov.scot for the devolved Scottish rates.
            expect(url.hostname).toMatch(/(^|\.)gov\.(uk|scot)$/);
        }
    });

    it('every doc carries the fields the prompt builder reads', () => {
        for (const doc of HMRC_REFERENCE_DOCS) {
            expect(doc.title.trim()).not.toBe('');
            expect(doc.section.trim()).not.toBe('');
            expect(doc.summary.trim()).not.toBe('');
        }
        const context = buildHmrcKnowledgeContext();
        for (const doc of HMRC_REFERENCE_DOCS) {
            expect(context).toContain(`[ref:${doc.id}]`);
        }
    });

    it('is the single source of truth — the GB chat model mirrors it exactly', () => {
        expect(GB_CHAT_MODEL.citations.map((c) => c.id)).toEqual(
            HMRC_REFERENCE_DOCS.map((doc) => doc.id),
        );
        expect(REGION_TAX_KNOWLEDGE.GB.refs.map((r) => r.url)).toEqual(
            HMRC_REFERENCE_DOCS.map((doc) => doc.url),
        );
    });

    it('states the current UK tax year, not a stale one', () => {
        const yearDoc = HMRC_REFERENCE_DOCS.find((doc) => doc.id === 'tax_year_dates');
        expect(yearDoc).toBeDefined();
        expect(yearDoc!.summary).toContain(UK_TAX_YEAR_LABEL);
        // The whole library must not mention a tax year that has already ended.
        const previousLabel = '2025/26';
        const ratesDoc = HMRC_REFERENCE_DOCS.find((doc) => doc.id === 'income_tax_rates');
        expect(ratesDoc!.summary.startsWith(previousLabel)).toBe(false);
    });
});

describe('regionCitations degrades instead of exploding', () => {
    // registry.ts (via every data/<code>.ts) is imported by the dashboard, so a
    // throw here at module load took the whole app down over one missing entry.
    // The sync tests above are what fail the build for a genuinely missing code.
    it('returns [] and warns for an unknown code rather than throwing', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            expect(() => regionCitations('ZZ')).not.toThrow();
            expect(regionCitations('ZZ')).toEqual([]);
            expect(warn).toHaveBeenCalled();
        } finally {
            warn.mockRestore();
        }
    });

    it('still returns the server refs verbatim for a known code', () => {
        expect(regionCitations('ES')).toEqual(
            REGION_TAX_KNOWLEDGE.ES.refs.map((r) => ({
                id: r.id,
                title: r.title,
                url: r.url,
                section: r.section,
                summary: r.summary,
            })),
        );
    });
});

describe('region citation ids resolve', () => {
    it.each(Object.keys(REGION_TAX_KNOWLEDGE).sort())('%s refs have unique https urls', (code) => {
        const refs = REGION_TAX_KNOWLEDGE[code].refs;
        expect(refs.length).toBeGreaterThan(0);
        const ids = refs.map((r) => r.id);
        expect(ids).toEqual([...new Set(ids)]);
        for (const ref of refs) {
            expect(ref.id).toMatch(/^[a-z0-9_]+$/);
            expect(new URL(ref.url).protocol).toBe('https:');
        }
    });

    // The load-bearing one: the model is prompted with the SERVER refs and answers
    // with [ref:id] tokens that the CLIENT resolves against model.citations. If the
    // two lists differ in either direction, a real citation is silently dropped
    // (server-only id) or a link is dead weight (client-only id). Client citations
    // are now derived via regionCitations(), so this is exact, not a subset check.
    it.each([...TAX_CHAT_CODES].sort())('%s server refs and client citations match exactly', (code) => {
        const model = code === 'GB' ? GB_CHAT_MODEL : getTaxModel(code);
        expect(model).not.toBeNull();

        const serverIds = REGION_TAX_KNOWLEDGE[code].refs.map((r) => r.id);
        const clientIds = model!.citations.map((c) => c.id);

        // Every id the model may emit resolves to a link on the client...
        expect(clientIds.filter((id) => !serverIds.includes(id))).toEqual([]);
        // ...and the client carries no citation the server never told it about.
        expect(serverIds.filter((id) => !clientIds.includes(id))).toEqual([]);
        expect(clientIds).toEqual(serverIds);
    });

    it.each([...TAX_CHAT_CODES].sort())('%s citation content is identical, not just the ids', (code) => {
        const model = code === 'GB' ? GB_CHAT_MODEL : getTaxModel(code);
        expect(model!.citations).toEqual(
            REGION_TAX_KNOWLEDGE[code].refs.map((r) => ({
                id: r.id,
                title: r.title,
                url: r.url,
                section: r.section,
                summary: r.summary,
            })),
        );
    });
});
