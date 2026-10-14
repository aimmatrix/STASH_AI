import {
    calculateHypotheticalProjection,
    simulationHorizon,
    buildVerifiedPurchaseVerdict,
    deriveSimulationStatus,
    extractHypotheticalAmount,
    MAX_HYPOTHETICAL_AMOUNT,
    isHypotheticalSpendQuestion,
} from '../lib/simulationProjection';

describe('hypothetical spending projection', () => {
    it.each([
        ['What if I buy a £1,200 laptop?', 1200],
        ['simulate spending $2.5k next month', 2500],
        ['What would it cost me for 850?', 850],
        ['Could I spend 300 in October?', 300],
    ])('extracts an explicit amount from %s', (question, expected) => {
        expect(extractHypotheticalAmount(question)).toBe(expected);
    });

    it('does not mistake a future date or duration for a purchase amount', () => {
        expect(extractHypotheticalAmount('What if I buy a car in 3 months?')).toBeNull();
        expect(extractHypotheticalAmount('What if I rent a car for 3 months?')).toBeNull();
        expect(extractHypotheticalAmount('Should I save for 6 months before it?')).toBeNull();
        expect(extractHypotheticalAmount('Can I budget for up to 3 months of rent?')).toBeNull();
    });

    it('recognises the user’s configured currency marker', () => {
        expect(extractHypotheticalAmount('What if I buy it for ₦75,000?', '₦', 'NGN')).toBe(75_000);
        expect(extractHypotheticalAmount('د.إ 1,500 holiday upgrade', 'د.إ', 'AED')).toBe(1_500);
        expect(extractHypotheticalAmount('Could I spend CA$900?', 'CA$', 'CAD')).toBe(900);
        expect(extractHypotheticalAmount('ر.ع. 12.345 flight upgrade', 'ر.ع.', 'OMR')).toBe(12.345);
        expect(extractHypotheticalAmount('a 300 GBP jacket', '', 'GBP')).toBe(300);
    });

    it('does not silently relabel a foreign-currency amount as wallet currency', () => {
        expect(extractHypotheticalAmount('What if I spend $500?', '£', 'GBP')).toBeNull();
        expect(extractHypotheticalAmount('What if I buy it for 500 USD?', '£', 'GBP')).toBeNull();
    });

    it('prefers the purchase amount when the question contains other money figures', () => {
        expect(extractHypotheticalAmount('I have £500 saved, could I spend £900 on a sofa?', '£', 'GBP')).toBe(900);
        expect(extractHypotheticalAmount('My balance is £1,200, can I buy a £300 jacket?', '£', 'GBP')).toBe(300);
    });

    it('recognises a purchase amount even when the currency symbol is omitted', () => {
        expect(extractHypotheticalAmount('What if I buy a 5000 car?')).toBe(5000);
        expect(extractHypotheticalAmount('What if I buy a car for 5000?')).toBe(5000);
    });

    it('rejects amounts above the simulator sanity cap', () => {
        expect(extractHypotheticalAmount(`spend ${MAX_HYPOTHETICAL_AMOUNT + 1}`)).toBeNull();
        expect(extractHypotheticalAmount(`spend ${'9'.repeat(294)}`)).toBeNull();
    });

    it('never shows an affordable badge when the structured verdict is false', () => {
        expect(deriveSimulationStatus(false, 'Careful — this leaves you £600 short on bills.')).toBe('no');
        expect(deriveSimulationStatus(true, 'Yes, but this delays your goal.')).toBe('yes_but');
        expect(deriveSimulationStatus(true, 'This is comfortably within range.')).toBe('yes');
    });

    it('distinguishes purchase forecasts from saving forecasts', () => {
        expect(isHypotheticalSpendQuestion('What happens if I buy a £900 sofa?')).toBe(true);
        expect(isHypotheticalSpendQuestion('What if I save £50 every week?')).toBe(false);
    });

    it('builds a deterministic Atlas-card verdict from the same projection math', () => {
        const projection = calculateHypotheticalProjection(500, 300, 900);
        expect(buildVerifiedPurchaseVerdict(projection, 500, 2_000, 'GBP')).toEqual({
            is_affordable: false,
            impact_summary: 'Verified forecast: a £900.00 purchase today leaves -£400.00 in cash (£400.00 not available yet) and a £600.00 shortfall after upcoming bills.',
            impact_amount: 900,
        });
    });

    it('projects negative cash instead of blocking an unfunded scenario', () => {
        expect(calculateHypotheticalProjection(500, 300, 900)).toEqual({
            purchase_amount: 900,
            wallet_after_purchase: -400,
            safe_to_spend_after_purchase: -600,
            unfunded_amount: 400,
            obligation_shortfall: 600,
        });
    });

    it('keeps shortfalls at zero when the purchase fits', () => {
        expect(calculateHypotheticalProjection(1_000, 800, 200)).toEqual({
            purchase_amount: 200,
            wallet_after_purchase: 800,
            safe_to_spend_after_purchase: 600,
            unfunded_amount: 0,
            obligation_shortfall: 0,
        });
    });
});

