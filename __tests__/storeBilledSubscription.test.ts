/**
 * __tests__/storeBilledSubscription.test.ts
 *
 * Subscriptions billed through a store ("APPLE.COM/BILL") are asked "Which app
 * is this?". Guards: which labels count as a bare store; that naming one keeps
 * the bank's label in `name` (for "via Apple" and statement matching); and that
 * the duplicate check compares the app the user named, never the store.
 */
import { detectDuplicateSubscriptions, collectImportDuplicates } from '../lib/duplicateSubscriptions';
import {
    billedVia,
    nameColumnForRename,
    serviceLabel,
    storeBillerFor,
    storeBillerToName,
} from '../lib/storeBilledSubscription';

describe('storeBillerFor', () => {
    it.each([
        ['APPLE.COM/BILL', 'Apple'],
        ['Apple.com/bill 0800 107 6285', 'Apple'],
        ['APPLE.COM/BILL ITUNES.COM', 'Apple'],
        ['Apple', 'Apple'],
        ['apple services', 'Apple'],
        ['ITUNES.COM/BILL', 'Apple'],
        ['App Store', 'Apple'],
        ['Google Play', 'Google Play'],
        ['GOOGLE *Google Play', 'Google Play'],
        ['GOOGLE*', 'Google Play'],
        ['PayPal', 'PayPal'],
        ['PAYPAL EUROPE', 'PayPal'],
    ])('%s → %s', (label, biller) => {
        expect(storeBillerFor(label)).toBe(biller);
    });

    it.each([
        'Apple Music',
        'Apple TV+',
        'Apple One',
        'iCloud+',
        'GOOGLE *YouTube',
        'Google One',
        'PAYPAL *SPOTIFY',
        'Spotify',
        'Netflix',
        '',
    ])('%s is already named', label => {
        expect(storeBillerFor(label)).toBeNull();
    });

    it('handles null and undefined', () => {
        expect(storeBillerFor(null)).toBeNull();
        expect(storeBillerFor(undefined)).toBeNull();
    });
});

describe('asking, and showing "via"', () => {
    it('asks about a row known only as the store', () => {
        expect(storeBillerToName({ merchant: 'APPLE.COM/BILL', name: 'APPLE.COM/BILL' })).toBe('Apple');
        // Older writers only filled `name`.
        expect(storeBillerToName({ merchant: '', name: 'Apple' })).toBe('Apple');
        expect(billedVia({ merchant: 'Apple', name: 'Apple' })).toBeNull();
    });

    it('stops asking once named, and says which store bills it', () => {
        const named = { merchant: 'iCloud+', name: 'APPLE.COM/BILL' };
        expect(storeBillerToName(named)).toBeNull();
        expect(billedVia(named)).toBe('Apple');
    });

    it('leaves ordinary rows alone', () => {
        expect(storeBillerToName({ merchant: 'Netflix', name: 'Netflix' })).toBeNull();
        expect(billedVia({ merchant: 'Netflix', name: 'Netflix' })).toBeNull();
        expect(storeBillerToName(null)).toBeNull();
    });
});

describe('nameColumnForRename', () => {
    it('keeps the bank label when a store-billed row is named', () => {
        expect(nameColumnForRename({ merchant: 'APPLE.COM/BILL', name: 'APPLE.COM/BILL' }, 'iCloud+')).toBe('APPLE.COM/BILL');
        expect(nameColumnForRename({ merchant: '', name: 'Apple' }, 'Apple Music')).toBe('Apple');
    });

    it('keeps it through a second rename', () => {
        expect(nameColumnForRename({ merchant: 'iCloud+', name: 'Apple' }, 'iCloud+ 2TB')).toBe('Apple');
    });

    it('follows merchant for ordinary rows and when renamed back to the store', () => {
        expect(nameColumnForRename({ merchant: 'Netflix', name: 'Netflix' }, 'Netflix Premium')).toBe('Netflix Premium');
        expect(nameColumnForRename({ merchant: 'iCloud+', name: 'Apple' }, 'Apple')).toBe('Apple');
        expect(nameColumnForRename(undefined, ' Spotify ')).toBe('Spotify');
    });
});

describe('duplicate check compares the app, not the store', () => {
    it('does not call four different Apple subscriptions one service paid four times', () => {
        expect(
            detectDuplicateSubscriptions([
                { merchant: 'Apple', amount: 2.99, frequency: 'monthly' },
                { merchant: 'Apple', amount: 2.99, frequency: 'monthly' },
                { merchant: 'APPLE.COM/BILL', amount: 2.99, frequency: 'monthly' },
            ]),
        ).toEqual([]);
    });

    it('does not flag a statement row merged from several Apple charges', () => {
        expect(collectImportDuplicates([{ name: 'Apple', amount: 4.99, duplicateCount: 3 }])).toEqual([]);
    });

    it('catches the same app paid through Apple and directly', () => {
        const dups = detectDuplicateSubscriptions([
            { name: 'Apple', merchant: 'Spotify', amount: 11.99, frequency: 'monthly' },
            { name: 'Spotify', merchant: 'Spotify', amount: 11.99, frequency: 'monthly' },
        ]);
        expect(dups).toHaveLength(1);
        expect(dups[0].service).toBe('Spotify');
        expect(dups[0].count).toBe(2);
    });

    it('serviceLabel prefers the named app and is empty for a bare store', () => {
        expect(serviceLabel({ name: 'Apple', merchant: 'iCloud+' })).toBe('iCloud+');
        expect(serviceLabel({ name: 'Netflix' })).toBe('Netflix');
        expect(serviceLabel({ name: 'Apple', merchant: 'Apple' })).toBe('');
    });
});
