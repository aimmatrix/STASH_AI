import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStore, newUserState, normalisePhone } from '../src/store/store';
import type { StoreEvent, UserState } from '../src/types';

let dir: string;
let file: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-store-')); file = join(dir, 'nested', 'state.json'); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function user(userId: string, phone: string, name = 'Sam'): UserState {
  return newUserState({
    userId, name, phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
}

describe('file persistence', () => {
  it('round-trips users and meta through the file (creating folders)', () => {
    const a = createStore({ file });
    const u = user('u1', '+447700900123');
    u.flags.sendToWhatsApp = true;
    u.outbox.push({ id: 'out_1', userId: 'u1', kind: 'welcome', text: 'Hi £40', at: '2026-11-09T09:00:00.000Z' });
    u.txns.push({ id: 't1', date: '2026-11-08', amount: -450, description: 'PRET', type: 'card' });
    a.put(u);
    a.put(user('u2', '+447700900456', 'Priya'));
    a.setMeta({ clockIso: '2026-11-10T08:30:00.000Z' });

    const b = createStore({ file });
    expect(b.list().map((x) => x.profile.userId)).toEqual(['u1', 'u2']);
    expect(b.require('u1')).toEqual(u);
    expect(b.getMeta()).toEqual({ clockIso: '2026-11-10T08:30:00.000Z' });
  });

  it('writes atomically (no temp file left) and as valid JSON', () => {
    const s = createStore({ file });
    s.put(user('u1', '+447700900123'));
    expect(existsSync(`${file}.tmp`)).toBe(false);
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    expect(parsed.version).toBe(1);
    expect(Object.keys(parsed.users)).toEqual(['u1']);
  });

  it('persists removals and clear', () => {
    const a = createStore({ file });
    a.put(user('u1', '+447700900123'));
    a.put(user('u2', '+447700900456'));
    a.remove('u1');
    expect(createStore({ file }).list().map((x) => x.profile.userId)).toEqual(['u2']);
    a.clear();
    expect(createStore({ file }).list()).toEqual([]);
  });

  it('keeps meta across clear', () => {
    const a = createStore({ file });
    a.setMeta({ clockIso: '2026-11-10T08:30:00.000Z' });
    a.put(user('u1', '+447700900123'));
    a.clear();
    expect(createStore({ file }).getMeta().clockIso).toBe('2026-11-10T08:30:00.000Z');
  });

  it('starts empty when the file does not exist, and stays in memory with no file', () => {
    expect(createStore({ file }).list()).toEqual([]);
    const m = createStore();
    m.put(user('u1', '+447700900123'));
    expect(m.list()).toHaveLength(1);
  });

  it('sets a corrupt file aside and starts empty instead of crashing', () => {
    const a = createStore({ file });
    a.put(user('u1', '+447700900123'));
    writeFileSync(file, '{"version":1,"users":{"u1":');
    const warnings: string[] = [];
    const b = createStore({ file, onWarn: (m) => warnings.push(m) });
    expect(b.list()).toEqual([]);
    expect(existsSync(`${file}.corrupt`)).toBe(true);
    expect(warnings).toHaveLength(1);
    b.put(user('u3', '+447700900789'));
    expect(createStore({ file }).list().map((x) => x.profile.userId)).toEqual(['u3']);
  });
});

describe('meta', () => {
  it('merges patches and returns copies', () => {
    const s = createStore();
    expect(s.getMeta()).toEqual({});
    s.setMeta({ clockIso: '2026-11-09T09:00:00.000Z' });
    s.setMeta({});
    expect(s.getMeta()).toEqual({ clockIso: '2026-11-09T09:00:00.000Z' });
    const copy = s.getMeta();
    copy.clockIso = 'changed';
    expect(s.getMeta().clockIso).toBe('2026-11-09T09:00:00.000Z');
  });
});

describe('findByPhone', () => {
  it('matches however the number is written', () => {
    const s = createStore();
    s.put(user('u1', '07700 900123'));
    s.put(user('u2', '+447700900456'));
    expect(s.findByPhone('whatsapp:+447700900123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('+44 7700 900123')?.profile.userId).toBe('u1');
    expect(s.findByPhone('(0044) 7700-900456')?.profile.userId).toBe('u2');
    expect(s.findByPhone('+447700900999')).toBeUndefined();
  });
  it('normalisePhone', () => {
    expect(normalisePhone('whatsapp:+44 7700 900123')).toBe('+447700900123');
    expect(normalisePhone('07700900123')).toBe('+447700900123');
    expect(normalisePhone('0044 20 7946 0000')).toBe('+442079460000');
  });
});

describe('clear, remove, events', () => {
  it('clear empties the store and emits reset', () => {
    const s = createStore();
    const seen: StoreEvent[] = [];
    s.onChange((e) => seen.push(e));
    s.put(user('u1', '+447700900123'));
    s.clear();
    expect(s.list()).toEqual([]);
    expect(s.get('u1')).toBeUndefined();
    expect(seen).toEqual([{ type: 'state', userId: 'u1' }, { type: 'reset' }]);
  });
  it('remove emits reset for that user; require throws when missing', () => {
    const s = createStore();
    const seen: StoreEvent[] = [];
    s.put(user('u1', '+447700900123'));
    s.onChange((e) => seen.push(e));
    s.remove('u1');
    expect(seen).toEqual([{ type: 'reset', userId: 'u1' }]);
    expect(() => s.require('u1')).toThrow(/Unknown user/);
  });
  it('unsubscribe stops events; a throwing listener never breaks a write', () => {
    const s = createStore();
    const seen: StoreEvent[] = [];
    const off = s.onChange((e) => seen.push(e));
    s.onChange(() => { throw new Error('bad listener'); });
    s.put(user('u1', '+447700900123'));
    off();
    s.put(user('u2', '+447700900456'));
    expect(seen).toHaveLength(1);
    expect(s.list()).toHaveLength(2);
  });
});
