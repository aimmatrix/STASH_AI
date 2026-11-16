// Security run S4.1: the passkey checks (lock/passkey.ts), driven by a software authenticator (test/helpers/softAuthenticator.ts) that
// makes real ES256 and RS256 responses with node:crypto. One passing case for each algorithm, and one failing case for every check.
import { describe, expect, it } from 'vitest';
import type { UserState } from '../src/types';
import { enrol, startEnrol, startVerify, verify, passkeysOf, type PasskeyOptions } from '../src/lock/passkey';
import { PASSKEY_CHALLENGE_TTL_MS, PASSKEYS_MAX, relyingParty, tempDomainProblem } from '../src/lock/config';
import { softAuthenticator, type Alg, type SoftAuthenticator } from './helpers/softAuthenticator';

const BASE = 'https://stash.test';
const ORIGIN = 'https://stash.test';
const RP = 'stash.test';
const OPTS: PasskeyOptions = { baseUrl: BASE, env: {} };
const T0 = new Date('2026-11-16T10:00:00Z');
const TOKEN = 'verify-token-aaaaaaaaaaaa';

const person = (userId = 'u_a'): UserState => ({ profile: { userId } } as unknown as UserState);

/** Adds the authenticator's passkey to `s` and returns it. */
function enrolled(s: UserState, auth: SoftAuthenticator, o: PasskeyOptions = OPTS, now = T0): void {
  const started = startEnrol(s, o, TOKEN, now);
  if (!started.ok) throw new Error(`startEnrol refused: ${started.why}`);
  const r = enrol(s, o, auth.create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: ORIGIN, userHandle: started.options.user.id }), TOKEN, now);
  if (!r.ok) throw new Error(`enrol refused: ${r.why}`);
}

/** Starts a check and returns the challenge. */
function challengeFor(s: UserState, now = T0, token = TOKEN): string {
  const started = startVerify(s, OPTS, token, now);
  if (!started.ok) throw new Error(`startVerify refused: ${started.why}`);
  return started.options.challenge;
}

describe.each<[string, Alg]>([['ES256', -7], ['RS256', -257]])('S4.1 passkey %s', (_name, alg) => {
  it('adds one and checks it (the passing case)', () => {
    const s = person();
    const auth = softAuthenticator(alg);
    const started = startEnrol(s, OPTS, TOKEN, T0);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.options.rp).toEqual({ id: RP, name: 'Stash' });
    expect(started.options.user.name).toBe('Stash');
    expect(started.options.user.displayName).toBe('Stash');
    expect(started.options.authenticatorSelection).toEqual({ userVerification: 'required', residentKey: 'preferred' });
    expect(started.options.attestation).toBe('none');
    expect(started.options.pubKeyCredParams.map((p) => p.alg)).toEqual([-7, -257]);
    expect(Buffer.from(started.options.challenge, 'base64url')).toHaveLength(32);
    const made = auth.create({ challenge: started.options.challenge, rpId: RP, origin: ORIGIN, userHandle: started.options.user.id });
    const added = enrol(s, OPTS, made, TOKEN, T0);
    expect(added).toEqual({ ok: true, credentialId: auth.credentialId });
    expect(passkeysOf(s)).toEqual([{ id: auth.credentialId, publicKey: made.publicKey, alg, signCount: 0, addedAt: T0.toISOString() }]);
    expect(s.passkey?.challenge).toBeUndefined();

    const ch = challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: true, credentialId: auth.credentialId });
  });

  it('a bad signature is refused', () => {
    const s = person();
    const auth = softAuthenticator(alg);
    enrolled(s, auth);
    const ch = challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }, { badSignature: true }), TOKEN, T0)).toEqual({ ok: false, why: 'signature' });
  });
});

