// "Buy my girlfriend a new bag" is about the bag. Reading "girlfriend" as the item
// sent the shop search looking for girlfriends (device test, 5 Nov 2026).

import { extractPurchase } from '../supabase/functions/_shared/purchaseCheck';

const item = (text: string) => extractPurchase(text, 'GBP', '2026-11-05')?.item ?? null;

describe('who a purchase is for is not the item', () => {
    it.each([
        ['I want to buy my girlfriend a new bag', 'bag'],
        ['can I buy my mum some flowers', 'flowers'],
        ['should I get her a watch', 'watch'],
        ['can I afford to buy my son a new bike', 'bike'],
        ["can I buy my girlfriend's birthday present", 'birthday present'],
        ['can I buy me a coffee', 'coffee'],
    ])('%s', (text, expected) => {
        expect(item(text)).toBe(expected);
    });

    it('still reads a purchase that names the person after the item', () => {
        expect(item('can I buy a new bag for my girlfriend')).toBe('bag');
    });

    it('keeps a price limit out of the item', () => {
        expect(item('can I afford headphones up to £70')).toBe('headphones');
    });

    it('leaves words alone when no item follows', () => {
        expect(item('can I afford a baby monitor')).toBe('baby monitor');
        expect(item('can I buy my friend')).toBe('friend');
    });
});
