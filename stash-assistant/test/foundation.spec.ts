import { describe, expect, it } from 'vitest';
import { formatMoney, formatExact, parseMoney, floorToPound, ceilToPound } from '../src/money';
import { addDays, createClock, diffDays, formatDayShort, isQuietHours, londonAt, toIsoDay, weekStartOf, weekdayOf } from '../src/clock';
import { createStore, newUserState, normalisePhone } from '../src/store/store';

describe('money', () => {
  it('formats whole pounds from £10, pence below', () => {
    expect(formatMoney(26000)).toBe('£260');
    expect(formatMoney(123400)).toBe('£1,234');
    expect(formatMoney(450)).toBe('£4.50');
    expect(formatMoney(500)).toBe('£5');
    expect(formatMoney(2499)).toBe('£25');
    expect(formatMoney(-450)).toBe('-£4.50');
    expect(formatExact(1299)).toBe('£12.99');
    expect(formatExact(85000)).toBe('£850');
  });
  it('rounds to pounds', () => {
    expect(floorToPound(23032)).toBe(23000);
    expect(ceilToPound(2001)).toBe(2100);
  });
  it('parses amounts from text', () => {
    expect(parseMoney('spent £12 on lunch')).toBe(1200);
    expect(parseMoney('£4.50 coffee')).toBe(450);
    expect(parseMoney('4.50 coffee')).toBe(450);
    expect(parseMoney('save £1,200 by june')).toBe(120000);
    expect(parseMoney('20 quid')).toBe(2000);
    expect(parseMoney('£2k holiday')).toBe(200000);
    expect(parseMoney('hello')).toBeNull();
  });
});

describe('clock', () => {
  it('does calendar maths across the October clock change', () => {
    expect(addDays('2026-10-24', 7)).toBe('2026-10-31');
    expect(diffDays('2026-10-19', '2026-10-26')).toBe(7);
    expect(weekStartOf('2026-11-08')).toBe('2026-11-02');
    expect(weekdayOf('2026-11-09')).toBe(1);
    expect(formatDayShort('2026-11-14')).toBe('Sat 14 Nov');
  });
  it('maps London wall time to instants in BST and GMT', () => {
    expect(londonAt('2026-07-01', '08:30').toISOString()).toBe('2026-07-01T07:30:00.000Z');
    expect(londonAt('2026-11-09', '08:30').toISOString()).toBe('2026-11-09T08:30:00.000Z');
    expect(toIsoDay(new Date('2026-07-01T23:30:00Z'))).toBe('2026-07-02');
  });
  it('knows quiet hours', () => {
    expect(isQuietHours(londonAt('2026-11-09', '21:30'))).toBe(true);
    expect(isQuietHours(londonAt('2026-11-09', '07:59'))).toBe(true);
    expect(isQuietHours(londonAt('2026-11-09', '08:00'))).toBe(false);
  });
  it('is virtual', () => {
    const c = createClock('2026-11-09T09:00:00.000Z');
    c.advanceMinutes(90);
    expect(c.now().toISOString()).toBe('2026-11-09T10:30:00.000Z');
  });
});

describe('store', () => {
  it('keeps users in memory and emits changes', () => {
    const s = createStore();
    const events: string[] = [];
    s.onChange((e) => events.push(e.type));
    const u = newUserState({ userId: 'u1', name: 'Sam', phone: '07700 900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    s.put(u);
    expect(s.findByPhone('whatsapp:+447700900123')?.profile.userId).toBe('u1');
    expect(normalisePhone('+44 7700 900123')).toBe('+447700900123');
    s.remove('u1');
    expect(s.list()).toHaveLength(0);
    expect(events).toEqual(['state', 'reset']);
  });
});