describe('S4.1 passkey: every check refuses on its own', () => {
  const setup = (alg: Alg = -7, counter = 0) => {
    const s = person();
    const auth = softAuthenticator(alg, { counter });
    enrolled(s, auth);
    return { s, auth };
  };

  it('the user handle is 16 random bytes made for the person: never the user id', () => {
    const s = person('u_someone');
    enrolled(s, softAuthenticator());
    const h = Buffer.from(s.passkey!.userHandle, 'base64url');
    expect(h).toHaveLength(16);
    expect(s.passkey!.userHandle).not.toContain('u_someone');
    // The same person keeps one handle.
    const before = s.passkey!.userHandle;
    enrolled(s, softAuthenticator());
    expect(s.passkey!.userHandle).toBe(before);
  });

  it('wrong origin: refused when adding and when checking (and a cross-origin frame too)', () => {
    const s = person();
    const auth = softAuthenticator();
    const st = startEnrol(s, OPTS, TOKEN, T0);
    if (!st.ok) throw new Error('no start');
    const made = auth.create({ challenge: st.options.challenge, rpId: RP, origin: ORIGIN, userHandle: st.options.user.id }, { origin: 'https://stash.test.evil.example' });
    expect(enrol(s, OPTS, made, TOKEN, T0)).toEqual({ ok: false, why: 'origin' });
    expect(passkeysOf(s)).toHaveLength(0);

    const { s: s2, auth: a2 } = setup();
    for (const origin of ['http://stash.test', 'https://stash.test:8443', 'https://evil.example']) {
      const ch = challengeFor(s2);
      expect(verify(s2, OPTS, a2.get({ challenge: ch, rpId: RP, origin }), TOKEN, T0), origin).toEqual({ ok: false, why: 'origin' });
    }
    const ch = challengeFor(s2);
    expect(verify(s2, OPTS, a2.get({ challenge: ch, rpId: RP, origin: ORIGIN }, { crossOrigin: true }), TOKEN, T0)).toEqual({ ok: false, why: 'origin' });
  });

  it('wrong rp id: refused when adding and when checking', () => {
    const s = person();
    const auth = softAuthenticator();
    const st = startEnrol(s, OPTS, TOKEN, T0);
    if (!st.ok) throw new Error('no start');
    expect(enrol(s, OPTS, auth.create({ challenge: st.options.challenge, rpId: 'evil.example', origin: ORIGIN, userHandle: st.options.user.id }), TOKEN, T0))
      .toEqual({ ok: false, why: 'rp_id' });
    const { s: s2, auth: a2 } = setup();
    const ch = challengeFor(s2);
    expect(verify(s2, OPTS, a2.get({ challenge: ch, rpId: 'test', origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: false, why: 'rp_id' });
  });

  it('PASSKEY_RP_ID overrides the host', () => {
    expect(relyingParty('https://app.stash.test', { PASSKEY_RP_ID: 'stash.test' })).toEqual({ id: 'stash.test', origin: 'https://app.stash.test' });
    expect(relyingParty('https://app.stash.test', {})).toEqual({ id: 'app.stash.test', origin: 'https://app.stash.test' });
  });

  it('a reused challenge is refused (the same answer sent twice, and a challenge already used up)', () => {
    const { s, auth } = setup();
    const ch = challengeFor(s);
    const answer = auth.get({ challenge: ch, rpId: RP, origin: ORIGIN });
    expect(verify(s, OPTS, answer, TOKEN, T0).ok).toBe(true);
    expect(verify(s, OPTS, answer, TOKEN, T0)).toEqual({ ok: false, why: 'challenge' });
    // A failed check also uses the challenge up: the right answer after a wrong one needs a new challenge.
    const ch2 = challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: ch2, rpId: RP, origin: ORIGIN }, { badSignature: true }), TOKEN, T0).ok).toBe(false);
    expect(verify(s, OPTS, auth.get({ challenge: ch2, rpId: RP, origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: false, why: 'challenge' });
  });

  it('a challenge that was never issued, or issued for another link, or a different one, is refused', () => {
    const { s, auth } = setup();
    expect(verify(s, OPTS, auth.get({ challenge: 'A'.repeat(43), rpId: RP, origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: false, why: 'challenge' });
    const ch = challengeFor(s, T0, 'another-link-token-xxxx');
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: false, why: 'challenge' });
    challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: 'B'.repeat(43), rpId: RP, origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: false, why: 'challenge' });
  });

  it('an expired challenge is refused (just in time passes, just after does not)', () => {
    const { s, auth } = setup();
    let ch = challengeFor(s);
    const late = new Date(T0.getTime() + PASSKEY_CHALLENGE_TTL_MS + 1);
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, late)).toEqual({ ok: false, why: 'expired' });
    ch = challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, new Date(T0.getTime() + PASSKEY_CHALLENGE_TTL_MS)).ok).toBe(true);
  });

  it('user-verified unset is refused (and user-present unset), when adding and when checking', () => {
    for (const k of [{ uv: false, why: 'user_verified' }, { up: false, why: 'user_present' }] as const) {
      const s = person();
      const auth = softAuthenticator();
      const st = startEnrol(s, OPTS, TOKEN, T0);
      if (!st.ok) throw new Error('no start');
      expect(enrol(s, OPTS, auth.create({ challenge: st.options.challenge, rpId: RP, origin: ORIGIN, userHandle: st.options.user.id }, k), TOKEN, T0))
        .toEqual({ ok: false, why: k.why });
      const { s: s2, auth: a2 } = setup();
      const ch = challengeFor(s2);
      expect(verify(s2, OPTS, a2.get({ challenge: ch, rpId: RP, origin: ORIGIN }, k), TOKEN, T0)).toEqual({ ok: false, why: k.why });
    }
  });

  it('the wrong ceremony type is refused', () => {
    const { s, auth } = setup();
    const ch = challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }, { type: 'webauthn.create' }), TOKEN, T0)).toEqual({ ok: false, why: 'type' });
  });

  it('an algorithm not on the list is refused, and so is a key that is not the algorithm it claims', () => {
    for (const [keyAlg, reportAlg] of [[-7, -8], [-7, -35], [-7, -257], [-257, -7]] as const) {
      const s = person();
      const auth = softAuthenticator(keyAlg);
      const st = startEnrol(s, OPTS, TOKEN, T0);
      if (!st.ok) throw new Error('no start');
      expect(enrol(s, OPTS, auth.create({ challenge: st.options.challenge, rpId: RP, origin: ORIGIN, userHandle: st.options.user.id }, { reportAlg }), TOKEN, T0), `${keyAlg} as ${reportAlg}`)
        .toEqual({ ok: false, why: 'alg' });
      expect(passkeysOf(s)).toHaveLength(0);
    }
  });

  it('a public key that does not import as SPKI is refused', () => {
    const s = person();
    const auth = softAuthenticator();
    const st = startEnrol(s, OPTS, TOKEN, T0);
    if (!st.ok) throw new Error('no start');
    const made = auth.create({ challenge: st.options.challenge, rpId: RP, origin: ORIGIN, userHandle: st.options.user.id });
    expect(enrol(s, OPTS, { ...made, publicKey: Buffer.from('not a key at all').toString('base64url') }, TOKEN, T0)).toEqual({ ok: false, why: 'key' });
  });

  it('a credential id that is not the one in the authenticator data is refused', () => {
    const s = person();
    const auth = softAuthenticator();
    const st = startEnrol(s, OPTS, TOKEN, T0);
    if (!st.ok) throw new Error('no start');
    const made = auth.create({ challenge: st.options.challenge, rpId: RP, origin: ORIGIN, userHandle: st.options.user.id });
    expect(enrol(s, OPTS, { ...made, id: Buffer.alloc(32, 7).toString('base64url') }, TOKEN, T0)).toEqual({ ok: false, why: 'credential_id' });
  });

  it('a sign count going backwards is refused (both counting); a passkey that does not count (0) is fine', () => {
    const { s, auth } = setup(-7, 5);
    expect(passkeysOf(s)[0]!.signCount).toBe(5);
    let ch = challengeFor(s);
    expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, T0).ok).toBe(true); // 6
    expect(passkeysOf(s)[0]!.signCount).toBe(6);
    for (const n of [6, 3]) {
      ch = challengeFor(s);
      expect(verify(s, OPTS, auth.get({ challenge: ch, rpId: RP, origin: ORIGIN }, { signCount: n }), TOKEN, T0), `count ${n}`).toEqual({ ok: false, why: 'sign_count' });
    }
    expect(passkeysOf(s)[0]!.signCount).toBe(6);
    // A synced passkey always says 0: never refused for that.
    const { s: s0, auth: a0 } = setup(-7, 0);
    for (let i = 0; i < 3; i++) {
      ch = challengeFor(s0);
      expect(verify(s0, OPTS, a0.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, T0).ok).toBe(true);
    }
  });

  it("another person's credential id is refused (when checking, and when adding one already someone's)", () => {
    const { s: a } = setup();
    const { auth: bAuth } = setup();
    const ch = challengeFor(a);
    // B's passkey answering A's challenge: correctly signed, but not one of A's.
    expect(verify(a, OPTS, bAuth.get({ challenge: ch, rpId: RP, origin: ORIGIN }), TOKEN, T0)).toEqual({ ok: false, why: 'unknown_credential' });

    const c = person('u_c');
    const auth = softAuthenticator();
    const taken = { ...OPTS, takenElsewhere: (id: string) => id === auth.credentialId };
    const st = startEnrol(c, taken, TOKEN, T0);
    if (!st.ok) throw new Error('no start');
    expect(enrol(c, taken, auth.create({ challenge: st.options.challenge, rpId: RP, origin: ORIGIN, userHandle: st.options.user.id }), TOKEN, T0))
      .toEqual({ ok: false, why: 'credential_id' });
  });

  it('a user handle that is not the person\'s is refused', () => {
    const { s, auth } = setup();
    const ch = challengeFor(s);
    const answer = auth.get({ challenge: ch, rpId: RP, origin: ORIGIN });
    expect(verify(s, OPTS, { ...answer, userHandle: Buffer.alloc(16, 9).toString('base64url') }, TOKEN, T0)).toEqual({ ok: false, why: 'user_handle' });
  });

  it('malformed answers are refused and use the challenge up', () => {
    const { s } = setup();
    for (const bad of [null, 'x', {}, { id: '!!', authenticatorData: 'AA', clientDataJSON: 'AA', signature: 'AA' }, { id: 'AA', authenticatorData: 'AA', clientDataJSON: 'e30', signature: 'AA' }]) {
      challengeFor(s);
      expect(verify(s, OPTS, bad, TOKEN, T0).ok).toBe(false);
      expect(s.passkey?.challenge).toBeUndefined();
    }
  });

  it('checking needs a passkey: none, nothing to check against', () => {
    expect(startVerify(person(), OPTS, TOKEN, T0)).toEqual({ ok: false, why: 'no_credentials' });
  });

  it(`at most ${PASSKEYS_MAX} passkeys`, () => {
    const s = person();
    for (let i = 0; i < PASSKEYS_MAX; i++) enrolled(s, softAuthenticator(i % 2 ? -257 : -7));
    expect(passkeysOf(s)).toHaveLength(PASSKEYS_MAX);
    expect(startEnrol(s, OPTS, TOKEN, T0)).toEqual({ ok: false, why: 'too_many' });
    expect(s.passkey?.challenge).toBeUndefined();
  });
});

