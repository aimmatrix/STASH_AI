// Task 6.1: the SQLite store (src/store/sqlite.ts). The same Store contract as the JSON file store, one writer, every put one
// transaction, everything about a person encrypted at rest, a migration from the JSON file, a backup, and no lost write when the
// process is killed mid-write.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { removeAllUsers, removeUser } from '../src/brain/identity';
import { stillThere } from '../src/brain/stop';
import { onboardUser } from '../src/brain/onboard';
import { createClock } from '../src/clock';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { tickUser } from '../src/scheduler/scheduler';
import { backupDatabase } from '../src/store/backup';
import { MIGRATED_SUFFIX, migrateJsonToSqlite } from '../src/store/migrate';
import { createSqliteStore, loadSqlite, StoreError, type SqliteStore } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import type { Deps, OutboundMessage, StoreEvent, UserState } from '../src/types';
import { bankWorld, TEST_KEY } from './support/fakeBank';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const OTHER_KEY = { STORE_KEY: '11'.repeat(32) };
const NO_KEY: Record<string, string | undefined> = {}; // an explicit env: not a test, not the simulator
const SIM: Record<string, string | undefined> = { SIMULATOR: '1' };
const ROOT = fileURLToPath(new URL('../', import.meta.url));

let dir: string;
let db: string;
const open: SqliteStore[] = [];
const sqlite = (o: Parameters<typeof createSqliteStore>[0] = {}): SqliteStore => {
  const s = createSqliteStore({ file: db, env: KEY, ...o });
  open.push(s);
  return s;
};
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-sqlite-')); db = join(dir, 'nested', 'stash.sqlite'); });
afterEach(() => { for (const s of open.splice(0)) { try { s.close(); } catch { /* already closed */ } } rmSync(dir, { recursive: true, force: true }); });

