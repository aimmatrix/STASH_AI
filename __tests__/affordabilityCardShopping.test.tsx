/**
 * AffordabilityCard's product section (budget product recommendations, 2026-11-05).
 *
 * Pins the honesty contract: exact currency-aware prices with pence, delivery only "free" when
 * confirmed £0, an impact line only when a figure backs it (unknown = no claim), the limit badge
 * only with a stated cap and a complete total, freshness never "just now", the empty / error /
 * rate-limited lines, no section for unsupported markets, the affiliate disclosure only next to
 * an affiliate link, and every new string translated in all seven languages.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
/* eslint-disable import/first -- jest.mock must precede the component imports */

jest.mock('react-native-reanimated', () => ({ ...jest.requireActual('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ tm: (k: string) => k }) }));

import { AffordabilityCard } from '../components/AffordabilityCard';
import { ShoppingResults } from '../components/shopping/ShoppingResults';
import { PRODUCT_OFFERS_TRANSLATIONS, PRODUCT_OFFERS_UI_STRINGS } from '../constants/i18n/productOffersStrings';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { offerLinkText } from '../components/shopping/offerText';
import { isolateName, stripIsolates } from '../lib/currencyBidi';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import type { AffordabilityResult } from '../lib/affordability';
import type { OfferImpact, ShoppingCardOffer, ShoppingCardState } from '../lib/shoppingCardState';
import type { ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

const RESULT: AffordabilityResult = {
    verdict: 'green', price: 45, discretionaryPool: 200, greenCeiling: 120, amberCeiling: 200,
    currentDailySafeToSpend: 20, newDailySafeToSpend: 15, daysUntilPayday: 10, balanceAfter: 300,
};

const REQUEST: ShoppingRequestV1 = {
    v: 1, intent: 'find', query: 'wireless headphones', mustHaves: [], quantity: 1,
    priceMin: null, priceMax: { minor: 5000, inclusive: false }, currency: 'GBP', country: 'GB',
    condition: 'new', budgetSource: 'stated',
};

function offer(over: Partial<ShoppingCardOffer> = {}): ShoppingCardOffer {
    return {
        id: 'o1', provider: 'parallel', url: 'https://shop.example/p/1', merchant: 'Currys',
        title: 'Sony WH-CH520 Wireless Headphones, Black', condition: 'new', quantity: 1, currency: 'GBP',
        itemPriceMinor: 4599, deliveryMinor: 0, feesMinor: 0, totalMinor: 4599, totalComplete: true,
        availability: 'in_stock', whyItFits: '',
        evidence: { priceText: '£45.99', sourceObservedAt: null, retrievedAt: new Date().toISOString() },
        verification: 'verified', affiliateUrl: null,
        impact: { kind: 'safe', remainingAfter: 95.5 },
        ...over,
    };
}

function state(over: Partial<ShoppingCardState> = {}): ShoppingCardState {
    return {
        status: 'ok', request: REQUEST, offers: [offer()], unconfirmedDelivery: [], disclosure: 'We may earn a commission.',
        source: 'shopping_search', ...over,
    };
}

function setup(shopping?: ShoppingCardState, extra: { refine?: boolean; retry?: boolean } = {}) {
    const onOfferPress = jest.fn();
    const onRefineSearch = jest.fn();
    const onRetrySearch = jest.fn();
    const ui = render(
        <AffordabilityCard
            result={RESULT}
            currencySymbol="£"
            itemLabel="Headphones"
            shopping={shopping}
            onOfferPress={onOfferPress}
            onRefineSearch={extra.refine === false ? undefined : onRefineSearch}
            onRetrySearch={extra.retry === false ? undefined : onRetrySearch}
        />,
    );
    return { ...ui, onOfferPress, onRefineSearch, onRetrySearch };
}

/** All rendered text, bidi marks stripped, so amounts compare as plain "£45.99". */
type Json = { children?: Json[] | null } | string;
function allText(ui: ReturnType<typeof render>): string[] {
    const out: string[] = [];
    const walk = (n: Json | Json[] | null) => {
        if (n === null) return;
        if (typeof n === 'string') { out.push(stripIsolates(n)); return; }
        if (Array.isArray(n)) { n.forEach(walk); return; }
        (n.children ?? []).forEach((c: Json) => walk(c));
    };
    walk(ui.toJSON() as Json | Json[] | null);
    return out;
}
/** Only what the shopping section renders (everything after its "Options we found" header). */
const sectionText = (ui: ReturnType<typeof render>): string[] => {
    const all = allText(ui);
    const at = all.indexOf('Options we found');
    return at < 0 ? [] : all.slice(at);
};
const has = (ui: ReturnType<typeof render>, text: string) => allText(ui).includes(text);
const hasMatch = (ui: ReturnType<typeof render>, re: RegExp) => allText(ui).some((t) => re.test(t));

afterEach(() => setActiveTranslationLanguage('en'));

describe('lead offer', () => {
    it('shows the full title, merchant, exact price, confirmed free delivery and an impact figure', () => {
        const ui = setup(state());
        expect(has(ui, 'Sony WH-CH520 Wireless Headphones, Black')).toBe(true);
        expect(has(ui, 'Currys · Free delivery')).toBe(true);
        expect(has(ui, '£45.99')).toBe(true);
        expect(has(ui, 'Leaves £95.50 to spend until payday')).toBe(true);
        expect(has(ui, 'Prices found today')).toBe(true);
    });

    it('the constraint line names what was searched', () => {
        const ui = setup(state());
        expect(has(ui, 'Wireless headphones · under £50 · New only')).toBe(true);
    });

    it('the whole row is one tappable link that carries price and merchant for a screen reader', () => {
        const ui = setup(state());
        const row = ui.getByRole('link');
        expect(stripIsolates(row.props.accessibilityLabel)).toBe(
            'Sony WH-CH520 Wireless Headphones, Black, £45.99, Free delivery, In stock, Leaves £95.50 to spend until payday, Buy at Currys',
        );
        fireEvent.press(row);
        expect(ui.onOfferPress).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }));
    });

    it('shows a visible link naming the shop on checked results', () => {
        expect(has(setup(state()), 'Buy at Currys')).toBe(true);
    });

    it('legacy AI picks get no Buy or View link', () => {
        const ui = setup(state({ source: 'legacy_product_discovery' }));
        expect(hasMatch(ui, /^(Buy|View) at /)).toBe(false);
        expect(stripIsolates(ui.getByRole('link').props.accessibilityLabel)).toMatch(/, Currys$/);
    });

    it('renders a lead plus alternatives, each tappable, in order', () => {
        const alts = [offer({ id: 'o2', title: 'Alt two' }), offer({ id: 'o3', title: 'Alt three' }), offer({ id: 'o4', title: 'Alt four' })];
        const ui = setup(state({ offers: [offer(), ...alts] }));
        expect(ui.getAllByRole('link')).toHaveLength(4);
        // One filled button, on the lead. Every other row ends in a chevron instead.
        expect(allText(ui).filter((t) => /^Buy at /.test(stripIsolates(t)))).toHaveLength(1);
        fireEvent.press(ui.getAllByRole('link')[2]);
        expect(ui.onOfferPress).toHaveBeenCalledWith(expect.objectContaining({ id: 'o3' }));
    });
});

describe('delivery, fees and condition', () => {
    it('a paid delivery shows the exact cost and the confirmed total, never "free"', () => {
        const ui = setup(state({ offers: [offer({ deliveryMinor: 399, totalMinor: 4998 })] }));
        expect(has(ui, '£49.98')).toBe(true);
        expect(has(ui, 'Currys · with £3.99 delivery')).toBe(true);
        expect(hasMatch(ui, /Free delivery/)).toBe(false);
    });

    it('shows every delivery-unconfirmed option the server sends, up to four', () => {
        const rows = Array.from({ length: 5 }, (_, i) => offer({
            id: `u${i}`, title: `Option ${i}`, deliveryMinor: null, totalMinor: null, totalComplete: false,
        }));
        const ui = setup(state({ offers: [], status: 'ok', unconfirmedDelivery: rows }));
        expect(has(ui, 'Option 3')).toBe(true);
        expect(has(ui, 'Option 4')).toBe(false);
    });

    it('unconfirmed delivery is never called free', () => {
        const ui = setup(state({ offers: [], status: 'empty', unconfirmedDelivery: [offer({ id: 'u1', deliveryMinor: null, totalMinor: null, totalComplete: false })] }));
        expect(hasMatch(ui, /Free delivery/)).toBe(false);
        expect(hasMatch(ui, /Delivery not confirmed/)).toBe(true);
    });

    it('known mandatory fees are shown', () => {
        const ui = setup(state({ offers: [offer({ feesMinor: 250, totalMinor: 4849 })] }));
        expect(hasMatch(ui, /with £2\.50 fees/)).toBe(true);
        expect(has(ui, '£48.49')).toBe(true);
    });

    it('shows used and refurbished, hides the label for new and unknown', () => {
        expect(has(setup(state({ offers: [offer({ condition: 'refurbished' })] })), 'Currys · Refurbished item · Free delivery')).toBe(true);
        expect(has(setup(state({ offers: [offer({ condition: 'used' })] })), 'Currys · Used item · Free delivery')).toBe(true);
        expect(has(setup(state({ offers: [offer({ condition: 'unknown' })] })), 'Currys · Free delivery')).toBe(true);
    });

    it('prices in the offer currency, not the card symbol', () => {
        const eur = offer({ currency: 'EUR', itemPriceMinor: 4599, totalMinor: 4599, impact: { kind: 'unknown', remainingAfter: null } });
        const ui = setup(state({ offers: [eur], request: { ...REQUEST, currency: 'EUR' } }));
        expect(hasMatch(ui, /€/)).toBe(true);
        expect(hasMatch(ui, /45[.,]99/)).toBe(true);
        expect(hasMatch(ui, /£/)).toBe(false);
    });
});

describe('financial impact is never a claim without a figure', () => {
    const impactCase = (impact: OfferImpact) => allText(setup(state({ offers: [offer({ impact })] })));

    it('tight shows what is left', () => {
        expect(impactCase({ kind: 'tight', remainingAfter: 12 })).toContain('Tight: leaves £12.00');
    });

    it('save_first says to save up first', () => {
        expect(impactCase({ kind: 'save_first', remainingAfter: null })).toContain('Save up first');
    });

    it('unknown shows no affordability line at all, and never "Fits your budget"', () => {
        const text = impactCase({ kind: 'unknown', remainingAfter: null });
        expect(text.some((t) => /leaves|Save up|Tight|Fits your budget/i.test(t))).toBe(false);
    });

    it('a "safe" label with nothing left is not reassuring', () => {
        const text = impactCase({ kind: 'safe', remainingAfter: 0 });
        expect(text).toContain('Save up first');
        expect(text.some((t) => /Fits your budget|Leaves/.test(t))).toBe(false);
    });

    it('says "Buy" only beside a shown, non-warning impact line', () => {
        expect(impactCase({ kind: 'safe', remainingAfter: 20 })).toContain('Buy at Currys');
        expect(impactCase({ kind: 'tight', remainingAfter: 12 })).toContain('Buy at Currys');
    });

    it.each([
        ['save first', { kind: 'save_first', remainingAfter: null }, {}],
        ['safe with nothing left', { kind: 'safe', remainingAfter: 0 }, {}],
        ['unknown impact', { kind: 'unknown', remainingAfter: null }, {}],
        ['safe with no figure', { kind: 'safe', remainingAfter: null }, {}],
        ['an unconfirmed total', { kind: 'safe', remainingAfter: 20 }, { totalComplete: false, deliveryMinor: null }],
    ] as [string, OfferImpact, Partial<ShoppingCardOffer>][])('%s says "View", never "Buy"', (_name, impact, over) => {
        const text = allText(setup(state({ offers: [offer({ impact, ...over })] })));
        expect(text).toContain('View at Currys');
        expect(text).not.toContain('Buy at Currys');
    });

    it('money that has moved says "View": the link claims nothing the row hid', () => {
        const ui = render(<ShoppingResults shopping={state()} onOfferPress={jest.fn()} hideImpact />);
        expect(has(ui, 'View at Currys')).toBe(true);
        expect(has(ui, 'Buy at Currys')).toBe(false);
    });

    it('both link labels resolve in every language and keep the shop name', () => {
        for (const lang of SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en')) {
            setActiveTranslationLanguage(lang);
            for (const impact of [{ kind: 'safe', text: 'x', short: 'x' } as const, null]) {
                const text = stripIsolates(offerLinkText(offer(), impact));
                expect(text).toContain('Currys');
                expect(text).not.toMatch(/^(Buy|View) at /);
            }
        }
    });

    it('the shop name is bidi-isolated in the link', () => {
        expect(offerLinkText(offer(), null)).toBe(`View at ${isolateName('Currys')}`);
    });

    it('a safe label with no figure says nothing', () => {
        const text = impactCase({ kind: 'safe', remainingAfter: null });
        expect(text.some((t) => /Leaves|Fits/.test(t))).toBe(false);
    });
});

describe('limit badge and freshness', () => {
    it('no limit badge without a stated cap', () => {
        const ui = setup(state({ request: { ...REQUEST, priceMax: null, budgetSource: 'unknown' } }));
        expect(hasMatch(ui, /limit/)).toBe(false);
    });

    it('no limit badge when the total is not complete', () => {
        const ui = setup(state({ offers: [offer({ totalComplete: false, deliveryMinor: null, totalMinor: null })] }));
        expect(hasMatch(ui, /limit/)).toBe(false);
    });

    it('a price is only ever "found": no offer, verified or not, says verified, checked or just now', () => {
        for (const verification of ['price_found', 'verified'] as const) {
            const ui = setup(state({ offers: [offer({ verification })] }));
            expect(has(ui, 'Prices found today')).toBe(true);
            expect(sectionText(ui).some((t) => /\b(verified|checked|just now|live|guaranteed?)\b/i.test(t))).toBe(false);
        }
    });

    it('a price found on an earlier day says "earlier", not "today"', () => {
        const old = offer({ evidence: { priceText: '£45.99', sourceObservedAt: null, retrievedAt: '2026-01-02T10:00:00Z' } });
        const ui = setup(state({ offers: [old] }));
        expect(has(ui, 'Price found earlier')).toBe(true);
        expect(hasMatch(ui, /today/)).toBe(false);
    });

    it('stock: only in_stock says "In stock"; anything else sends the shopper to the site', () => {
        for (const availability of ['unknown', 'out_of_stock'] as const) {
            const ui = setup(state({ offers: [offer({ availability })] }));
            expect(has(ui, 'Check stock on site')).toBe(true);
            expect(hasMatch(ui, /In stock/)).toBe(false);
        }
    });
});

describe('delivery cost not confirmed', () => {
    const unconfirmed = (over: Partial<ShoppingCardOffer> = {}) => offer({
        id: 'u1', title: 'Pricey shipping', deliveryMinor: null, totalMinor: null, totalComplete: false,
        impact: { kind: 'safe', remainingAfter: 90 }, ...over,
    });

    it('sits under the confirmed options as its own section with no limit badge and no impact claim', () => {
        const ui = setup(state({ unconfirmedDelivery: [unconfirmed()] }));
        expect(has(ui, 'Delivery cost not confirmed')).toBe(true);
        expect(allText(ui).filter((t) => /^Leaves/.test(t))).toHaveLength(1); // the lead only
        expect(ui.getAllByRole('link')).toHaveLength(2);
    });

    it('when they are ALL there is, they are the results: full-strength rows, no "nothing found" line', () => {
        for (const status of ['ok', 'partial', 'empty'] as const) {
            const ui = setup(state({ status, offers: [], unconfirmedDelivery: [unconfirmed(), unconfirmed({ id: 'u2', title: 'Second' })] }));
            expect(ui.getAllByRole('link')).toHaveLength(2);
            expect(has(ui, 'Pricey shipping')).toBe(true);
            expect(has(ui, '£45.99')).toBe(true);
            expect(hasMatch(ui, /couldn't confirm/i)).toBe(false);
            expect(hasMatch(ui, /Delivery not confirmed/)).toBe(true);
            // Refine is a quiet link here, not the primary action of an empty state.
            fireEvent.press(ui.getByRole('button', { name: 'Refine search' }));
            expect(ui.onRefineSearch).toHaveBeenCalledTimes(1);
        }
    });

    it('never shows a total, a limit badge, an impact claim or "free" for an unknown delivery', () => {
        const ui = setup(state({ offers: [], unconfirmedDelivery: [unconfirmed({ feesMinor: 0 })] }));
        const text = sectionText(ui).join(' | ');
        expect(text).not.toMatch(/Total|limit|Leaves|Tight|Save up|Free delivery|\bsafe\b|afford|Fits your budget/i);
        expect(text).toMatch(/Delivery not confirmed/);
    });

    it('its row label states price, delivery state, stock and retailer', () => {
        const ui = setup(state({ offers: [], unconfirmedDelivery: [unconfirmed()] }));
        expect(stripIsolates(ui.getByRole('link').props.accessibilityLabel)).toBe(
            'Pricey shipping, £45.99, Delivery not confirmed, In stock, View at Currys',
        );
    });

    it('a long product and retailer name wrap: no line is truncated', () => {
        const long = 'Sony WH-CH520 Wireless Bluetooth On-Ear Headphones with Microphone, up to 50 Hours Battery, Black';
        const ui = setup(state({ offers: [offer({ title: long, merchant: 'The Very Long Retailer Name Ltd', deliveryMinor: 399, totalMinor: 4998 })] }));
        const row = ui.getByRole('link');
        const truncated = row.findAll((n: { props: Record<string, unknown> }) => n.props.numberOfLines !== undefined);
        expect(truncated).toHaveLength(0);
        expect(has(ui, long)).toBe(true);
        expect(hasMatch(ui, /with £3\.99 delivery/)).toBe(true);
        expect(has(ui, '£49.98')).toBe(true);
    });
});

describe('loading', () => {
    it('keeps the financial answer, shows quiet progress, and no products or prices', () => {
        const ui = setup(state({ status: 'loading', offers: [], request: null }));
        expect(hasMatch(ui, /afford_yes_headline/)).toBe(true);
        expect(has(ui, 'Searching shops')).toBe(true);
        expect(has(ui, 'Options we found')).toBe(false); // nothing is found yet
        expect(ui.queryAllByRole('link')).toHaveLength(0);
        expect(hasMatch(ui, /£\s?0/)).toBe(false);
    });

    it('does not offer Refine search while searching', () => {
        const ui = setup(state({ status: 'loading', offers: [] }));
        expect(has(ui, 'Refine search')).toBe(false);
    });
});

describe('empty', () => {
    it('names the real cap, offers Refine search as the one action, and never says it does not exist', () => {
        const ui = setup(state({ status: 'empty', offers: [] }));
        expect(has(ui, "We couldn't confirm an option under £50.")).toBe(true);
        fireEvent.press(ui.getByRole('button', { name: 'Refine search' }));
        expect(ui.onRefineSearch).toHaveBeenCalledTimes(1);
        expect(hasMatch(ui, /doesn't exist|no such|not exist/i)).toBe(false);
    });

    it('says "up to" for an inclusive cap and falls back without a cap', () => {
        expect(has(setup(state({ status: 'empty', offers: [], request: { ...REQUEST, priceMax: { minor: 5000, inclusive: true } } })), "We couldn't confirm an option up to £50.")).toBe(true);
        expect(has(setup(state({ status: 'empty', offers: [], request: { ...REQUEST, priceMax: null } })), "We couldn't confirm an option that matches.")).toBe(true);
    });

    it('has no button when no refine handler exists', () => {
        const ui = setup(state({ status: 'empty', offers: [] }), { refine: false });
        expect(ui.queryAllByRole('button')).toHaveLength(0);
    });
});

describe('error and rate limit', () => {
    it('error offers Try again', () => {
        const ui = setup(state({ status: 'error', offers: [] }));
        expect(has(ui, "Couldn't search shops right now.")).toBe(true);
        fireEvent.press(ui.getByRole('button', { name: 'Try again' }));
        expect(ui.onRetrySearch).toHaveBeenCalledTimes(1);
        expect(has(ui, 'Refine search')).toBe(false);
    });

    it('offline says so, spends nothing, and offers Try again', () => {
        const ui = setup(state({ status: 'offline', offers: [] }));
        expect(has(ui, "You're offline. Connect to search shops.")).toBe(true);
        fireEvent.press(ui.getByRole('button', { name: 'Try again' }));
        expect(ui.onRetrySearch).toHaveBeenCalledTimes(1);
        expect(has(ui, 'Refine search')).toBe(false);
    });

    it('rate limited says so and has no button', () => {
        const ui = setup(state({ status: 'rate_limited', offers: [] }));
        expect(has(ui, "You've used today's shop searches. Try again tomorrow.")).toBe(true);
        expect(ui.queryAllByRole('button')).toHaveLength(0);
    });
});

describe('no section', () => {
    it.each([['unsupported_market'], ['disabled']] as const)('%s renders nothing for the section', (status) => {
        const ui = setup(state({ status, offers: [] }));
        expect(has(ui, 'Options we found')).toBe(false);
        expect(ui.queryAllByRole('link')).toHaveLength(0);
    });

    it.each([
        ['unsupported_market', "Shop search isn't available in your country yet."],
        ['disabled', "Shop search isn't available right now."],
    ] as const)('%s is a plain line, no button, when the caller asks to explain it (the tapped verdict card)', (status, line) => {
        const ui = render(<ShoppingResults shopping={state({ status, offers: [] })} onOfferPress={jest.fn()} onRefineSearch={jest.fn()} onRetrySearch={jest.fn()} explainUnavailable />);
        expect(has(ui, line)).toBe(true);
        expect(ui.queryAllByRole('button')).toHaveLength(0);
        expect(ui.queryAllByRole('link')).toHaveLength(0);
        expect(has(ui, 'Options we found')).toBe(false);
    });

    it('no shopping prop renders nothing for the section', () => {
        expect(has(setup(undefined), 'Options we found')).toBe(false);
    });
});

describe('refine search with results', () => {
    it('is a quiet link under the offers when a handler exists', () => {
        const ui = setup(state());
        fireEvent.press(ui.getByRole('button', { name: 'Refine search' }));
        expect(ui.onRefineSearch).toHaveBeenCalledTimes(1);
    });
});

describe('affiliate disclosure', () => {
    it('shows only when a rendered offer has an affiliate link', () => {
        expect(has(setup(state()), 'We may earn a commission.')).toBe(false);
        expect(has(setup(state({ offers: [offer({ affiliateUrl: 'https://aff.example/x' })] })), 'We may earn a commission.')).toBe(true);
    });
});

describe('i18n', () => {
    it('every new source is translated in all 7 languages and keeps its tokens', () => {
        for (const lang of SUPPORTED_LANGUAGE_CODES.filter((l) => l !== 'en')) {
            const table = getAutoTranslations(lang);
            for (const src of PRODUCT_OFFERS_UI_STRINGS) {
                const out = PRODUCT_OFFERS_TRANSLATIONS[lang]?.[src];
                expect({ lang, src, ok: typeof out === 'string' && out.trim().length > 0 }).toEqual({ lang, src, ok: true });
                expect(table[src]).toBe(out);
                const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
                expect({ lang, src, tokens: tokens(out as string) }).toEqual({ lang, src, tokens: tokens(src) });
            }
        }
    });

    it('translations declared match the UI list exactly', () => {
        for (const lang of SUPPORTED_LANGUAGE_CODES.filter((l) => l !== 'en')) {
            expect(Object.keys(PRODUCT_OFFERS_TRANSLATIONS[lang] ?? {}).sort()).toEqual([...PRODUCT_OFFERS_UI_STRINGS].sort());
        }
    });

    it('renders translated sentences with the amount filled in (German)', () => {
        setActiveTranslationLanguage('de');
        const ui = setup(state({ offers: [offer({ deliveryMinor: 399, totalMinor: 4998, impact: { kind: 'tight', remainingAfter: 12 } })] }));
        expect(hasMatch(ui, /^Knapp: es bleiben dir .*£12\.00/)).toBe(true);
        expect(hasMatch(ui, /—/)).toBe(false);
        expect(hasMatch(ui, /mit £3\.99 Lieferung/)).toBe(true);
        expect(has(ui, 'Preise heute gefunden')).toBe(true);
        expect(hasMatch(ui, /Leaves|delivery/)).toBe(false);
    });

    it('Arabic renders with the amount isolated left-to-right', () => {
        setActiveTranslationLanguage('ar');
        const ui = setup(state());
        const raw = JSON.stringify(ui.toJSON());
        expect(raw).toContain('\u2066'); // LRI around each amount
    });
});

describe('a known delivery price on an incomplete total (a fee is unconfirmed)', () => {
    // £40 item + £3.99 delivery, but a mandatory fee is unconfirmed: the total is not final.
    const partial = (over: Partial<ShoppingCardOffer> = {}) => offer({
        id: 'p1', title: 'Fee unknown', itemPriceMinor: 4000, deliveryMinor: 399, feesMinor: 0,
        totalMinor: 4399, totalComplete: false, impact: { kind: 'safe', remainingAfter: 90 }, ...over,
    });

    it('shows no impact line and no limit chip, and says the total is not confirmed', () => {
        const ui = setup(state({ offers: [], unconfirmedDelivery: [partial()] }));
        expect(hasMatch(ui, /\+£3\.99 delivery · Total not confirmed/)).toBe(true);
        expect(hasMatch(ui, /Leaves|Tight|Save up first|Within your/)).toBe(false);
        expect(hasMatch(ui, /^Total £/)).toBe(false);
    });

    it('is not grouped under "Delivery cost not confirmed" while it shows a delivery price', () => {
        const ui = setup(state({ unconfirmedDelivery: [partial()] }));
        expect(has(ui, 'Total cost not confirmed')).toBe(true);
        expect(has(ui, 'Delivery cost not confirmed')).toBe(false);
        expect(allText(ui).filter((t) => /^Leaves/.test(t))).toHaveLength(1); // the confirmed lead only
    });

    it('keeps the delivery heading when no delivery in the group is known', () => {
        const ui = setup(state({ unconfirmedDelivery: [partial({ deliveryMinor: null, totalMinor: null })] }));
        expect(has(ui, 'Delivery cost not confirmed')).toBe(true);
        expect(has(ui, 'Total cost not confirmed')).toBe(false);
    });

    it('the screen-reader label does not read out a leaves-you figure either', () => {
        const ui = setup(state({ offers: [], unconfirmedDelivery: [partial()] }));
        const label = stripIsolates(ui.getByRole('link').props.accessibilityLabel);
        expect(label).toContain('Total not confirmed');
        expect(label).not.toMatch(/Leaves|Tight/);
    });
});

describe('impact wording follows the verdict window, not payday', () => {
    it('a weekend verdict says "for the weekend"', () => {
        const ui = setup(state({ offers: [offer({ impact: { kind: 'safe', remainingAfter: 20, scope: 'weekend' } })] }));
        expect(has(ui, 'Leaves £20.00 for the weekend')).toBe(true);
        expect(hasMatch(ui, /payday/)).toBe(false);
    });

    it('a date or no-price verdict says "of this budget"', () => {
        const ui = setup(state({ offers: [offer({ impact: { kind: 'safe', remainingAfter: 20, scope: 'budget' } })] }));
        expect(has(ui, 'Leaves £20.00 of this budget')).toBe(true);
        expect(hasMatch(ui, /payday/)).toBe(false);
    });

    it('payday (or no scope, the legacy card) keeps "until payday"', () => {
        for (const scope of ['payday', undefined] as const) {
            const ui = setup(state({ offers: [offer({ impact: { kind: 'safe', remainingAfter: 20, scope } })] }));
            expect(has(ui, 'Leaves £20.00 to spend until payday')).toBe(true);
        }
    });

    it('is translated (German weekend)', () => {
        setActiveTranslationLanguage('de');
        const ui = setup(state({ offers: [offer({ impact: { kind: 'safe', remainingAfter: 20, scope: 'weekend' } })] }));
        expect(hasMatch(ui, /^Es bleiben dir .*20.* für das Wochenende$/)).toBe(true);
        expect(hasMatch(ui, /Leaves/)).toBe(false);
    });
});

describe('the search in progress', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('moves through its stages, forward only, and says when it is slow', () => {
        const ui = setup(state({ status: 'loading', offers: [] }));
        expect(has(ui, 'Searching shops')).toBe(true);
        act(() => { jest.advanceTimersByTime(2000); });
        expect(has(ui, 'Reading prices and delivery')).toBe(true);
        act(() => { jest.advanceTimersByTime(2200); });
        expect(has(ui, 'Working out what each one leaves you')).toBe(true);
        act(() => { jest.advanceTimersByTime(7800); });
        expect(has(ui, 'Still looking. Some shops are slow.')).toBe(true);
        expect(has(ui, 'Searching shops')).toBe(false);
    });

    it('names what it is looking for while it searches', () => {
        const ui = setup(state({ status: 'loading', offers: [] }));
        expect(has(ui, 'Wireless headphones · under £50 · New only')).toBe(true);
    });

    it('holds a very fast reply back so the search never flashes past', () => {
        const props = { onOfferPress: jest.fn() };
        const ui = render(<ShoppingResults {...props} shopping={state({ status: 'loading', offers: [] })} />);
        ui.rerender(<ShoppingResults {...props} shopping={state()} />);
        expect(ui.queryByTestId('shopping-searching')).toBeTruthy();
        expect(ui.queryAllByRole('link')).toHaveLength(0);
        act(() => { jest.advanceTimersByTime(900); });
        expect(ui.queryByTestId('shopping-searching')).toBeNull();
        expect(ui.getAllByRole('link')).toHaveLength(1);
    });

    it('a card opened after the search shows its results at once', () => {
        const ui = render(<ShoppingResults onOfferPress={jest.fn()} shopping={state()} />);
        expect(ui.queryByTestId('shopping-searching')).toBeNull();
        expect(ui.getAllByRole('link')).toHaveLength(1);
    });
});
