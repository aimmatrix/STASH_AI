import { installationIdIsValid, observedClientIp, promoSignalHash } from './creatorPromoRisk.ts';
const assert = {
  equal(actual: unknown, expected: unknown) { if (!Object.is(actual, expected)) throw new Error(`Expected ${expected}, got ${actual}`); },
  notEqual(actual: unknown, other: unknown) { if (Object.is(actual, other)) throw new Error('Values unexpectedly match'); },
  match(actual: string, pattern: RegExp) { if (!pattern.test(actual)) throw new Error('Unexpected hash format'); },
};
Deno.test('only random v4 installation IDs are accepted', () => {
  assert.equal(installationIdIsValid('00000000-0000-4000-8000-000000000001'), true);
  for (const input of [null, 123, 'screen:1170x2532-en-GB', '00000000-0000-1000-8000-000000000001']) assert.equal(installationIdIsValid(input), false);
});
Deno.test('proxy address parsing never accepts forwarding chains or malformed IPs', () => {
  assert.equal(observedClientIp(new Headers({ 'x-forwarded-for': '1.2.3.4' })), null);
  for (const ip of ['1.2.3.4, 5.6.7.8', '999.2.3.4', 'localhost', '1.2.3.04', 'fe80::1%lo0']) assert.equal(observedClientIp(new Headers({ 'x-real-ip': ip })), null);
  assert.equal(observedClientIp(new Headers({ 'x-real-ip': '192.0.2.1' })), '192.0.2.1');
  assert.equal(observedClientIp(new Headers({ 'x-real-ip': '2001:0db8::1' })), '2001:db8::1');
});
Deno.test('HMAC evidence is deterministic, domain-separated and secret-dependent', async () => {
  const secret = 'test-secret-not-used-in-production-1234';
  const email = await promoSignalHash('email', 'test@example.test', secret);
  assert.match(email, /^[0-9a-f]{64}$/);
  assert.equal(email, await promoSignalHash('email', 'test@example.test', secret));
  assert.notEqual(email, await promoSignalHash('installation', 'test@example.test', secret));
  assert.notEqual(email, await promoSignalHash('email', 'test@example.test', secret + '!'));
});
