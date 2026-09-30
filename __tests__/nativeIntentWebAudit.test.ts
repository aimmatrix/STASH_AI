import { redirectSystemPath } from '../app/+native-intent';

// app/(tabs)/audit.tsx already owns the in-app /audit route, so the universal
// link the website QR and emails carry (https://stashai.co.uk/audit/<CODE>) is
// rewritten to the code route, app/web-audit/[code].tsx. The Audit tab and every
// other link kind must be untouched.
const CODE = 'ABCDE23456';

describe('redirectSystemPath: /audit/<CODE> -> /web-audit/<CODE>', () => {
    it.each([
        [`https://stashai.co.uk/audit/${CODE}`, `https://stashai.co.uk/web-audit/${CODE}`],
        [`https://www.stashai.co.uk/audit/${CODE}`, `https://www.stashai.co.uk/web-audit/${CODE}`],
        [`https://stashai.co.uk/audit/${CODE}/`, `https://stashai.co.uk/web-audit/${CODE}`],
        // Query and fragment are dropped: a fragment would glue itself to the code.
        [`https://stashai.co.uk/audit/${CODE}?utm_source=qr`, `https://stashai.co.uk/web-audit/${CODE}`],
        [`https://stashai.co.uk/audit/${CODE}#top`, `https://stashai.co.uk/web-audit/${CODE}`],
        [`https://stashai.co.uk/audit/${CODE}/?a=1#b`, `https://stashai.co.uk/web-audit/${CODE}`],
        // The dashed display form and lower case are passed on; the route normalises.
        ['https://stashai.co.uk/audit/ABCDE-23456', 'https://stashai.co.uk/web-audit/ABCDE-23456'],
        ['https://stashai.co.uk/audit/abcde23456', 'https://stashai.co.uk/web-audit/abcde23456'],
        // A bare path (web, tests) maps the same way.
        [`/audit/${CODE}`, `/web-audit/${CODE}`],
        [`/audit/${CODE}?x=1`, `/web-audit/${CODE}`],
    ])('%s', (path, expected) => {
        expect(redirectSystemPath({ path, initial: true })).toBe(expected);
        expect(redirectSystemPath({ path, initial: false })).toBe(expected);
    });

    it.each([
        ['the Audit tab by path', '/audit'],
        ['the Audit tab by path, trailing slash', '/audit/'],
        ['the Audit tab by scheme', 'stashai://audit'],
        ['the web page', 'https://stashai.co.uk/audit'],
        ['the web page, trailing slash', 'https://stashai.co.uk/audit/'],
        ['the web page with a query', 'https://stashai.co.uk/audit?utm_source=x'],
        ['a deeper path under audit', `https://stashai.co.uk/audit/${CODE}/extra`],
        ['a scheme link under the wrong name', `stashai://audit/${CODE}`],
        ['the scheme link that already matches the route', `stashai://web-audit/${CODE}`],
        ['another host', `https://example.com/audit/${CODE}`],
        ['a look-alike host', `https://stashai.co.uk.evil.com/audit/${CODE}`],
        ['plain http', `http://stashai.co.uk/audit/${CODE}`],
        ['an invite link', 'https://stashai.co.uk/join/ABCDE23456?k=goal'],
        ['an add-friend link', 'stashai://add-friend/alice?ref=ABCD2345'],
        ['home', '/'],
        ['an audit-prefixed word', '/auditing/ABCDE23456'],
    ])('leaves %s alone', (_label, path) => {
        expect(redirectSystemPath({ path, initial: true })).toBe(path);
    });

    it('still strips the reset-password fragment (the rewrite did not displace it)', () => {
        expect(redirectSystemPath({
            path: 'https://stashai.co.uk/reset-password#access_token=a&type=recovery',
            initial: true,
        })).toBe('https://stashai.co.uk/reset-password');
    });
});
