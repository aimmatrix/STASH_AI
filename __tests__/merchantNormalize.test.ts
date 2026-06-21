/**
 * __tests__/merchantNormalize.test.ts
 * Pure unit tests for lib/merchantNormalize.ts — ≥8 assertions.
 */

import {
    normalizeMerchant,
    MERCHANT_PRICE_TIER,
    MERCHANT_COMPARABLE_GROUP,
    MERCHANT_GROUP_LABEL,
    getMerchantGroup,
} from '../lib/merchantNormalize';

describe('normalizeMerchant', () => {
    // Alias collapsing — bank feeds often emit store numbers or long aliases
    it('collapses TESCO EXPRESS with store number to Tesco', () => {
        expect(normalizeMerchant('TESCO EXPRESS 3492')).toBe('Tesco');
    });

    it('collapses TESCO STORES to Tesco', () => {
        expect(normalizeMerchant('TESCO STORES')).toBe('Tesco');
    });

    it("collapses SAINSBURYS to Sainsbury's", () => {
        expect(normalizeMerchant('SAINSBURYS')).toBe("Sainsbury's");
    });

    it('collapses WAITROSE & PARTNERS to Waitrose', () => {
        expect(normalizeMerchant('WAITROSE & PARTNERS')).toBe('Waitrose');
    });

    it("collapses M&S to Marks & Spencer", () => {
        expect(normalizeMerchant('M&S')).toBe('Marks & Spencer');
    });

    it("collapses MARKS AND SPENCER to Marks & Spencer", () => {
        expect(normalizeMerchant('MARKS AND SPENCER')).toBe('Marks & Spencer');
    });

    it("collapses MCDONALDS to McDonald's", () => {
        expect(normalizeMerchant('MCDONALDS')).toBe("McDonald's");
    });

    it('collapses AMZN to Amazon', () => {
        expect(normalizeMerchant('AMZN')).toBe('Amazon');
    });

    it('collapses UBEREATS to Uber Eats', () => {
        expect(normalizeMerchant('UBEREATS')).toBe('Uber Eats');
    });

    it('collapses JUSTEAT to Just Eat', () => {
        expect(normalizeMerchant('JUSTEAT')).toBe('Just Eat');
    });

    // Unknown → title-cased clean version
    it('title-cases unknown merchants', () => {
        expect(normalizeMerchant('WHOLE FOODS MARKET')).toBe('Whole Foods Market');
    });

    it('title-cases single-word unknown', () => {
        expect(normalizeMerchant('COSTCO')).toBe('Costco');
    });

    // Ref-code / noise stripping
    it('strips POS noise token', () => {
        expect(normalizeMerchant('POS GREGGS')).toBe('Greggs');
    });

    it('strips CARD noise token', () => {
        expect(normalizeMerchant('CARD PRET A MANGER')).toBe('Pret');
    });

    it('strips trailing long digit run', () => {
        // "TESCO 00001234" → strip trailing digits → "TESCO" → Tesco
        expect(normalizeMerchant('TESCO 00001234')).toBe('Tesco');
    });

    it('strips trailing asterisk wildcard — STARBUCKS* → Starbucks', () => {
        // Asterisk is replaced with a space then whitespace collapsed/trimmed.
        // "STARBUCKS *" → "STARBUCKS" → Starbucks canonical.
        expect(normalizeMerchant('STARBUCKS*')).toBe('Starbucks');
    });

    it('replaces mid-word asterisk with space — COSTA*COFFEE → Costa', () => {
        // "COSTA COFFEE" matches COSTA COFFEE canonical → Costa
        expect(normalizeMerchant('COSTA*COFFEE')).toBe('Costa');
    });

    // Empty / garbage → Unknown
    it('returns Unknown for empty string', () => {
        expect(normalizeMerchant('')).toBe('Unknown');
    });

    it('returns Unknown for whitespace-only string', () => {
        expect(normalizeMerchant('   ')).toBe('Unknown');
    });

    it('is case-insensitive (lowercase input)', () => {
        expect(normalizeMerchant('tesco metro')).toBe('Tesco');
    });
});