describe('S4.1 passkey: the web address', () => {
  it.each([
    ['http://stash.example.com', 'not_https'],
    ['https://stash-demo.up.railway.app', 'temporary_host'],
    ['https://localhost:4400', 'temporary_host'],
    ['http://localhost:4400', 'not_https'],
    ['https://127.0.0.1', 'temporary_host'],
    ['not a url', 'not_https'],
  ])('%s: adding a passkey is refused without PASSKEY_ALLOW_TEMP_DOMAIN=1', (baseUrl, why) => {
    expect(tempDomainProblem(baseUrl, {})).toBe(why);
    const s = person();
    expect(startEnrol(s, { baseUrl, env: {} }, TOKEN, T0)).toEqual({ ok: false, why: baseUrl === 'not a url' ? 'off' : 'temporary_domain' });
    expect(s.passkey).toBeUndefined();
  });

  it('the override lets the demo add one; anything but exactly 1 does not', () => {
    const demo = 'https://stash-demo.up.railway.app';
    expect(tempDomainProblem(demo, { PASSKEY_ALLOW_TEMP_DOMAIN: '1' })).toBeNull();
    for (const v of ['true', ' 1', '0', 'yes']) expect(tempDomainProblem(demo, { PASSKEY_ALLOW_TEMP_DOMAIN: v }), v).toBe('temporary_host');
    const s = person();
    const auth = softAuthenticator();
    const o = { baseUrl: demo, env: { PASSKEY_ALLOW_TEMP_DOMAIN: '1' } };
    const st = startEnrol(s, o, TOKEN, T0);
    expect(st.ok).toBe(true);
    if (!st.ok) return;
    expect(enrol(s, o, auth.create({ challenge: st.options.challenge, rpId: 'stash-demo.up.railway.app', origin: demo, userHandle: st.options.user.id }), TOKEN, T0).ok).toBe(true);
  });

  it('the address is checked again when the answer comes back (a challenge issued with the override does not add one without it)', () => {
    const demo = 'https://stash-demo.up.railway.app';
    const s = person();
    const auth = softAuthenticator();
    const st = startEnrol(s, { baseUrl: demo, env: { PASSKEY_ALLOW_TEMP_DOMAIN: '1' } }, TOKEN, T0);
    if (!st.ok) throw new Error('no start');
    const made = auth.create({ challenge: st.options.challenge, rpId: 'stash-demo.up.railway.app', origin: demo, userHandle: st.options.user.id });
    expect(enrol(s, { baseUrl: demo, env: {} }, made, TOKEN, T0)).toEqual({ ok: false, why: 'temporary_domain' });
    expect(passkeysOf(s)).toHaveLength(0);
  });
});
