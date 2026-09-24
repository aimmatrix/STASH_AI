/**
 * supabase/functions/_shared/clientIp.ts: the free-scan per-IP cap reads the
 * address Cloudflare vouches for, never a caller-supplied first XFF hop, and
 * stores only a salted hash of it.
 */
import { webcrypto } from 'crypto';
import { clientIpFrom, deriveIpSalt, hashIpForRateLimit, rateLimitKeyForIp } from '../supabase/functions/_shared/clientIp';

beforeAll(() => {
    if (!(globalThis as { crypto?: { subtle?: unknown } }).crypto?.subtle) {
        Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
    }
});

const h = (init: Record<string, string>) => new Headers(init);

describe('clientIpFrom', () => {
    it('prefers cf-connecting-ip over everything else', () => {
        expect(clientIpFrom(h({ 'cf-connecting-ip': '203.0.113.9', 'x-real-ip': '198.51.100.1', 'x-forwarded-for': '1.1.1.1, 2.2.2.2' })))
            .toBe('203.0.113.9');
    });

    it('then a single x-real-ip', () => {
        expect(clientIpFrom(h({ 'x-real-ip': '198.51.100.1', 'x-forwarded-for': '1.1.1.1' }))).toBe('198.51.100.1');
        expect(clientIpFrom(h({ 'x-real-ip': '198.51.100.1, 9.9.9.9', 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('2.2.2.2');
    });

    it('then the LAST x-forwarded-for hop, never the caller-controlled first one', () => {
        expect(clientIpFrom(h({ 'x-forwarded-for': 'spoofed, 10.0.0.1 , 192.0.2.44' }))).toBe('192.0.2.44');
    });

    it('is null with no header', () => {
        expect(clientIpFrom(h({}))).toBeNull();
        expect(clientIpFrom(h({ 'x-forwarded-for': ' , ' }))).toBeNull();
    });
});

describe('rateLimitKeyForIp', () => {
    it('keeps IPv4 as it is', () => {
        expect(rateLimitKeyForIp('203.0.113.9')).toBe('203.0.113.9');
        expect(rateLimitKeyForIp(' 203.0.113.9 ')).toBe('203.0.113.9');
    });

    it('folds every address in one IPv6 /64 into one key', () => {
        const a = rateLimitKeyForIp('2001:db8:1234:5678:aaaa:bbbb:cccc:dddd');
        expect(a).toBe('2001:db8:1234:5678::/64');
        expect(rateLimitKeyForIp('2001:0db8:1234:5678::1')).toBe(a);
        expect(rateLimitKeyForIp('2001:DB8:1234:5678:0:0:0:ffff')).toBe(a);
        expect(rateLimitKeyForIp('[2001:db8:1234:5678::2]')).toBe(a);
        expect(rateLimitKeyForIp('2001:db8:1234:5678::3%en0')).toBe(a);
        expect(rateLimitKeyForIp('2001:db8:1234:5679::1')).not.toBe(a);
        expect(rateLimitKeyForIp('2001:db8::1')).toBe('2001:db8:0:0::/64');
        expect(rateLimitKeyForIp('::1')).toBe('0:0:0:0::/64');
    });

    it('reads an IPv4-mapped IPv6 address as the IPv4 address', () => {
        expect(rateLimitKeyForIp('::ffff:203.0.113.9')).toBe('203.0.113.9');
        expect(rateLimitKeyForIp('0:0:0:0:0:ffff:203.0.113.9')).toBe('203.0.113.9');
    });

    it('returns anything unparseable as given, lower-cased', () => {
        expect(rateLimitKeyForIp('unknown')).toBe('unknown');
        expect(rateLimitKeyForIp('1::2::3')).toBe('1::2::3');
        expect(rateLimitKeyForIp('zz:1:2:3:4:5:6:7')).toBe('zz:1:2:3:4:5:6:7');
        expect(rateLimitKeyForIp('1:2:3:4:5:6:7')).toBe('1:2:3:4:5:6:7');
    });
});

describe('hashIpForRateLimit', () => {
    it('is stable, salted and never contains the address', async () => {
        const a = await hashIpForRateLimit('203.0.113.9', 'salt-1');
        expect(a).toMatch(/^[0-9a-f]{32}$/);
        expect(await hashIpForRateLimit('203.0.113.9', 'salt-1')).toBe(a);
        expect(await hashIpForRateLimit('203.0.113.9', 'salt-2')).not.toBe(a);
        expect(await hashIpForRateLimit('203.0.113.10', 'salt-1')).not.toBe(a);
        expect(a).not.toContain('203');
    });

    it('derives the salt from the service key when no explicit one is set, never a constant', async () => {
        expect(await deriveIpSalt('explicit', 'svc')).toBe('explicit');
        const one = await deriveIpSalt(undefined, 'svc-a');
        expect(one).toMatch(/^[0-9a-f]{64}$/);
        expect(await deriveIpSalt('', 'svc-b')).not.toBe(one);
    });
});
