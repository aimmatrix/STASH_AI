// Production readiness (23 Nov 2026): review R6-11 (a plain row planted in an encrypted database is refused, not loaded and re-sealed)
// and R6-18 (the health ping notices a database that can no longer be written). Real SQLite files in a temp folder.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteStore, loadSqlite, StoreError } from '../src/store/sqlite';
import { newUserState } from '../src/store/store';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
let dir = '';
let db = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-pr-store-')); db = join(dir, 'stash.sqlite'); });
afterEach(() => { vi.useRealTimers(); rmSync(dir, { recursive: true, force: true }); });

const person = (userId: string, phone: string) => newUserState({
  userId, name: 'Sam', phone, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
}, []);

describe('R6-11: a plain row in an encrypted database', () => {
  it('is refused as damaged: nothing loaded, nothing re-sealed, the file unchanged', () => {
    const s = createSqliteStore({ file: db, env: KEY, autoPrune: false });
    s.put(person('u_real', '+447700900001'));
    s.close();
    const { DatabaseSync } = loadSqlite();
    const raw = new DatabaseSync(db);
    const planted = { ...person('u_planted', '+447700900999') };
    raw.prepare('INSERT INTO users (id_key, phone_hash, body) VALUES (?, ?, ?)').run('planted-key', 'planted-hash', `p1.${JSON.stringify(planted)}`);
    raw.close();
    expect(() => createSqliteStore({ file: db, env: KEY, autoPrune: false })).toThrow(StoreError);
    expect(() => createSqliteStore({ file: db, env: KEY, autoPrune: false })).toThrow(/Saved record 2 could not be read/);
    const check = new DatabaseSync(db, { readOnly: true });
    const body = (check.prepare("SELECT body FROM users WHERE id_key = 'planted-key'").get() as { body: string }).body;
    check.close();
    expect(body.startsWith('p1.')).toBe(true); // never re-sealed into a "real" record
  });

  it('a simulator database (plain everywhere, key check plain too) is still upgraded when a key is first set', () => {
    const sim = createSqliteStore({ file: db, env: { SIMULATOR: '1' }, autoPrune: false });
    sim.put(person('u_demo', '+447700900002'));
    sim.close();
    const s = createSqliteStore({ file: db, env: KEY, autoPrune: false });
    expect(s.get('u_demo')).toBeDefined();
    s.close();
  });
});

describe('R6-18: the health ping proves the database can be written', () => {
  it('another writer holding the database: ping is false; free again (after the probe interval): true', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-23T10:00:00Z'));
    const s = createSqliteStore({ file: db, env: KEY, autoPrune: false });
    const { DatabaseSync } = loadSqlite();
    const other = new DatabaseSync(db);
    other.exec('PRAGMA busy_timeout = 0');
    other.exec('BEGIN EXCLUSIVE');
    expect(s.ping!()).toBe(false); // waits out the store's busy timeout, then reports it cannot write
    other.exec('ROLLBACK');
    other.close();
    expect(s.ping!()).toBe(false); // the last probe's answer until the next one is due
    vi.setSystemTime(new Date('2026-11-23T10:00:31Z'));
    expect(s.ping!()).toBe(true);
    s.close();
    expect(s.ping!()).toBe(false);
  }, 20_000);
});
