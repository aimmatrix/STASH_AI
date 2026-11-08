import { describe, expect, it } from 'vitest';
import type { IsoDay, Persona, PersonaId, Txn } from '../src/types';
import { addDays, diffDays, weekStartOf, weekdayOf } from '../src/clock';
import { PERSONAS, PERSONA_LIST, getPersona } from '../src/fixtures/personas';
import {
  EVERYDAY_DESCRIPTION_PATTERNS, MAX_EVERYDAY_PER_DAY, generateDay, getAnchoredDescriptions,
  hash32, isEverydayDescription, mulberry32,
} from '../src/fixtures/generate';

const END_DAYS: IsoDay[] = ['2026-11-09', '2026-03-02'];

/** Recurring/story descriptions each persona may use (besides the everyday set). */
const RECURRING: Record<PersonaId, RegExp[]> = {
  sam: [/^ACME LTD SALARY$/, /^LANDLORD LTD RENT$/, /^LBH COUNCIL TAX$/, /^PUREGYM LTD$/, /^THREE MOBILE$/, /^APPLE\.COM\/BILL$/, /^NETFLIX\.COM$/, /^J SMITH$/],
  priya: [/^SLC STUDENT FINANCE$/, /^MUM$/, /^BEAN THERE CAFE LTD$/, /^STUDENT HALLS LTD RENT$/, /^SPOTIFY P[A-Z0-9]{5}$/, /^APPLE\.COM\/BILL$/, /^DUOLINGO$/, /^GIFFGAFF$/],
  jay: [/^ROOFOODS LTD$/, /^UBER BV$/, /^ADMIRAL INSURANCE$/, /^VODAFONE LTD$/, /^KLARNA\*ASOS$/, /^K AHMED$/],
  alex: [/^NORTHWIND PLC SALARY$/, /^NATIONWIDE MORTGAGE$/, /^OCTOPUS ENERGY$/, /^VIRGIN MEDIA$/, /^THE AA MEMBERSHIP$/, /^R JONES$/, /^CURRYS ONLINE$/, /^DISNEY PLUS$/],
};

const FOOD = /^(TESCO|SAINSBURYS|LIDL|PRET|GREGGS|COSTA|NANDOS|MCDONALDS|UBER \*EATS)/;
const TRANSPORT = /^(TFL|TRAINLINE|SHELL|UBER \*TRIP)/;
const SHOPPING = /^(AMAZON|PRIMARK|ARGOS|ASOS)/;

const isEveryday = (t: Txn) => isEverydayDescription(t.description);
const spend = (txns: Txn[]) => txns.filter((t) => t.amount < 0 && isEveryday(t));
// The welcome's "where it usually goes" uses the last 8 full Mon-Sun weeks.
const recent8 = (txns: Txn[], endDay: IsoDay) => {
  const to = addDays(weekStartOf(endDay), -1);
  const from = addDays(weekStartOf(endDay), -56);
  return txns.filter((t) => t.date >= from && t.date <= to);
};
const perWeek8 = (txns: Txn[], endDay: IsoDay, re?: RegExp) =>
  spend(recent8(txns, endDay)).filter((t) => !re || re.test(t.description)).reduce((s, t) => s - t.amount, 0) / 8 / 100; // pounds
const perWeek = (txns: Txn[], re?: RegExp) =>
  spend(txns).filter((t) => !re || re.test(t.description)).reduce((s, t) => s - t.amount, 0) / (365 / 7) / 100; // pounds

function byDay(txns: Txn[]): Map<IsoDay, Txn[]> {
  const m = new Map<IsoDay, Txn[]>();
  for (const t of txns) m.set(t.date, [...(m.get(t.date) ?? []), t]);
  return m;
}
const matching = (txns: Txn[], description: string) => txns.filter((t) => t.description === description);
const intervals = (days: IsoDay[]) => days.slice(1).map((d, i) => diffDays(days[i], d));