function user(userId: string, phone: string, name = 'Sam'): UserState {
  return newUserState({
    userId, name, phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
}
/** Every byte the database keeps on disk: the file and its write-ahead log. */
const diskBytes = (): Buffer => Buffer.concat(readdirSync(dirname(db)).filter((f) => f.startsWith('stash.sqlite')).map((f) => readFileSync(join(dirname(db), f))));
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

// =====================================================================================================================
describe('1. the Store contract on SQLite', () => {
  it('get returns the stored object; put replaces it; remove and clear drop it; list keeps the order people joined', () => {
    const s = sqlite();
    const a = user('u1', '+447700900123');
    s.put(a);
    expect(s.get('u1')).toBe(a);
    expect(s.require('u1')).toBe(a);
    expect(() => s.require('nope')).toThrow('Unknown user nope');
    const a2 = user('u1', '+447700900123', 'Sam again');
    s.put(a2);
    expect(s.get('u1')).toBe(a2);
    expect(s.get('u1')).not.toBe(a);
    s.put(user('u2', '+447700900456', 'Priya'));
    s.put(a2); // saving an existing person again does not move them
    expect(s.list().map((x) => x.profile.userId)).toEqual(['u1', 'u2']);
    s.remove('u1');
    expect(s.get('u1')).toBeUndefined();
    expect(s.list().map((x) => x.profile.userId)).toEqual(['u2']);
    s.clear();
    expect(s.list()).toEqual([]);
  });

  it('findByPhone matches every way of writing a number and never another one', () => {
    const s = sqlite();
    s.put(user('u1', '+447700900123'));
    s.put(user('u2', '+2348012345678', 'Ada'));
    expect(s.findByPhone('+447700900123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('whatsapp:+447700900123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('+44 7700 900 123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('07700900123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('00447700900123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('+2348012345678')?.profile.userId).toBe('u2');
    expect(s.findByPhone('+447700900124')).toBeUndefined();
    s.remove('u1');
    expect(s.findByPhone('+447700900123')).toBeUndefined();
    // two records with one number: the first to join, like the JSON store
    s.put(user('u3', '+447700900777'));
    s.put(user('u4', '+447700900777'));
    expect(s.findByPhone('+447700900777')?.profile.userId).toBe('u3');
  });

  it('meta and events behave like the JSON store: events fire once per write, a bad listener never breaks a write', () => {
    const s = sqlite();
    const seen: StoreEvent[] = [];
    const off = s.onChange((e) => seen.push(e));
    s.onChange(() => { throw new Error('bad listener'); });
    s.put(user('u1', '+447700900123'));
    s.remove('u1');
    s.clear();
    s.emit({ type: 'clock', at: '2026-11-10T09:00:00.000Z' });
    expect(seen).toEqual([{ type: 'state', userId: 'u1' }, { type: 'reset', userId: 'u1' }, { type: 'reset' }, { type: 'clock', at: '2026-11-10T09:00:00.000Z' }]);
    off();
    s.put(user('u2', '+447700900456'));
    expect(seen).toHaveLength(4);
    s.setMeta({ clockIso: '2026-11-10T08:30:00.000Z' });
    s.setMeta({ seenWebhookIds: { 'twilio:SM1': 1 } });
    expect(s.getMeta()).toEqual({ clockIso: '2026-11-10T08:30:00.000Z', seenWebhookIds: { 'twilio:SM1': 1 } });
    s.clear(); // like the JSON store, clearing the people keeps the meta
    expect(s.getMeta().clockIso).toBe('2026-11-10T08:30:00.000Z');
  });

  it('everything survives a restart, deep-equal, in the same order, with meta', () => {
    const a = sqlite();
    const u = user('u1', '+447700900123');
    u.flags.sendToWhatsApp = true;
    u.outbox.push({ id: 'out_1', userId: 'u1', kind: 'welcome', text: 'Hi £40', at: '2026-11-09T09:00:00.000Z' });
    u.txns.push({ id: 't1', date: '2026-11-08', amount: -450, description: 'PRET', type: 'card' });
    a.put(u);
    a.put(user('u2', '+447700900456', 'Priya'));
    a.setMeta({ clockIso: '2026-11-10T08:30:00.000Z' });
    a.close();
    const b = sqlite();
    expect(b.list().map((x) => x.profile.userId)).toEqual(['u1', 'u2']);
    expect(b.require('u1')).toEqual(u);
    expect(b.getMeta()).toEqual({ clockIso: '2026-11-10T08:30:00.000Z' });
    expect(b.findByPhone('07700900456')?.profile.userId).toBe('u2');
  });

  it('a failed put changes nothing: the old record is still the stored one, in memory and on disk', () => {
    const s = sqlite();
    const a = user('u1', '+447700900123');
    s.put(a);
    const bad = user('u1', '+447700900123', 'Broken') as UserState & { loop?: unknown };
    bad.loop = bad; // JSON cannot hold a loop: the write cannot be made
    expect(() => s.put(bad)).toThrow();
    expect(s.get('u1')).toBe(a);
    s.close();
    expect(sqlite().require('u1').profile.name).toBe('Sam');
  });

  it('flush saves what was changed in memory but never put, and close does it too', () => {
    const s = sqlite();
    const u = user('u1', '+447700900123');
    s.put(u);
    expect(s.flush()).toBe(0);
    u.flags.streak = 4; // a change nobody called put for
    expect(s.flush()).toBe(1);
    expect(s.flush()).toBe(0);
    u.flags.streak = 5;
    s.close();
    expect(sqlite().require('u1').flags.streak).toBe(5);
  });
});

// =====================================================================================================================
describe('2. identity checks: a deleted or replaced record is a different object', () => {
  it('stillThere is false once the person is removed or replaced, and true for the record the store holds', () => {
    const s = sqlite();
    const a = user('u1', '+447700900123');
    s.put(a);
    const held = s.require('u1'); // what a slow call (bank, send) holds while it waits
    expect(stillThere({ store: s }, held)).toBe(true);
    s.remove('u1');
    expect(stillThere({ store: s }, held)).toBe(false);
    s.put(user('u1', '+447700900123')); // signed up again: a NEW record, the old copy must not count
    expect(stillThere({ store: s }, held)).toBe(false);
    s.put(held); // and putting the old copy back deliberately makes it the stored one again
    expect(stillThere({ store: s }, held)).toBe(true);
  });

  it('delete my data over SQLite: removeUser takes the record, its phone lookup and its row; a slow scheduler slot does not bring them back', async () => {
    const store = sqlite();
    const clock = createClock('2026-11-09T09:00:00Z');
    const library = createCategoryLibrary();
    let release!: () => void;
    const hold = new Promise<void>((r) => { release = r; });
    let entered = false;
    const realSend = createRecordingSender(store, clock);
    const deps: Deps = {
      store, clock, llm: null, library,
      send: (async (userId, kind, text) => {
        if (kind !== 'daily_reminder') return realSend(userId, kind, text);
        entered = true;
        await hold; // the person is deleted while this send is out
        return { id: 'm1', userId, kind, text, at: '2026-11-10T08:30:00.000Z' } as OutboundMessage;
      }) as Deps['send'],
    };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    st.profile.dailyReminders = true;
    for (const q of st.questions) q.status = 'answered';
    store.put(st);
    await tickUser(deps, userId, new Date('2026-11-10T07:59:00Z')); // first sight
    clock.set('2026-11-10T08:30:00Z');
    const run = tickUser(deps, userId, new Date('2026-11-10T08:30:00Z')); // the reminder waits on the send
    for (let i = 0; i < 200 && !entered; i += 1) await new Promise((r) => setTimeout(r, 5));
    expect(entered).toBe(true);
    removeUser(deps, userId); // "delete my data" lands while it waits
    release();
    const out = await run;
    expect(out).toEqual([]);
    expect(store.get(userId)).toBeUndefined();
    expect(store.findByPhone('+447700900123')).toBeUndefined();
    store.close();
    expect(sqlite().list()).toEqual([]); // and on disk too
  });

  it('removeAllUsers is one clear and survives a restart', () => {
    const s = sqlite();
    s.put(user('u1', '+447700900123'));
    s.put(user('u2', '+447700900456'));
    removeAllUsers({ store: s }, );
    expect(s.list()).toEqual([]);
    s.close();
    expect(sqlite().list()).toEqual([]);
  });
});

// =====================================================================================================================
describe('3. encrypted at rest', () => {
  function richUser(): UserState {
    const u = user('u_447700900321', '+447700900321', 'Zebediah Quillfeather');
    u.profile.email = 'zebediah.quillfeather@example.com';
    u.outbox.push({ id: 'o1', userId: u.profile.userId, kind: 'reply', text: 'Your pineapple allowance is tight this week', at: '2026-11-09T09:00:00.000Z' });
    u.inbox.push({ id: 'i1', userId: u.profile.userId, text: 'I am saving for a velociraptor adoption', at: '2026-11-09T09:05:00.000Z', channel: 'simulator' } as UserState['inbox'][number]);
    u.memories = [{ id: 'm1', text: 'sister Marguerite visits in March', kind: 'fact', at: '2026-11-09T09:00:00.000Z' } as unknown as NonNullable<UserState['memories']>[number]];
    u.txns.push({ id: 't1', date: '2026-11-08', amount: -450, description: 'QUIXOTIC COFFEE ROASTERS', type: 'card' });
    return u;
  }
  const secrets = ['7700900321', '+447700900321', 'Zebediah', 'Quillfeather', 'zebediah.quillfeather', 'example.com', 'pineapple', 'velociraptor', 'Marguerite', 'QUIXOTIC', 'u_447700900321'];

  it('the file and its log hold no phone, email, name, message, memory or legacy phone-derived id', () => {
    const s = sqlite();
    s.put(richUser());
    s.setMeta({ clockIso: '2026-11-10T08:30:00.000Z', seenWebhookIds: { 'twilio:SMsecretprovidermessageid': 1 } });
    const live = diskBytes(); // while open: most of it is still in the write-ahead log
    s.close();
    const closed = diskBytes();
    for (const bytes of [live, closed]) {
      expect(bytes.length).toBeGreaterThan(1000);
      for (const word of secrets) expect(bytes.includes(Buffer.from(word)), `"${word}" is in the file`).toBe(false);
      expect(bytes.includes(Buffer.from('SMsecretprovidermessageid'))).toBe(false);
    }
  });

  it('delete my data: after remove and close nothing of the old sealed record is left in the file (secure_delete)', () => {
    const s = sqlite();
    const u = richUser();
    for (let i = 0; i < 300; i += 1) u.txns.push({ id: `bulk${i}`, date: '2026-11-08', amount: -i - 1, description: `BULK SHOP ${i}`, type: 'card' }); // several pages
    s.put(u);
    const { DatabaseSync } = loadSqlite();
    const peek = new DatabaseSync(db, { readOnly: true });
    const sealed = (peek.prepare('SELECT body FROM users').get() as { body: string }).body;
    peek.close();
    expect(sealed.length).toBeGreaterThan(20_000);
    s.remove('u_447700900321');
    s.close();
    const bytes = diskBytes();
    for (let at = 0; at + 64 <= sealed.length; at += 4096) expect(bytes.includes(Buffer.from(sealed.slice(at, at + 64))), `sealed bytes at ${at} were left behind`).toBe(false);
  });

  it('the check is real: with no key (simulator) the same words ARE in the file, marked plain', () => {
    const s = sqlite({ env: SIM });
    s.put(richUser());
    s.close();
    const bytes = diskBytes();
    expect(bytes.includes(Buffer.from('pineapple'))).toBe(true);
    expect(bytes.includes(Buffer.from('p1.'))).toBe(true);
  });

  it('findByPhone works through a keyed hash, and a different key gives a different hash', () => {
    const s = sqlite();
    s.put(richUser());
    expect(s.findByPhone('07700900321')?.profile.userId).toBe('u_447700900321'); // 07700 900321 is the same number as +44 7700 900321
    expect(s.findByPhone('+44 7700 900321')?.profile.name).toBe('Zebediah Quillfeather');
    s.close();
    const raw = new (loadSqlite().DatabaseSync)(db, { readOnly: true });
    const row = raw.prepare('SELECT id_key, phone_hash FROM users').get() as { id_key: string; phone_hash: string };
    raw.close();
    expect(row.phone_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.id_key).toMatch(/^[0-9a-f]{64}$/);
    expect(row.phone_hash).not.toContain('7700');
    const other = join(dir, 'other.sqlite');
    const t = createSqliteStore({ file: other, env: OTHER_KEY });
    t.put(richUser());
    t.close();
    const raw2 = new (loadSqlite().DatabaseSync)(other, { readOnly: true });
    const row2 = raw2.prepare('SELECT phone_hash FROM users').get() as { phone_hash: string };
    raw2.close();
    expect(row2.phone_hash).not.toBe(row.phone_hash);
  });

  it('no key outside the simulator or a test: refuses to start with one plain line, before anything is created', () => {
    expect(() => createSqliteStore({ file: db, env: NO_KEY })).toThrow(/STORE_KEY is not set/);
    expect(existsSync(db)).toBe(false);
    expect(() => createSqliteStore({ file: db, env: { STORE_KEY: 'short' } })).toThrow(/not 32 bytes/);
    expect(() => createSqliteStore({ file: db, env: { SIMULATOR: '1', STORE_KEY: 'short' } })).toThrow(/not 32 bytes/); // a bad key is never ignored
    try { createSqliteStore({ file: db, env: NO_KEY }); } catch (e) { expect(e).toBeInstanceOf(StoreError); expect(String((e as Error).message)).not.toContain('\n'); }
  });

  it('a base64 key works too, and the wrong key refuses to open an existing database (nothing is lost)', () => {
    const b64 = randomBytes(32).toString('base64');
    const a = createSqliteStore({ file: db, env: { STORE_KEY: b64 } });
    a.put(user('u1', '+447700900123'));
    a.close();
    expect(() => createSqliteStore({ file: db, env: OTHER_KEY })).toThrow(/could not be opened with this STORE_KEY/);
    expect(() => createSqliteStore({ file: db, env: SIM })).toThrow(/STORE_KEY/); // sealed data cannot be read without the key
    const again = createSqliteStore({ file: db, env: { STORE_KEY: b64 } });
    open.push(again);
    expect(again.require('u1').profile.phone).toBe('+447700900123');
  });

  /** Every byte of the database file, its log and its index, as they are on disk right now. */
  const scanDir = (d: string): Buffer => Buffer.concat(readdirSync(d).filter((f) => f.startsWith('stash.sqlite') && !f.endsWith('.lock')).map((f) => readFileSync(join(d, f))));
  const WORDS = ['7700900321', 'Zebediah', 'pineapple', 'Quillfeather', 'zebediah.quillfeather'];
  const expectClean = (bytes: Buffer, where: string) => { for (const w of WORDS) expect(bytes.includes(Buffer.from(w)), `"${w}" is still on disk ${where}`).toBe(false); };
  const copyAsIfKilled = (to: string) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(dirname(db))) if (f.startsWith('stash.sqlite') && !f.endsWith('.lock')) writeFileSync(join(to, f), readFileSync(join(dirname(db), f))); };

  it('a simulator database opened later WITH a key is encrypted in place, once, and no plaintext is left on disk even while it is still open', () => {
    const a = sqlite({ env: SIM });
    a.put(richUser());
    a.close();
    expect(diskBytes().includes(Buffer.from('pineapple'))).toBe(true);
    const warnings: string[] = [];
    const b = sqlite({ onWarn: (m) => warnings.push(m) });
    expect(warnings).toHaveLength(1);
    expect(b.require('u_447700900321').profile.name).toBe('Zebediah Quillfeather');
    expectClean(diskBytes(), 'right after the upgrade, store open'); // the file, the log and the index
    for (let i = 0; i < 5; i += 1) b.put(user(`u_more${i}`, `+44770090050${i}`));
    expectClean(diskBytes(), 'after more writes');
    copyAsIfKilled(join(dir, 'killed'));
    expectClean(scanDir(join(dir, 'killed')), 'in a copy taken as if the process was killed');
    b.close();
    expectClean(diskBytes(), 'after close');
    expect(sqlite().list()).toHaveLength(6); // and nothing was lost
  });

  it('a plain database whose write-ahead log was left by a crash is cleaned the same way', () => {
    const a = sqlite({ env: SIM });
    a.put(richUser());
    copyAsIfKilled(join(dir, 'crashed')); // the plain log and file as a kill -9 leaves them (the original store is still open)
    expect(scanDir(join(dir, 'crashed')).includes(Buffer.from('pineapple'))).toBe(true); // the plaintext really is in the crash copy
    const file = join(dir, 'crashed', 'stash.sqlite');
    const b = createSqliteStore({ file, env: KEY });
    open.push(b);
    expect(b.require('u_447700900321').profile.name).toBe('Zebediah Quillfeather');
    expectClean(scanDir(join(dir, 'crashed')), 'after upgrading a crash-left plain log, store open');
  });

  it('if the old copies cannot be cleared (something else is reading the file) it refuses to start, and the next start finishes the job', () => {
    const a = sqlite({ env: SIM });
    a.put(richUser());
    a.close();
    const reader = new (loadSqlite().DatabaseSync)(db);
    reader.exec('PRAGMA journal_mode = WAL');
    reader.exec('BEGIN');
    reader.prepare('SELECT count(*) FROM users').get(); // a read snapshot: the log cannot be folded in and emptied while it is held
    const warnings: string[] = [];
    expect(() => createSqliteStore({ file: db, env: KEY, onWarn: (m) => warnings.push(m) })).toThrow(/could not be cleared/);
    expect(warnings).toEqual([]); // it never claimed the data was encrypted
    reader.exec('COMMIT');
    reader.close();
    const b = sqlite({ onWarn: (m) => warnings.push(m) });
    expect(warnings).toHaveLength(1);
    expect(b.require('u_447700900321').profile.name).toBe('Zebediah Quillfeather');
    expectClean(diskBytes(), 'after the retry');
  });
});

// =====================================================================================================================
describe('4. an unreadable database is never started empty', () => {
  it('a file that is not a database: refuses, and leaves it byte-for-byte as it was', () => {
    mkdirSync(dirname(db), { recursive: true });
    const junk = randomBytes(4096);
    writeFileSync(db, junk);
    const before = sha(readFileSync(db));
    expect(() => createSqliteStore({ file: db, env: KEY })).toThrow(/could not be opened/);
    expect(sha(readFileSync(db))).toBe(before);
    expect(existsSync(`${db}.corrupt`)).toBe(false);
    const probe = new (loadSqlite().DatabaseSync)(`${db}.lock`);
    probe.exec('PRAGMA busy_timeout = 0');
    expect(() => probe.exec('BEGIN EXCLUSIVE')).not.toThrow(); // the lock was let go on the refusal
    probe.close();
  });

  it('a record that was tampered with, or moved to another row, stops the start (never skipped)', () => {
    const s = sqlite();
    s.put(user('u1', '+447700900123'));
    s.put(user('u2', '+447700900456', 'Priya'));
    s.close();
    const { DatabaseSync } = loadSqlite();
    const raw = new DatabaseSync(db);
    const rows = raw.prepare('SELECT seq, body FROM users ORDER BY seq').all() as { seq: number; body: string }[];
    raw.prepare('UPDATE users SET body = ? WHERE seq = ?').run(rows[1].body, rows[0].seq); // u2's sealed record in u1's row
    raw.close();
    expect(() => createSqliteStore({ file: db, env: KEY })).toThrow(/Saved record 1 could not be read/);
    const raw2 = new DatabaseSync(db);
    raw2.prepare('UPDATE users SET body = ? WHERE seq = ?').run(rows[0].body, rows[0].seq);
    raw2.prepare('UPDATE users SET body = ? WHERE seq = ?').run(`${rows[1].body.slice(0, -4)}AAAA`, rows[1].seq); // flipped bytes
    raw2.close();
    expect(() => createSqliteStore({ file: db, env: KEY })).toThrow(/Saved record 2 could not be read/);
  });

  it('one writer: a live other process holding the database is refused, and the lock dies with a crashed holder (kill -9)', async () => {
    const mine = sqlite();
    expect((await lockChild(db, 0))).toBe('refused'); // another live process: refused while this store is open
    mine.close();
    const crashed = await spawnLockChild(db, 'forever');
    await crashed.go();
    expect(await crashed.result).toBe('opened');
    expect(await lockChild(db, 0)).toBe('refused'); // held by the child
    crashed.child.kill('SIGKILL');
    await crashed.closed;
    const again = sqlite(); // the OS let the lock go with the process: nothing stale, nothing to take over
    expect(again.isEmpty()).toBe(true);
  });

  it('node:sqlite is loaded without its experimental warning', () => {
    const warnings: string[] = [];
    const on = (w: Error) => warnings.push(w.message);
    process.on('warning', on);
    loadSqlite();
    sqlite().close();
    process.off('warning', on);
    expect(warnings.filter((w) => /SQLite/i.test(w))).toEqual([]);
  });
});


// ---- child processes for the lock tests ------------------------------------------------------------------------------
interface LockChild { child: ReturnType<typeof spawn>; ready: Promise<void>; go(): Promise<void>; result: Promise<string>; closed: Promise<void> }
function spawnLockChild(file: string, hold: number | 'forever'): Promise<LockChild> {
  const child = spawn(process.execPath, ['--import', 'tsx', join(ROOT, 'test', 'support', 'sqliteWriter.ts'), file, 'lock', String(hold)], {
    cwd: ROOT, env: { PATH: process.env.PATH, ...KEY }, stdio: ['pipe', 'pipe', 'inherit'],
  });
  let buf = '';
  const lines: string[] = [];
  const waiting: ((l: string) => void)[] = [];
  child.stdout!.on('data', (d: Buffer) => {
    buf += d.toString();
    const parts = buf.split('\n');
    buf = parts.pop() ?? '';
    for (const l of parts) { const w = waiting.shift(); if (w) w(l); else lines.push(l); }
  });
  const next = (): Promise<string> => new Promise((r) => { const l = lines.shift(); if (l !== undefined) r(l); else waiting.push(r); });
  const ready = next().then((l) => { if (l !== 'ready') throw new Error(`unexpected ${l}`); });
  const closed = new Promise<void>((r) => { child.on('close', () => r()); });
  const lc: LockChild = { child, ready, closed, go: async () => { await ready; child.stdin!.write('go\n'); }, result: undefined as unknown as Promise<string> };
  lc.result = ready.then(() => next());
  return ready.then(() => lc);
}
/** One whole process that tries to open the database once: "opened" or "refused". */
async function lockChild(file: string, hold: number): Promise<string> {
  const c = await spawnLockChild(file, hold);
  await c.go();
  const r = await c.result;
  await c.closed;
  return r;
}

describe('4b. the single-writer lock is held by the OS', () => {
  it('after a crashed holder left its lock behind, three processes opening at once: exactly one gets the database, in every one of ten rounds', async () => {
    const round = async (n: number): Promise<string[]> => {
      const file = join(dir, `race${n}`, 'stash.sqlite');
      mkdirSync(dirname(file), { recursive: true });
      const dead = await spawnLockChild(file, 'forever'); // a holder killed with kill -9: what a crash leaves behind
      await dead.go();
      await dead.result;
      dead.child.kill('SIGKILL');
      await dead.closed;
      expect(existsSync(`${file}.lock`)).toBe(true);
      const racers = await Promise.all([0, 1, 2].map(() => spawnLockChild(file, 400)));
      await Promise.all(racers.map((r) => r.ready));
      await Promise.all(racers.map((r) => r.go())); // all three at once
      const results = await Promise.all(racers.map((r) => r.result));
      await Promise.all(racers.map((r) => r.closed));
      return results;
    };
    const rounds = await Promise.all(Array.from({ length: 10 }, (_, n) => round(n)));
    for (const results of rounds) expect(results.filter((r) => r === 'opened'), JSON.stringify(results)).toHaveLength(1);
  }, 60_000);

  it('the live backup is not blocked by the lock', () => {
    const s = sqlite();
    s.put(user('u1', '+447700900123'));
    expect(backupDatabase(db, join(dir, 'live-copy.sqlite'))).toEqual({ users: 1 });
  });
});

// =====================================================================================================================
describe('5. migration from the JSON file', () => {
  /** A real-shaped state file: a person who linked a (fake) bank, with everything the later phases added, plus a legacy phone-derived id. */
  async function realShapedJson(file: string): Promise<{ users: Record<string, UserState>; bytes: Buffer }> {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00Z' });
    const a = w.store.require(w.userId);
    expect(a.bank?.credential).toMatch(/^v1\./); // the sealed bank credential
    a.memories = [{ id: 'mem1', text: 'Sister visits in March', kind: 'plan', at: '2026-11-09T10:00:00.000Z', promised: true } as unknown as NonNullable<UserState['memories']>[number]];
    a.goals.push({ id: 'g1', name: 'Holiday', target: 150000, saved: 20000, targetDate: '2027-06-01', weeklyContribution: 2500, status: 'active', createdAt: '2026-11-09T10:00:00.000Z' });
    a.rules.push({ key: 'j smith', meaning: 'payback', direction: 'in', txnIds: ['t1'] });
    a.undo = [{ at: '2026-11-09T11:00:00.000Z', change: { type: 'rule_added', key: 'j smith' } as never }];
    a.undoTurn = { inbox: 3, outbox: 4 };
    a.profile.subscription = { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', paymentIds: ['pi_1'] } as never;
    a.profile.endedSubscriptionIds = ['sub_old'];
    a.profile.stopped = true;
    a.profile.stoppedAt = '2026-11-09T12:00:00.000Z';
    a.flags.deleteAskedAt = '2026-11-09T12:05:00.000Z';
    a.flags.slotsFired = ['u|held|2026-11-09', 'u|feed|2026-11-09'];
    a.inbox.push({ id: 'in1', userId: a.profile.userId, text: 'STOP', at: '2026-11-09T12:00:00.000Z', channel: 'whatsapp' } as never);
    const legacy = user('u_447700900999', '+447700900999', 'Legacy Lou'); // an id built from the phone number, from before random ids
    legacy.txns.push({ id: 'lt1', date: '2026-11-01', amount: -1250, description: 'GREGGS', type: 'card' });
    legacy.flags.heldReview = undefined;
    const json = createStore({ file });
    json.put(a);
    json.put(legacy);
    json.setMeta({ clockIso: '2026-11-09T09:00:00.000Z', seenWebhookIds: { 'twilio:SM1': 1_760_000_000_000, 'stripe:evt_1': 1_760_000_000_001 } });
    return { users: JSON.parse(readFileSync(file, 'utf8')).users, bytes: readFileSync(file) };
  }

  it('moves every field of every user, meta included, byte-for-byte (deep equal), and renames the file', async () => {
    const json = join(dir, 'state.json');
    const { users, bytes } = await realShapedJson(json);
    const s = sqlite();
    const r = migrateJsonToSqlite(json, s);
    expect(r).toMatchObject({ status: 'migrated', users: 2 });
    expect(existsSync(json)).toBe(false);
    expect(readFileSync(`${json}${MIGRATED_SUFFIX}`).equals(bytes)).toBe(true); // renamed, never changed
    const meta = JSON.parse(bytes.toString('utf8')).meta;
    for (const check of [s, (s.close(), sqlite())]) {
      expect(check.list().map((u) => u.profile.userId)).toEqual(Object.keys(users));
      for (const [id, u] of Object.entries(users)) expect(check.require(id)).toEqual(u);
      expect(check.getMeta()).toEqual(meta);
    }
    const again = sqlite();
    expect(again.require('u_447700900999').txns[0].description).toBe('GREGGS');
    expect(again.findByPhone('+447700900999')?.profile.name).toBe('Legacy Lou');
    expect(again.findByPhone('+447700900123')?.bank?.credential).toMatch(/^v1\./); // still the vault's own sealed value, untouched
  });

  it('is idempotent: running it again (the file still there, or already renamed) changes nothing and does not fail', async () => {
    const json = join(dir, 'state.json');
    const { bytes } = await realShapedJson(json);
    const s = sqlite();
    expect(migrateJsonToSqlite(json, s).status).toBe('migrated');
    writeFileSync(json, bytes); // the rename did not happen (a crash between the commit and the rename), or the file was copied back
    expect(migrateJsonToSqlite(json, s)).toMatchObject({ status: 'already', users: 2 });
    expect(s.list()).toHaveLength(2);
    expect(existsSync(json)).toBe(false); // moved aside again, to a name that does not overwrite the first
    expect(existsSync(`${json}${MIGRATED_SUFFIX}.1`)).toBe(true);
    expect(migrateJsonToSqlite(json, s)).toEqual({ status: 'nothing', users: 0 });
  });

  it('refuses a database that already holds other data, and a file that cannot be read; the file is left as it is', async () => {
    const json = join(dir, 'state.json');
    const { bytes } = await realShapedJson(json);
    const s = sqlite();
    s.put(user('other', '+447700900888'));
    expect(() => migrateJsonToSqlite(json, s)).toThrow(/already holds data/);
    expect(readFileSync(json).equals(bytes)).toBe(true);
    expect(s.list().map((u) => u.profile.userId)).toEqual(['other']);
    const t = sqlite({ file: join(dir, 'b.sqlite') });
    writeFileSync(json, '{"version":1,"users":{"u1":');
    expect(() => migrateJsonToSqlite(json, t)).toThrow(/not valid JSON/);
    writeFileSync(json, '{"version":1,"users":{"u1":{"profile":{"userId":"someone-else"}}}}');
    expect(() => migrateJsonToSqlite(json, t)).toThrow(/does not match its own id/);
    expect(t.isEmpty()).toBe(true); // all or nothing
    expect(existsSync(json)).toBe(true);
  });

  it('a file with the old time zone default is not rewritten by the move; the zone is re-derived on load, like the JSON store', () => {
    const json = join(dir, 'state.json');
    const ng = user('u_ng', '+2348012345678', 'Ada');
    ng.profile.tz = 'Europe/London';
    ng.profile.country = 'NG';
    writeFileSync(json, JSON.stringify({ version: 1, meta: {}, users: { u_ng: ng } }));
    const s = sqlite();
    migrateJsonToSqlite(json, s);
    expect(s.require('u_ng').profile.tz).toBe('Africa/Lagos');
  });
});

// =====================================================================================================================
describe('6. backup', () => {
  it('makes a copy that opens, passes the integrity check and holds the same data (still encrypted), while the store is open', () => {
    const s = sqlite();
    const u = user('u1', '+447700900123', 'Backup Bea');
    u.outbox.push({ id: 'o1', userId: 'u1', kind: 'reply', text: 'rhubarb crumble', at: '2026-11-09T09:00:00.000Z' });
    s.put(u);
    s.put(user('u2', '+447700900456', 'Priya'));
    s.setMeta({ clockIso: '2026-11-10T08:30:00.000Z' });
    const dest = join(dir, 'backups', 'copy.sqlite');
    mkdirSync(dirname(dest), { recursive: true });
    expect(backupDatabase(db, dest)).toEqual({ users: 2 }); // the live store still holds the lock and its log: backup does not need either
    const raw = readFileSync(dest);
    expect(raw.includes(Buffer.from('rhubarb'))).toBe(false);
    expect(raw.includes(Buffer.from('7700900123'))).toBe(false);
    const copy = createSqliteStore({ file: dest, env: KEY });
    open.push(copy);
    expect(copy.list()).toEqual(s.list());
    expect(copy.getMeta()).toEqual(s.getMeta());
    expect(copy.findByPhone('+447700900123')?.profile.name).toBe('Backup Bea');
    expect(() => backupDatabase(db, dest)).toThrow(/already exists/); // never overwrites
    expect(() => backupDatabase(join(dir, 'missing.sqlite'), join(dir, 'x.sqlite'))).toThrow(StoreError);
    expect(existsSync(join(dir, 'x.sqlite'))).toBe(false);
  });
});

// =====================================================================================================================
describe('7. durability: kill the process mid-write', () => {
  const writer = join(ROOT, 'test', 'support', 'sqliteWriter.ts');

  /** Runs the writer until at least `stopAt` writes were acknowledged, then SIGKILLs it. Returns the highest acknowledged index. */
  function runAndKill(first: number, stopAt: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--import', 'tsx', writer, db, String(first)], {
        cwd: ROOT, env: { PATH: process.env.PATH, ...KEY }, stdio: ['ignore', 'pipe', 'inherit'],
      });
      let buf = '';
      let acked = first - 1;
      let killed = false;
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('writer did not start in time')); }, 20_000);
      child.stdout.on('data', (d: Buffer) => {
        buf += d.toString();
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const l of lines) if (/^\d+$/.test(l)) acked = Math.max(acked, Number(l));
        if (!killed && acked - first + 1 >= stopAt) { killed = true; child.kill('SIGKILL'); }
      });
      child.on('close', () => { clearTimeout(timer); resolve(acked); });
      child.on('error', reject);
    });
  }

  it('after four SIGKILLs at random points: integrity ok, and every write that was acknowledged is there, whole', async () => {
    let next = 0;
    let lastAcked = -1;
    for (let round = 0; round < 4; round += 1) {
      const stopAt = 15 + Math.floor(Math.random() * 250);
      lastAcked = await runAndKill(next, stopAt);
      expect(lastAcked - next + 1).toBeGreaterThanOrEqual(stopAt);
      const raw = new (loadSqlite().DatabaseSync)(db);
      expect(raw.prepare('PRAGMA integrity_check').all()).toEqual([{ integrity_check: 'ok' }]);
      raw.close();
      const s = sqlite();
      for (let i = 0; i <= lastAcked; i += 1) {
        const u = s.get(`u_k${i}`);
        expect(u, `write ${i} was acknowledged and is missing`).toBeDefined();
        expect(u!.profile.name).toBe(`Kill ${i}`);
        expect(u!.txns).toHaveLength(40);
        expect(u!.outbox[0].text).toBe(`Hello number ${i}`);
        expect(s.findByPhone(`+4477009${String(i).padStart(5, '0')}`)?.profile.userId).toBe(`u_k${i}`);
      }
      // Whatever was in flight when the kill landed is either whole or absent, never half a record, and nothing else is there.
      const all = s.list();
      expect(all.length).toBeGreaterThanOrEqual(lastAcked + 1);
      expect(all.length).toBeLessThanOrEqual(lastAcked + 2 + 50);
      for (const u of all) expect(u.txns).toHaveLength(40);
      // The saved clock is one of the writes (i seconds after 2026-11-10), not older than the last acknowledged multiple of five.
      const clockI = (new Date(s.getMeta().clockIso as string).getTime() - Date.UTC(2026, 10, 10)) / 1000;
      expect(clockI).toBeGreaterThanOrEqual(lastAcked - (lastAcked % 5));
      next = all.length; // the next writer carries on after the last person present
      s.close();
    }
  }, 60_000);
});

