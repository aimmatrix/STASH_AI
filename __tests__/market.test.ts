/**
 * lib/market.ts — the market table. scripts/metrics/uk_activation_week1.sql
 * must classify the same way.
 */
import { UK_TIMEZONES, isUkTimezone, marketFor } from '../lib/market';

it('lists exactly the five UK timezones', () => {
    expect([...UK_TIMEZONES].sort()).toEqual(
        ['Europe/Belfast', 'Europe/Guernsey', 'Europe/Isle_of_Man', 'Europe/Jersey', 'Europe/London'],
    );
});

it.each([
    ['Europe/London', true],
    ['Europe/Isle_of_Man', true],
    ['Europe/Dublin', false],
    ['europe/london', false],
    [null, false],
    [undefined, false],
    ['', false],
])('isUkTimezone(%p) → %p', (tz, expected) => {
    expect(isUkTimezone(tz)).toBe(expected);
});

it.each([
    // A known timezone decides, whatever the region or currency say.
    [{ timezone: 'Europe/London', regionCode: 'US', currencyCode: 'USD' }, 'uk'],
    [{ timezone: 'Europe/Jersey' }, 'uk'],
    [{ timezone: 'Europe/Guernsey' }, 'uk'],
    [{ timezone: 'Europe/Belfast' }, 'uk'],
    [{ timezone: 'Europe/Isle_of_Man' }, 'uk'],
    [{ timezone: 'Europe/Dublin', regionCode: 'GB', currencyCode: 'GBP' }, 'other'],
    [{ timezone: 'America/New_York' }, 'other'],
    // No timezone: region decides.
    [{ timezone: null, regionCode: 'GB' }, 'uk'],
    [{ timezone: null, regionCode: 'gb' }, 'uk'],
    [{ timezone: null, regionCode: 'IE', currencyCode: 'GBP' }, 'other'],
    // Neither: only a non-GBP currency says anything.
    [{ timezone: null, regionCode: null, currencyCode: 'EUR' }, 'other'],
    [{ timezone: null, regionCode: null, currencyCode: 'GBP' }, 'unknown'],
    [{ timezone: null, regionCode: null, currencyCode: null }, 'unknown'],
    [{}, 'unknown'],
    // Blank strings count as missing.
    [{ timezone: '  ', regionCode: '', currencyCode: 'GBP' }, 'unknown'],
    [{ timezone: '', regionCode: 'GB' }, 'uk'],
])('marketFor(%j) → %s', (input, expected) => {
    expect(marketFor(input)).toBe(expected);
});