describe('generator primitives', () => {
  it('hash32 and mulberry32 are deterministic and in range', () => {
    expect(hash32('sam|2026-11-09')).toBe(hash32('sam|2026-11-09'));
    expect(hash32('a')).not.toBe(hash32('b'));
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('persona registry', () => {
  it('exposes four personas', () => {
    expect(PERSONA_LIST.map((p) => p.id)).toEqual(['sam', 'priya', 'jay', 'alex']);
    for (const p of PERSONA_LIST) expect(PERSONAS[p.id]).toBe(p);
    expect(getPersona('jay')).toBe(PERSONAS.jay);
    expect(getPersona('nobody')).toBeUndefined();
    expect(getPersona('toString')).toBeUndefined();
  });

  it.each(PERSONA_LIST.map((p) => [p.id, p] as const))('%s has well-formed metadata', (_id, p) => {
    expect(p.name.length).toBeGreaterThan(0);
    expect(Number.isInteger(p.seed)).toBe(true);
    expect(p.everyday.length).toBeGreaterThanOrEqual(6);
    expect(p.everyday.length).toBeLessThanOrEqual(10);
    for (const e of p.everyday) {
      expect(e.amount).toBeLessThan(0);
      expect(Number.isInteger(e.amount)).toBe(true);
      expect(isEverydayDescription(e.description)).toBe(true);
    }
    expect(p.expected.incomes.length).toBeGreaterThan(0);
    expect(p.expected.answers.length).toBeGreaterThan(0);
    for (const a of p.expected.answers) expect(p.expected.questionKinds).toContain(a.kind);
  });
});

describe.each(END_DAYS)('history ending %s', (endDay) => {
  describe.each(PERSONA_LIST.map((p) => [p.id, p] as const))('%s', (_id, p) => {
    const h = p.history(endDay);

    it('is deterministic', () => {
      expect(p.history(endDay)).toEqual(h);
    });

    it('covers endDay-365 .. endDay-1, sorted, ids unique and well-formed', () => {
      expect(h.length).toBeGreaterThan(300);
      const first = addDays(endDay, -365);
      const last = addDays(endDay, -1);
      expect(h[0].date >= first).toBe(true);
      expect(h[h.length - 1].date <= last).toBe(true);
      for (const t of h) {
        expect(t.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(t.date >= first && t.date <= last).toBe(true);
      }
      for (let i = 1; i < h.length; i++) expect(h[i].date >= h[i - 1].date).toBe(true);
      expect(new Set(h.map((t) => t.id)).size).toBe(h.length);
      for (const t of h) expect(t.id).toMatch(new RegExp(`^${p.id}-${t.date}-\\d+$`));
      // daily activity is present right at both ends of the window
      expect(h.some((t) => t.date === first)).toBe(true);
      expect(h.some((t) => t.date >= addDays(endDay, -3))).toBe(true);
    });

    it('has integer non-zero amounts and only allowed descriptions', () => {
      const allowed = [...EVERYDAY_DESCRIPTION_PATTERNS, ...RECURRING[p.id]];
      for (const t of h) {
        expect(Number.isInteger(t.amount)).toBe(true);
        expect(t.amount).not.toBe(0);
        expect(allowed.some((re) => re.test(t.description)), `unexpected description ${t.description}`).toBe(true);
      }
    });

    it('generateDay concatenates to history', () => {
      const days = new Set(h.map((t) => t.date));
      const rebuilt: Txn[] = [];
      for (let i = 365; i >= 1; i--) rebuilt.push(...generateDay(p, addDays(endDay, -i), endDay));
      expect(rebuilt).toEqual(h);
      expect(days.size).toBeGreaterThan(300);
    });

    it('has 0-4 everyday txns a day, busier at weekends, with cash as atm', () => {
      const perDay = new Map<IsoDay, number>();
      for (const t of h.filter(isEveryday)) perDay.set(t.date, (perDay.get(t.date) ?? 0) + 1);
      for (const n of perDay.values()) expect(n).toBeLessThanOrEqual(MAX_EVERYDAY_PER_DAY);
      let wk = 0, wkDays = 0, we = 0, weDays = 0;
      for (let i = 365; i >= 1; i--) {
        const d = addDays(endDay, -i);
        const n = perDay.get(d) ?? 0;
        if (weekdayOf(d) >= 6) { we += n; weDays++; } else { wk += n; wkDays++; }
      }
      expect(we / weDays).toBeGreaterThan(wk / wkDays);
      expect(Math.min(...[...Array(365).keys()].map((i) => perDay.get(addDays(endDay, -1 - i)) ?? 0))).toBe(0);
      const cash = h.filter((t) => t.description === 'CASH WITHDRAWAL');
      expect(cash.length).toBeGreaterThan(5);
      for (const c of cash) { expect(c.type).toBe('atm'); expect(Math.abs(c.amount) % 1000).toBe(0); }
      for (const t of h.filter((x) => isEveryday(x) && x.description !== 'CASH WITHDRAWAL')) expect(t.type).toBe('card');
    });
  });

  describe('weekly spend levels', () => {
    const range: Record<PersonaId, [number, number]> = { sam: [140, 210], priya: [90, 130], jay: [120, 170], alex: [250, 350] };
    for (const p of PERSONA_LIST) {
      it(`${p.id} usual discretionary week is realistic`, () => {
        const w = perWeek(p.history(endDay));
        expect(w).toBeGreaterThanOrEqual(range[p.id][0]);
        expect(w).toBeLessThanOrEqual(range[p.id][1]);
      });
    }
    // 8-week windows are noisy by design (seeded daily spend), so the welcome mix is
    // pinned only for the demo's default join day.
    it.runIf(endDay === '2026-11-09')('sam lands near Food 64, Transport 31, Shopping 28 a week (last 8 full weeks, as the welcome shows)', () => {
      const h = PERSONAS.sam.history(endDay);
      expect(Math.abs(perWeek8(h, endDay, FOOD) - 64)).toBeLessThan(12);
      expect(Math.abs(perWeek8(h, endDay, TRANSPORT) - 31)).toBeLessThan(8);
      expect(Math.abs(perWeek8(h, endDay, SHOPPING) - 28)).toBeLessThan(10);
    });
  });

  describe('ambiguities are present in the raw data', () => {
    it('sam: salary on the last working day, J SMITH in 8-10 months, Netflix price step, recurring sum', () => {
      const h = PERSONAS.sam.history(endDay);
      const salary = matching(h, 'ACME LTD SALARY');
      expect(salary.length).toBeGreaterThanOrEqual(11);
      for (const t of salary) {
        expect(t.amount).toBe(214000);
        expect(t.type).toBe('bacs');
        expect(t.counterparty).toBe('ACME LTD');
        expect(weekdayOf(t.date)).toBeLessThanOrEqual(5);
        // last working day: no later working day in the same month
        let d = addDays(t.date, 1);
        while (d.slice(0, 7) === t.date.slice(0, 7)) { expect(weekdayOf(d) >= 6).toBe(true); d = addDays(d, 1); }
      }
      const js = matching(h, 'J SMITH');
      const months = new Set(js.map((t) => t.date.slice(0, 7)));
      expect(months.size).toBe(js.length);
      expect(months.size).toBeGreaterThanOrEqual(8);
      expect(months.size).toBeLessThanOrEqual(10);
      for (const t of js) { expect(t.amount).toBe(20000); expect(t.type).toBe('faster_payment'); expect(t.counterparty).toBe('J SMITH'); }

      const nf = matching(h, 'NETFLIX.COM');
      expect(nf.every((t) => t.date.slice(8) === '20' && t.type === 'card')).toBe(true);
      expect(nf.slice(-4).map((t) => t.amount)).toEqual([-1299, -1299, -1299, -1299]);
      expect(nf.slice(0, -4).length).toBeGreaterThanOrEqual(7);
      expect(nf.slice(0, -4).every((t) => t.amount === -1099)).toBe(true);
      expect(1299 / 1099 - 1).toBeGreaterThan(0.15);

      const latest = (desc: string) => matching(h, desc).slice(-1)[0].amount;
      const monthly = ['LANDLORD LTD RENT', 'LBH COUNCIL TAX', 'PUREGYM LTD', 'THREE MOBILE', 'NETFLIX.COM', 'APPLE.COM/BILL']
        .reduce((s, d) => s - latest(d), 0);
      expect(monthly).toBe(85000 + 11800 + 2499 + 1800 + 1299 + 1099);
      expect(monthly).toBe(103497);
      expect(PERSONAS.sam.expected.obligations.reduce((s, o) => s + o.amount, 0)).toBe(103497);
      expect(PERSONAS.sam.expected.welcome).toEqual({ incomeWeekly: 49385, obligationsWeekly: 23884, budget: 23000 });
      // rent / council tax 12 times a year, on the 1st
      for (const d of ['LANDLORD LTD RENT', 'LBH COUNCIL TAX']) {
        const m = matching(h, d);
        expect(m.length === 12 || m.length === 13).toBe(true);
        expect(m.every((t) => t.date.endsWith('-01'))).toBe(true);
      }
    });

    it('priya: rent exactly quarterly (4 sightings), Duolingo weekly, café pay varies, MUM weekly, loan 3 a year', () => {
      const h = PERSONAS.priya.history(endDay);
      const rent = matching(h, 'STUDENT HALLS LTD RENT');
      expect(rent.length).toBe(4);
      expect(rent.every((t) => t.amount === -165000 && t.type === 'standing_order' && /-(03|06|09|12)-01$/.test(t.date))).toBe(true);
      for (const gap of intervals(rent.map((t) => t.date))) { expect(gap).toBeGreaterThanOrEqual(85); expect(gap).toBeLessThanOrEqual(97); }

      const duo = matching(h, 'DUOLINGO');
      expect(duo.length).toBeGreaterThanOrEqual(52);
      expect(intervals(duo.map((t) => t.date)).every((g) => g === 7)).toBe(true);
      expect(duo.every((t) => t.amount === -299 && weekdayOf(t.date) === 1)).toBe(true);

      const cafe = matching(h, 'BEAN THERE CAFE LTD');
      expect(cafe.length).toBeGreaterThanOrEqual(26);
      expect(intervals(cafe.map((t) => t.date)).every((g) => g === 14)).toBe(true);
      expect(cafe.every((t) => weekdayOf(t.date) === 4 && t.amount >= 14000 && t.amount <= 26000)).toBe(true);
      expect(new Set(cafe.map((t) => t.amount)).size).toBeGreaterThan(15);

      const mum = matching(h, 'MUM');
      expect(intervals(mum.map((t) => t.date)).every((g) => g === 7)).toBe(true);
      expect(mum.every((t) => t.amount === 5000 && t.type === 'standing_order' && t.counterparty === 'MUM' && weekdayOf(t.date) === 5)).toBe(true);

      const slc = matching(h, 'SLC STUDENT FINANCE');
      expect(slc.length).toBe(3);
      expect(slc.map((t) => t.date.slice(5)).sort()).toEqual(['01-06', '04-21', '09-23']);
      expect(slc.every((t) => t.type === 'bacs' && t.counterparty === 'SLC' && t.amount >= 290000)).toBe(true);

      // two music services every month
      const spotify = h.filter((t) => t.description.startsWith('SPOTIFY P'));
      const apple = matching(h, 'APPLE.COM/BILL');
      expect(spotify.length).toBeGreaterThanOrEqual(12);
      expect(apple.length).toBeGreaterThanOrEqual(12);
      expect(spotify.every((t) => t.amount === -599) && apple.every((t) => t.amount === -599 && t.counterparty === 'Apple Music')).toBe(true);
      expect(new Set(spotify.map((t) => t.description)).size).toBeGreaterThan(1); // the ref varies
      expect(matching(h, 'GIFFGAFF').every((t) => t.amount === -1000 && t.type === 'direct_debit' && t.date.endsWith('-08'))).toBe(true);
    });

    it('jay: payouts weekly with zero-income weeks, K AHMED twice, Klarna plan, ASOS refund', () => {
      const h = PERSONAS.jay.history(endDay);
      const roo = matching(h, 'ROOFOODS LTD');
      const uber = matching(h, 'UBER BV');
      expect(roo.every((t) => weekdayOf(t.date) === 2 && t.amount >= 9000 && t.amount <= 52000 && t.type === 'bacs')).toBe(true);
      expect(uber.every((t) => weekdayOf(t.date) === 3 && t.amount >= 9000 && t.amount <= 40000 && t.type === 'bacs')).toBe(true);
      // some Tuesdays / Wednesdays have no payout (about 1 in 6 / 1 in 5)
      const tuesdays = Array.from({ length: 365 }, (_, i) => addDays(endDay, -1 - i)).filter((d) => weekdayOf(d) === 2);
      const missRoo = 1 - roo.length / tuesdays.length;
      expect(missRoo).toBeGreaterThan(0.08);
      expect(missRoo).toBeLessThan(0.3);
      // zero-income weeks (Mon-Sun, fully inside the window, no payout from either platform)
      const payDays = new Set([...roo, ...uber].map((t) => weekStartOf(t.date)));
      const first = addDays(endDay, -365);
      const last = addDays(endDay, -1);
      let zeroWeeks = 0;
      for (let ws = weekStartOf(addDays(first, 6)); addDays(ws, 6) <= last; ws = addDays(ws, 7)) {
        if (!payDays.has(ws)) zeroWeeks++;
      }
      expect(zeroWeeks).toBeGreaterThanOrEqual(1);
      expect(new Set(roo.map((t) => t.amount)).size).toBeGreaterThan(20); // varies a lot

      const ahmed = matching(h, 'K AHMED');
      expect(ahmed.map((t) => diffDays(t.date, endDay))).toEqual([150, 60]);
      expect(ahmed.every((t) => t.amount === 30000 && t.type === 'faster_payment' && t.counterparty === 'K AHMED')).toBe(true);

      const klarna = matching(h, 'KLARNA*ASOS');
      expect(klarna.map((t) => diffDays(t.date, endDay))).toEqual([56, 42, 28, 14]);
      expect(klarna.every((t) => t.amount === -3300 && t.type === 'card')).toBe(true);
      // the plan's last two payments fall on endDay and endDay + 14 (generateDay with the same anchor)
      const after = [0, 14].flatMap((n) => generateDay(PERSONAS.jay, addDays(endDay, n), endDay)).filter((t) => t.description === 'KLARNA*ASOS');
      expect(after.length).toBe(2);
      expect(generateDay(PERSONAS.jay, addDays(endDay, 28), endDay).some((t) => t.description === 'KLARNA*ASOS')).toBe(false);
      expect(klarna.length + after.length).toBe(6);

      const asos = matching(h, 'ASOS.COM');
      const debit = asos.find((t) => t.amount === -4500)!;
      const credit = asos.find((t) => t.amount === 4500)!;
      expect(debit && credit).toBeTruthy();
      expect(credit.type).toBe('card');
      expect(asos.filter((t) => t.amount > 0).length).toBe(1);
      expect(diffDays(debit.date, credit.date)).toBeGreaterThan(0);
      expect(diffDays(debit.date, credit.date)).toBeLessThanOrEqual(60);
      expect(diffDays(debit.date, endDay)).toBe(21);
      expect(diffDays(credit.date, endDay)).toBe(10);
      expect(h.some((t) => t.type === 'refund')).toBe(false);

      expect(h.filter((t) => t.description.startsWith('SHELL ')).length).toBeGreaterThan(20);
      expect(matching(h, 'ADMIRAL INSURANCE').every((t) => t.amount === -6800 && t.date.endsWith('-02'))).toBe(true);
      expect(matching(h, 'VODAFONE LTD').every((t) => t.amount === -2500 && t.date.endsWith('-22'))).toBe(true);
    });

    it('alex: four-weekly salary, AA once, Currys once, Disney+ stopped, R JONES monthly', () => {
      const h = PERSONAS.alex.history(endDay);
      const sal = matching(h, 'NORTHWIND PLC SALARY');
      expect(sal.length === 13 || sal.length === 14).toBe(true);
      expect(intervals(sal.map((t) => t.date)).every((g) => g === 28)).toBe(true);
      expect(sal.every((t) => t.amount === 305000 && t.type === 'bacs' && weekdayOf(t.date) === 5 && t.counterparty === 'NORTHWIND PLC')).toBe(true);

      const aa = matching(h, 'THE AA MEMBERSHIP');
      expect(aa.length).toBe(1);
      expect(aa[0].amount).toBe(-15900);
      expect(diffDays(aa[0].date, endDay)).toBe(150);
      const currys = matching(h, 'CURRYS ONLINE');
      expect(currys.length).toBe(1);
      expect(currys[0].amount).toBe(-90000);
      expect(diffDays(currys[0].date, endDay)).toBe(42);

      const disney = matching(h, 'DISNEY PLUS');
      expect(disney.length).toBeGreaterThanOrEqual(8);
      expect(disney.every((t) => t.amount === -799 && t.date.endsWith('-11'))).toBe(true);
      const sinceLast = diffDays(disney[disney.length - 1].date, endDay);
      expect(sinceLast).toBeGreaterThanOrEqual(60);
      expect(sinceLast).toBeLessThanOrEqual(90);

      const rj = matching(h, 'R JONES');
      expect(rj.length === 12 || rj.length === 13).toBe(true);
      expect(rj.every((t) => t.amount === -65000 && t.type === 'standing_order' && t.counterparty === 'R JONES' && t.date.endsWith('-02'))).toBe(true);
      expect(matching(h, 'NATIONWIDE MORTGAGE').every((t) => t.amount === -112000 && t.date.endsWith('-01'))).toBe(true);
      expect(matching(h, 'OCTOPUS ENERGY').every((t) => t.amount === -11000 && t.date.endsWith('-14'))).toBe(true);
      expect(matching(h, 'VIRGIN MEDIA').every((t) => t.amount === -3200 && t.date.endsWith('-09'))).toBe(true);
    });
  });
});

describe('histories with different endDays agree', () => {
  const a: IsoDay = '2026-11-09';
  const b: IsoDay = '2026-11-16';
  // Overlap: every day both histories cover.
  const overlapStart = addDays(b, -365);
  const overlapEnd = addDays(a, -1);

  it.each(PERSONA_LIST.map((p) => [p.id, p] as const))('%s: identical on every overlapping day, bar its anchored descriptions', (_id, p: Persona) => {
    const anchored = new Set(getAnchoredDescriptions(p.id));
    const da = byDay(p.history(a));
    const db = byDay(p.history(b));
    let checked = 0;
    for (let d = overlapStart; d <= overlapEnd; d = addDays(d, 1)) {
      const ta = (da.get(d) ?? []).filter((t) => !anchored.has(t.description));
      const tb = (db.get(d) ?? []).filter((t) => !anchored.has(t.description));
      expect(tb, `day ${d}`).toEqual(ta);
      checked++;
    }
    expect(checked).toBe(diffDays(overlapStart, overlapEnd) + 1);
  });

  it('only the documented descriptions are anchored to endDay', () => {
    expect(getAnchoredDescriptions('sam')).toEqual(['NETFLIX.COM']);
    expect(getAnchoredDescriptions('priya')).toEqual([]);
    expect([...getAnchoredDescriptions('jay')].sort()).toEqual(['ASOS.COM', 'K AHMED', 'KLARNA*ASOS']);
    expect([...getAnchoredDescriptions('alex')].sort()).toEqual(['CURRYS ONLINE', 'DISNEY PLUS', 'THE AA MEMBERSHIP']);
  });

  it('anchored items actually move with endDay', () => {
    const jay = PERSONAS.jay;
    const ka = (e: IsoDay) => matching(jay.history(e), 'K AHMED').map((t) => t.date);
    expect(ka(a)).not.toEqual(ka(b));
    const alex = PERSONAS.alex;
    const cu = (e: IsoDay) => matching(alex.history(e), 'CURRYS ONLINE').map((t) => t.date);
    expect(cu(a)).toEqual([addDays(a, -42)]);
    expect(cu(b)).toEqual([addDays(b, -42)]);
  });

  it('sam: Netflix amounts agree between these two endDays (no payment crosses the step)', () => {
    const nf = (e: IsoDay) => matching(PERSONAS.sam.history(e), 'NETFLIX.COM').filter((t) => t.date >= overlapStart && t.date <= overlapEnd);
    expect(nf(b)).toEqual(nf(a));
  });

  it('sam: the Netflix price step moves when a payment crosses endDay', () => {
    // Nov 20 is the next payment: histories ending on/before it have Oct 20 as the newest payment; one ending on Nov 21 has Nov 20.
    const nf = (e: IsoDay) => matching(PERSONAS.sam.history(e), 'NETFLIX.COM');
    const early = nf('2026-11-20');
    const late = nf('2026-11-21');
    expect(early.slice(-1)[0].date).toBe('2026-10-20');
    expect(late.slice(-1)[0].date).toBe('2026-11-20');
    expect(late.slice(-4).every((t) => t.amount === -1299)).toBe(true);
    expect(late.slice(-5)[0].amount).toBe(-1099);
  });
});

describe('generateDay without an anchor', () => {
  it('is deterministic, emits no one-off story beats, and uses the latest prices', () => {
    for (const p of PERSONA_LIST) {
      expect(generateDay(p, '2026-11-20')).toEqual(generateDay(p, '2026-11-20'));
    }
    const sam = generateDay(PERSONAS.sam, '2026-11-20').find((t) => t.description === 'NETFLIX.COM');
    expect(sam?.amount).toBe(-1299);
    for (let i = 0; i < 400; i++) {
      const day = addDays('2025-10-01', i);
      expect(generateDay(PERSONAS.alex, day).some((t) => t.description === 'THE AA MEMBERSHIP' || t.description === 'CURRYS ONLINE')).toBe(false);
      expect(generateDay(PERSONAS.jay, day).some((t) => t.description === 'K AHMED' || t.description === 'KLARNA*ASOS')).toBe(false);
    }
  });

  it('throws for a persona that was not built with definePersona', () => {
    const stray = { ...PERSONAS.sam, id: 'zed' as PersonaId };
    expect(() => generateDay(stray, '2026-11-09')).toThrow(/definePersona/);
  });
});