describe('MERCHANT_PRICE_TIER', () => {
    it('maps Waitrose to premium', () => {
        expect(MERCHANT_PRICE_TIER['Waitrose']).toBe('premium');
    });

    it('maps Marks & Spencer to premium', () => {
        expect(MERCHANT_PRICE_TIER['Marks & Spencer']).toBe('premium');
    });

    it('maps Tesco to mid', () => {
        expect(MERCHANT_PRICE_TIER['Tesco']).toBe('mid');
    });

    it("maps Sainsbury's to mid", () => {
        expect(MERCHANT_PRICE_TIER["Sainsbury's"]).toBe('mid');
    });

    it('maps Aldi to value', () => {
        expect(MERCHANT_PRICE_TIER['Aldi']).toBe('value');
    });

    it('maps Lidl to value', () => {
        expect(MERCHANT_PRICE_TIER['Lidl']).toBe('value');
    });

    it('maps Iceland to value', () => {
        expect(MERCHANT_PRICE_TIER['Iceland']).toBe('value');
    });
});

describe('MERCHANT_COMPARABLE_GROUP', () => {
    it('groups all supermarkets under "supermarket"', () => {
        for (const brand of [
            'Tesco', "Sainsbury's", 'Asda', 'Aldi', 'Lidl', 'Waitrose',
            'Morrisons', 'Co-op', 'Marks & Spencer', 'Iceland',
        ]) {
            expect(MERCHANT_COMPARABLE_GROUP[brand]).toBe('supermarket');
        }
    });

    it('groups coffee chains under "coffee"', () => {
        for (const brand of ['Costa', 'Starbucks', 'Pret', 'Caffè Nero']) {
            expect(MERCHANT_COMPARABLE_GROUP[brand]).toBe('coffee');
        }
    });

    it('groups delivery aggregators under "food_delivery"', () => {
        for (const brand of ['Uber Eats', 'Deliveroo', 'Just Eat']) {
            expect(MERCHANT_COMPARABLE_GROUP[brand]).toBe('food_delivery');
        }
    });

    it('deliberately EXCLUDES multi-category / non-fungible brands', () => {
        // Amazon spans every category; Uber is rides (NOT food_delivery);
        // McDonald's/Greggs have no fast_food group; Boots/Superdrug omitted.
        for (const brand of ['Amazon', 'Uber', "McDonald's", 'Greggs', 'Boots', 'Superdrug']) {
            expect(MERCHANT_COMPARABLE_GROUP[brand]).toBeUndefined();
            expect(getMerchantGroup(brand)).toBeUndefined();
        }
    });

    it('getMerchantGroup returns undefined for an uncurated title-cased brand', () => {
        expect(getMerchantGroup('Whole Foods Market')).toBeUndefined();
        expect(getMerchantGroup('Vg Trading No 1 Lt')).toBeUndefined();
    });

    // PARITY GUARD (spec §5): every MERCHANT_PRICE_TIER brand MUST be in the
    // 'supermarket' comparability group. Catches a future supermarket added to
    // CANONICAL_MAP/MERCHANT_PRICE_TIER without a group entry (else it silently never nudges).
    it('every MERCHANT_PRICE_TIER brand is in the "supermarket" comparability group', () => {
        for (const brand of Object.keys(MERCHANT_PRICE_TIER)) {
            expect(MERCHANT_COMPARABLE_GROUP[brand]).toBe('supermarket');
        }
    });
});

describe('MERCHANT_GROUP_LABEL', () => {
    it('has a human label for every group key', () => {
        expect(MERCHANT_GROUP_LABEL['supermarket']).toBe('supermarket');
        expect(MERCHANT_GROUP_LABEL['coffee']).toBe('coffee');
        expect(MERCHANT_GROUP_LABEL['food_delivery']).toBe('takeaway');
    });

    it('covers every distinct group used in MERCHANT_COMPARABLE_GROUP', () => {
        const groups = new Set(Object.values(MERCHANT_COMPARABLE_GROUP));
        for (const g of groups) {
            expect(MERCHANT_GROUP_LABEL[g]).toBeDefined();
        }
    });
});
