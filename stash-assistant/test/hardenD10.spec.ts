// Hardening D10 (OPS-12, OPS-5): replay ids in their own table (one INSERT OR IGNORE, no cap that pushes old ids out, no rewrite of the
// sealed meta on every webhook); each person's thread kept to its last THREAD_KEEP messages each way without breaking undo, the typing
// bubble, a held sign-up message or the newest weekly review.
import { describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { createSqliteStore, loadSqlite } from '../src/store/sqlite';
import { createReplayGuard, MAX_SEEN_IDS, SEEN_ID_TTL_MS } from '../src/server/replayGuard';
import { THREAD_KEEP, recordInbound, recordOutbound, threadLength, trimThread } from '../src/transport/outbox';
import { isLastTurn, turnMark } from '../src/brain/lastThing';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Store } from '../src/types';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };

describe('D10 (OPS-12): replay ids in their own table', () => {
  it('a repeat is dropped, a new id is let in, and the sealed meta is never rewritten for it', () => {
    const store = createSqliteStore({ file: null, env: KEY, autoPrune: false });
    let t = 1_800_000_000_000;
    const guard = createReplayGuard(store, () => t);
    expect(guard.firstTime('twilio', 'SM1')).toBe(true);
    expect(guard.firstTime('twilio', 'SM1')).toBe(false);
    expect(guard.firstTime('loopmessage', 'SM1')).toBe(true); // another provider's id space
    expect(store.getMeta().seenWebhookIds).toBeUndefined();
    t += SEEN_ID_TTL_MS;
    expect(guard.firstTime('twilio', 'SM1')).toBe(true); // past its keeping time: new again
    store.close();
  });

  it(`no cap: after more than ${MAX_SEEN_IDS} ids in a day, the first one is still a repeat`, () => {
    const store = createSqliteStore({ file: null, env: KEY, autoPrune: false });
    const guard = createReplayGuard(store, () => 1_800_000_000_000);
    for (let i = 0; i <= MAX_SEEN_IDS + 10; i++) guard.firstTime('loopmessage', `msg:${i}`);
    expect(guard.firstTime('loopmessage', 'msg:0')).toBe(false);
    store.close();
  });

  it('the table holds keyed hashes, never the provider\'s id; ids the meta held from before are moved in once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-d10-'));
    try {
      const file = join(dir, 'stash.sqlite');
      const now = 1_800_000_000_000;
      const store = createSqliteStore({ file, env: KEY, autoPrune: false });
      store.setMeta({ seenWebhookIds: { 'twilio:SMold': now - 1000, 'twilio:SMexpired': now - SEEN_ID_TTL_MS - 1 } });
      const guard = createReplayGuard(store, () => now);
      expect(store.getMeta().seenWebhookIds).toBeUndefined();
      expect(guard.firstTime('twilio', 'SMold')).toBe(false); // still remembered after the move
      expect(guard.firstTime('twilio', 'SMexpired')).toBe(true);
      guard.firstTime('stripe', 'evt_providerid_123');
      store.close();
      const db = new (loadSqlite().DatabaseSync)(file, { readOnly: true });
      const rows = db.prepare('SELECT k FROM seen_ids').all() as { k: string }[];
      db.close();
      expect(rows.length).toBe(3);
      expect(JSON.stringify(rows)).not.toMatch(/SMold|SMexpired|evt_providerid/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the in-memory store (tests, the simulator) keeps the meta path as before', () => {
    const store = createStore();
    const guard = createReplayGuard(store, () => 1);
    expect(guard.firstTime('twilio', 'SM9')).toBe(true);
    expect(guard.firstTime('twilio', 'SM9')).toBe(false);
    expect(store.getMeta().seenWebhookIds).toEqual({ 'twilio:SM9': 1 });
  });
});

function person(store: Store) {
  store.put(newUserState({
    userId: 'u_t', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []));
  return 'u_t';
}

describe(`D10 (OPS-5): the thread keeps its last ${THREAD_KEEP} messages each way`, () => {
  it('older messages go, the count of what went is kept, and the conversation length still adds up', () => {
    expect(THREAD_KEEP).toBe(200);
    const store = createStore();
    const clock = createClock('2026-11-17T09:00:00Z');
    const id = person(store);
    for (let i = 0; i < 250; i++) { recordInbound(store, clock, id, `in ${i}`, 'imessage'); recordOutbound(store, clock, id, 'reply', `out ${i}`); }
    const s = store.require(id);
    expect(s.inbox).toHaveLength(THREAD_KEEP);
    expect(s.outbox).toHaveLength(THREAD_KEEP);
    expect(s.inbox[0].text).toBe('in 50');
    expect(s.outbox.at(-1)!.text).toBe('out 249');
    expect(s.threadTrimmed).toEqual({ inbox: 50, outbox: 50 });
    expect(threadLength(s)).toEqual({ inbox: 250, outbox: 250 });
  });

  it('undo still sees "the last thing" when the next text trims the thread', () => {
    const store = createStore();
    const clock = createClock('2026-11-17T09:00:00Z');
    const id = person(store);
    for (let i = 0; i < THREAD_KEEP; i++) { recordInbound(store, clock, id, `in ${i}`, 'imessage'); recordOutbound(store, clock, id, 'reply', `out ${i}`); }
    const mark = turnMark(store.require(id)); // a change was made in the last turn
    recordInbound(store, clock, id, 'undo', 'imessage'); // this text drops the oldest one
    const s = store.require(id);
    expect(s.inbox).toHaveLength(THREAD_KEEP);
    expect(isLastTurn(s, mark)).toBe(true);
    recordOutbound(store, clock, id, 'reply', 'something else happened');
    expect(isLastTurn(store.require(id), mark)).toBe(false);
  });

  it('a held sign-up message and the newest weekly review are never dropped', () => {
    const store = createStore();
    const clock = createClock('2026-11-17T09:00:00Z');
    const id = person(store);
    const s = store.require(id);
    const welcome = recordOutbound(store, clock, id, 'welcome', 'Welcome');
    s.outbox.find((m) => m.id === welcome.id)!.delivery = { channel: 'imessage', ok: false, status: 'held' };
    recordOutbound(store, clock, id, 'weekly_review', 'older review');
    const review = recordOutbound(store, clock, id, 'weekly_review', 'Your week: £20 under.');
    for (let i = 0; i < THREAD_KEEP + 30; i++) recordOutbound(store, clock, id, 'daily_reminder', `day ${i}`);
    const out = store.require(id).outbox;
    expect(out).toHaveLength(THREAD_KEEP);
    expect(out[0].id).toBe(welcome.id);
    expect(out[1].id).toBe(review.id);
    expect(out.some((m) => m.text === 'older review')).toBe(false);
  });

  it('trims in place: code holding the outbox array still sees the live thread', () => {
    const store = createStore();
    const clock = createClock('2026-11-17T09:00:00Z');
    const id = person(store);
    const s = store.require(id);
    const held = s.outbox;
    for (let i = 0; i < THREAD_KEEP + 5; i++) recordOutbound(store, clock, id, 'reply', `r ${i}`);
    expect(store.require(id).outbox).toBe(held);
    expect(held.at(-1)!.text).toBe(`r ${THREAD_KEEP + 4}`);
    trimThread(s); // nothing more to do
    expect(threadLength(s).outbox).toBe(THREAD_KEEP + 5);
  });
});
