import { SHOPPING_TRANSLATIONS } from '../constants/i18n/shoppingStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

// Shopping-list copy the redesigned first-use flow depends on.
const estimateFlowCopy = [
    'Build one with Atlas',
    'Estimate prices with Atlas',
    'Estimate missing prices with Atlas',
    'Price each',
    'Up to {amount} left',
    'Estimated cost {amount}',
    'Paid {amount}',
    'Bought {paid} · still to buy {pending}',
    '1 item has no price yet, so the total is not complete.',
    '{count} items have no price yet, so the total is not complete.',
    'What you plan to spend. It doesn’t move any money.',
    'Adds: {items}',
    'One item per line or comma. Prices are optional.',
    '{count} × {price} each',
    'No price',
    'Paid for all {count}',
    '{count} × {price} = {total}',
    'No price yet, so it won’t count in the total.',
    'This Atlas suggestion is out of date. Your latest saved list is shown below.',
    'This Atlas suggestion could not be applied. Your saved list is shown below.',
    'This Atlas suggestion could not be opened. Your saved list is shown below.',
    'This Atlas suggestion uses a different currency from your list. Your saved list is shown below.',
    'This Atlas suggestion has too many items: a list holds up to 100, including the {count} you have already bought. Your saved list is shown below.',
    'Get a fresh plan from Atlas',
    'Review as a new list',
] as const;

it.each(SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en'))('localises the estimate flow in %s', code => {
    for (const source of estimateFlowCopy) {
        expect(SHOPPING_TRANSLATIONS[code]?.[source]).toBeTruthy();
        // fillTokens can only fill a token the translation kept.
        for (const token of source.match(/\{\w+\}/g) ?? []) expect(SHOPPING_TRANSLATIONS[code]?.[source]).toContain(token);
    }
});