describe('natural scenario phrasing', () => {
    it.each([
        'If I get £30 and I buy something for £75 how will that affect me',
        'If I get £30 and I buy something for £75',
        'Can I spend £75 for the weekend?',
        'Buy a jacket for £75 and show the impact',
    ])('accepts conversational suffixes: %s', question => {
        expect(extractHypotheticalAmount(question, '£', 'GBP')).toBe(75);
    });
});

it('does not use a calendar date as the price', () => {
    expect(extractHypotheticalAmount('buy a car on 3 September', '£', 'GBP')).toBeNull();
    expect(extractHypotheticalAmount('buy a car on 2026-10-01', '£', 'GBP')).toBeNull();
});


describe('localized simulator inputs', () => {
    it.each(['tomorrow', 'morgen', 'demain', 'mañana', 'domani', 'yarın', 'غدا', 'غدًا'])('recognizes the next day in %s without changing the user text', phrase => {
        const question = `GBP 20 ${phrase}`;
        expect(simulationHorizon(question, new Date(2026, 9, 14)).date).toEqual(new Date(2026, 9, 15));
        expect(question).toBe(`GBP 20 ${phrase}`);
    });
    it.each(['volgende week', 'nächste Woche', 'la semaine prochaine', 'la próxima semana', 'la settimana prossima', 'gelecek hafta', 'الأسبوع القادم'])('recognizes next week in %s', phrase => {
        expect(simulationHorizon(phrase, new Date(2026, 9, 14)).date).toEqual(new Date(2026, 9, 21));
    });
    it.each(['nl', 'de', 'fr', 'es', 'it', 'tr'] as const)('parses localized decimal money in %s without treating cents as thousands', language => {
        expect(extractHypotheticalAmount('GBP 20,50', '£', 'GBP', language)).toBe(20.5);
        expect(extractHypotheticalAmount('GBP 20.50', '£', 'GBP', language)).toBe(20.5);
        expect(extractHypotheticalAmount('GBP 1.200,50', '£', 'GBP', language)).toBe(1200.5);
        expect(extractHypotheticalAmount('GBP 1,200.50', '£', 'GBP', language)).toBe(1200.5);
    });
});


it('parses localized amounts on the shipped Hermes API without NumberFormat.formatToParts', () => {
    const descriptor = Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'formatToParts');
    Object.defineProperty(Intl.NumberFormat.prototype, 'formatToParts', { configurable: true, value: undefined });
    try {
        expect(extractHypotheticalAmount('GBP 20,50', '£', 'GBP', 'nl')).toBe(20.5);
        expect(extractHypotheticalAmount('GBP ٢٠٫٥٠', '£', 'GBP', 'ar')).toBe(20.5);
        expect(extractHypotheticalAmount('GBP ١٬٢٠٠٫٥٠', '£', 'GBP', 'ar')).toBe(1200.5);
    } finally { if (descriptor) Object.defineProperty(Intl.NumberFormat.prototype, 'formatToParts', descriptor); }
});