// =====================================================================================================================
describe('8. a slot key is saved before the message goes: a crash never sends it twice', () => {
  const REAL = (iso: string) => new Date(iso);

  async function dailyReminderWorld(file: string | null, crashFirstSend: boolean) {
    const store = file ? sqlite({ file }) : sqlite({ file: null });
    const clock = createClock('2026-11-09T09:00:00Z');
    const recorded = createRecordingSender(store, clock);
    const attempts: string[] = [];
    let crashed = false;
    const send = (async (userId: string, kind: string, text: string): Promise<OutboundMessage> => {
      attempts.push(kind);
      if (crashFirstSend && kind === 'daily_reminder' && !crashed) { crashed = true; throw new Error('the process died here'); }
      return recorded(userId, kind as never, text);
    }) as Deps['send'];
    const deps: Deps = { store, clock, llm: null, send };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    st.profile.dailyReminders = true;
    for (const q of st.questions) q.status = 'answered';
    store.put(st);
    await tickUser(deps, userId, REAL('2026-11-10T07:59:00Z')); // first sight: baselines the day
    clock.set('2026-11-10T08:30:00Z');
    return { store, deps, userId, attempts };
  }

  it('control: with no crash the 08:30 reminder goes out once, and a second tick does not repeat it', async () => {
    const w = await dailyReminderWorld(null, false);
    const first = await tickUser(w.deps, w.userId, REAL('2026-11-10T08:30:10Z'));
    expect(first.map((m) => m.kind)).toEqual(['daily_reminder']);
    expect(await tickUser(w.deps, w.userId, REAL('2026-11-10T08:30:20Z'))).toEqual([]);
  });

  it('the process dies after the key is saved and before the message is: after a restart from the file the reminder is NOT sent again', async () => {
    const dbFile = join(dir, 'slots', 'stash.sqlite');
    const w = await dailyReminderWorld(dbFile, true);
    await expect(tickUser(w.deps, w.userId, REAL('2026-11-10T08:30:10Z'))).rejects.toThrow('the process died here');
    expect(w.attempts.filter((k) => k === 'daily_reminder')).toHaveLength(1);
    // "Restart": a second store on the same file (the first is never closed, as if it was killed), a fresh sender.
    const store2 = sqlite({ file: dbFile });
    const clock2 = createClock('2026-11-10T08:30:30Z');
    const attempts2: string[] = [];
    const rec2 = createRecordingSender(store2, clock2);
    const deps2: Deps = { store: store2, clock: clock2, llm: null, send: (async (u: string, k: string, t: string) => { attempts2.push(k); return rec2(u, k as never, t); }) as Deps['send'] };
    expect(store2.require(w.userId).flags.slotsFired).toContain(`${w.userId}|reminder|2026-11-10`); // the key survived the "crash"
    const out = await tickUser(deps2, w.userId, REAL('2026-11-10T08:30:40Z'));
    expect(out).toEqual([]);
    expect(attempts2).toEqual([]);
  });

  it('a message and its slot key are saved by separate writes, each one a committed transaction (the stated order is the guarantee)', async () => {
    const dbFile = join(dir, 'order', 'stash.sqlite');
    const w = await dailyReminderWorld(dbFile, false);
    await tickUser(w.deps, w.userId, REAL('2026-11-10T08:30:10Z'));
    w.store.close();
    const s = sqlite({ file: dbFile });
    const st = s.require(w.userId);
    expect(st.flags.slotsFired).toContain(`${w.userId}|reminder|2026-11-10`);
    expect(st.outbox.filter((m) => m.kind === 'daily_reminder')).toHaveLength(1);
  });
});

// A short inbound conversation over the SQLite store: the router, the sender and the stores of every turn all go through put.
describe('9. a conversation over SQLite', () => {
  it('a sign-up, a text and a restart: the thread is the same, and findByPhone still finds the person', async () => {
    const store = sqlite();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    await handleInbound(deps, { phone: '+447700900123', text: 'how am i doing', channel: 'simulator' });
    const thread = store.require(userId).inbox.map((m) => m.text);
    expect(thread).toContain('how am i doing');
    store.close();
    const again = sqlite();
    expect(again.findByPhone('+44 7700 900123')?.profile.userId).toBe(userId);
    expect(again.require(userId).inbox.map((m) => m.text)).toEqual(thread);
  });
});

void TEST_KEY;
