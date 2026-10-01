// Stress G: Atlas plan_day parity. The server sanitiser (supabase/functions/_shared/
// atlasResponse.ts sanitizeActionProposal) and the client parser (lib/api/geminiWrapper.ts
// parseActionProposal) are two implementations of one contract: whatever the server
// lets through, the client must read the same way, and whatever the server drops the
// client must drop too (a card the client shows but the server never sanitised, or the
// reverse, is a card with a number nobody validated).
//
// 6,000 seeded garbage proposals: dates ("2026-02-31", "2026-13-01", "2026-1-5",
// " 2026-10-10", Arabic-Indic digits, datetimes, numbers, objects), amounts (30, "30",
// NaN, ±Infinity, 0, -1, 1e21, 0.001, 100000001, "0x10", arrays) and labels (newlines,
// tabs, RTL marks, emoji, 61+ characters, whitespace, objects, arrays), in every
// supported currency. The date WINDOW is a server-only rule (the client has none: the
// card applies the real window), so strict parity is checked without a clock and the
// window is checked separately as "server rejects => out of the window".

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { SUPPORTED_CURRENCIES } from '../../constants/Currencies';
import { parseActionProposal, PLAN_LABEL_MAX as CLIENT_LABEL_MAX, PLAN_LABEL_DEFAULT } from '../../lib/api/geminiWrapper';
import { PLAN_LABEL_MAX, PLAN_MAX_DAYS_AHEAD, sanitizeActionProposal } from '../../supabase/functions/_shared/atlasResponse';
import { buildAtlasPlansContext } from '../../lib/atlasPlansContext';
import { planDayView, samePlanDayView, type PlanDayCheck } from '../../lib/planDayCard';
import { deriveSafeToSpend, type PlannedDay } from '../../lib/safeToSpend';
import { previewPlannedDay } from '../../lib/spendPlans';
import type { LoadedSafeToSpendInputs } from '../../lib/safeToSpendInputs';
import {
    RANGE_END, RANGE_START, baseInputs, check, genProfile, keyFromNumber, localAt, localNumber, numberFromKey, runProperty, type Rng,
} from './plansStressKit';

const CURRENCIES = Object.keys(SUPPORTED_CURRENCIES);
const stats: Record<string, number> = {};
const bump = (k: string): void => { stats[k] = (stats[k] ?? 0) + 1; };

const DATES: unknown[] = [
    '2026-10-10', '2026-10-10', '2026-10-10', '2026-12-31', '2028-02-29', '2026-02-29', '2026-02-31', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-5', '2026-10-1',
    ' 2026-10-10', '2026-10-10 ', '\t2026-10-10\n', '٢٠٢٦-١٠-١٠', '2026-10-10T12:00:00Z', '2026-10-10T00:00:00', '20261010', '2026/10/10', '10/10/2026', '+002026-10-10',
    '0000-01-01', '9999-12-31', '', '   ', 'tonight', null, undefined, 20261010, true, {}, [], ['2026-10-10'], '2026-10-10​', '２０２６-１０-１０',
];
const AMOUNTS: unknown[] = [
    30, 30, 30.456, 1234.5, '30', ' 30 ', '30.005', '1.005', 0.005, 0.004, 0.001, 0.5, 0, -0, -1, '0', '', ' ', 'abc', 'Infinity', NaN, Infinity, -Infinity, 1e21, 1e300,
    100_000_000, 100_000_001, 1_000_000, 1_000_000.004, 1_000_000.01, 999_999.995, '1e3', '0x10', '0b11', '٣٠', true, false, null, undefined, [], [30], {}, { valueOf: () => 30 },
    2.675, 1.255, 8.345, 15000.5, 0.0049, 4.9999999,
];
const LABELS: unknown[] = [
    'Night out', 'Night out', '', '   ', ' a\nb\tc ', '\n\t', '\u0000\u001f\u007f', 'x'.repeat(60), 'x'.repeat(61), 'x'.repeat(200), `${'a'.repeat(59)}😀`, `${'a'.repeat(58)}😀😀`, '🎉'.repeat(40),
    'RLM‏ x', 'LRM‎ x', '‮RLO‬', '​', ' nbsp ', ' sep ', 'a  b   c', 'ملاحظة', '{label}', '$&', null, undefined, 5, {}, ['x'], true,
    'é' + 'x'.repeat(58), 'family 👩‍👩‍👧‍👦 '.repeat(8),
];

/** Mostly-plausible values, so a good share of proposals is ACCEPTED and its fields get compared. */
const SANE_DATES: unknown[] = ['2026-10-10', '2026-10-11', '2026-12-31', '2028-02-29', ' 2026-10-10 '];
const SANE_AMOUNTS: unknown[] = [30, 12.5, '45', 30.456, 1234.5, 2.675, 1.005, 15000.5, 0.005, 999_999.995, 5_000_000];

function garbage(rng: Rng): Record<string, unknown> {
    const p: Record<string, unknown> = { kind: rng.chance(0.97) ? 'plan_day' : rng.pick(['plan_days', 'PLAN_DAY', '', null]) };
    if (rng.chance(0.97)) p.date = rng.chance(0.5) ? rng.pick(SANE_DATES) : rng.pick(DATES);
    if (rng.chance(0.97)) p.amount = rng.chance(0.5) ? rng.pick(SANE_AMOUNTS) : rng.pick(AMOUNTS);
    if (rng.chance(0.9)) p.label = rng.pick(LABELS);
    if (rng.chance(0.1)) p.note = 'ignored extra field';
    return p;
}

describe('G. plan_day: server sanitiser and client parser agree', () => {
    it('accept / reject and every accepted field are identical, 6,000 garbage proposals', () => {
        runProperty('atlasParity', 110_000_000, 6000, ({ rng, repro }) => {
            const currency = rng.pick(CURRENCIES);
            const raw = garbage(rng);
            repro({ currency, raw: JSON.stringify(raw, (_k, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v)) });
            const server = sanitizeActionProposal(raw, { currencyCode: currency });
            const client = parseActionProposal(raw, currency);
            check((server === null) === (client === null), 'one side accepted what the other rejected', { server, client });
            bump(server ? 'parity.accepted' : 'parity.rejected');
            if (!server || !client) return;
            check(JSON.stringify(server) === JSON.stringify(client), 'accepted proposals differ', { server, client });
            // Whatever is accepted is a safe card: a real date, a positive amount on the currency's grid, one clean line.
            const s = server as { date: string; amount: number; label: string };
            check(/^\d{4}-\d{2}-\d{2}$/.test(s.date) && numberFromKey(s.date) === numberFromKey(keyFromNumber(numberFromKey(s.date))), 'accepted date is not a real calendar day', { s });
            check(Number.isFinite(s.amount) && s.amount > 0, 'accepted amount not positive', { s });
            const digits = currency === 'NGN' ? 0 : currency === 'OMR' ? 3 : 2;
            check(Math.abs(s.amount * 10 ** digits - Math.round(s.amount * 10 ** digits)) < 1e-6, 'accepted amount is off the currency grid', { s, currency });
            check(s.label.length > 0 && s.label.length <= PLAN_LABEL_MAX && PLAN_LABEL_MAX === CLIENT_LABEL_MAX, 'label length', { s });
            check(!/[\u0000-\u001f\u007f]/.test(s.label) && s.label === s.label.trim() && !/\s{2}/.test(s.label), 'label not one clean line', { label: s.label });
            check(!/[\ud800-\udbff]$/.test(s.label), 'label ends in half a surrogate pair', { label: s.label });
            if (s.label === PLAN_LABEL_DEFAULT) bump('parity.defaultLabel');
            if (s.label.length >= 55) bump('parity.longLabel');
        });
    });

    it('the server\'s date window is the only extra rule: a server rejection of an otherwise valid plan is out of [today, today + 62]', () => {
        runProperty('atlasWindow', 120_000_000, 4000, ({ rng, repro }) => {
            const today = keyFromNumber(rng.int(20_000, 21_000));
            const offset = rng.int(-80, 90);
            const date = keyFromNumber(numberFromKey(today) + offset);
            const raw = { kind: 'plan_day', date, amount: rng.pick([10, 55.5, 1000]), label: 'Out' };
            repro({ today, date, offset });
            const withClock = sanitizeActionProposal(raw, { currencyCode: 'GBP', today });
            const without = sanitizeActionProposal(raw, { currencyCode: 'GBP' });
            const client = parseActionProposal(raw, 'GBP');
            check(without !== null && client !== null && JSON.stringify(without) === JSON.stringify(client), 'valid plan must parse on both sides', { without, client });
            const inside = offset >= 0 && offset <= PLAN_MAX_DAYS_AHEAD;
            check((withClock !== null) === inside, 'the server window is not [today, today + PLAN_MAX_DAYS_AHEAD]', { offset, withClock });
            if (withClock) check(JSON.stringify(withClock) === JSON.stringify(client), 'the card differs from what the server sent', { withClock, client });
            // No clock at all = no window (direct callers); the UTC-day fallback keeps a day of slack either side.
            const nowMs = Date.parse(`${today}T00:30:00Z`);
            const fallback = sanitizeActionProposal(raw, { currencyCode: 'GBP', nowMs });
            const insideFallback = offset >= -1 && offset <= PLAN_MAX_DAYS_AHEAD;
            check((fallback !== null) === insideFallback, 'the nowMs fallback window is wrong', { offset, fallback });
            bump('window.checked');
        });
    });
});

describe('G+. what Atlas is told and what the plan card offers', () => {
    it('buildAtlasPlansContext: planned days, usual daily, plan room and "unknown is omitted" against plain arithmetic', () => {
        runProperty('atlasContext', 130_000_000, 3000, ({ rng, repro }) => {
            const nowNum = rng.int(RANGE_START, RANGE_END);
            const now = localAt(nowNum, rng.pick([0, 12, 23]), rng.int(0, 59));
            const stretch = rng.chance(0.1);
            const profile = genProfile(rng, nowNum, { stretch, budget: rng.money(100, 4000) });
            const base = baseInputs(profile, now);
            const r0 = deriveSafeToSpend(base);
            const n = Math.max(1, localNumber(r0.payCycle.nextPayday) - nowNum);
            const plans: PlannedDay[] = [];
            for (let i = 0, k = rng.pick([0, 1, 2, 3]); i < k; i++) {
                const date = keyFromNumber(nowNum + rng.int(0, n - 1));
                if (!plans.some(p => p.date === date)) plans.push({ date, amount: rng.money(1, Math.max(2, r0.dailyAllowance * n * 0.9)), id: `p${i}` });
            }
            const result = deriveSafeToSpend({ ...base, plannedDays: plans });
            const { now: _omit, ...engineInputs } = base;
            const inputs = { ...engineInputs, plannedDays: plans, spendPlans: [], planHistory: { transactions: [], complete: true }, activeComeback: null } as unknown as LoadedSafeToSpendInputs;
            repro({ profile, now: now.toString(), plans, stretch });
            const ctx = buildAtlasPlansContext({ result, inputs, activeRunway: false, now, currencyCode: 'GBP' });

            if (result.isStretchMode) { check(JSON.stringify(ctx) === JSON.stringify({ plans_supported: false }), 'stretch: only plans_supported:false', { ctx }); return; }
            check(buildAtlasPlansContext({ result, inputs, activeRunway: true, now }).plans_supported === false, 'a runway user has no plan entry');
            check(Object.keys(buildAtlasPlansContext({ result, inputs, activeRunway: false, runwayUnknown: true, now })).length === 0, 'an unknown runway sends nothing');
            check(Object.keys(buildAtlasPlansContext({ result: null, inputs, activeRunway: false, now })).length === 0, 'no result sends nothing');

            const inWindow = plans.filter(p => numberFromKey(p.date) >= nowNum && numberFromKey(p.date) <= nowNum + n - 1).sort((a, b) => (a.date < b.date ? -1 : 1));
            check(JSON.stringify(ctx.planned_days) === JSON.stringify(inWindow.map(p => ({ date: p.date, label: null, amount: p.amount }))), 'planned_days != the in-window plans, ascending', { got: ctx.planned_days, want: inWindow });
            check(ctx.usual_daily === r0.dailyAllowance, 'usual_daily != the plan-less number', { got: ctx.usual_daily, want: r0.dailyAllowance });
            // The room for today: the whole pool minus the OTHER plans, keeping every other day at half the usual pace.
            const todayKey = keyFromNumber(nowNum);
            const others = inWindow.filter(p => p.date !== todayKey);
            const raw = r0.dailyAllowance * n - others.reduce((t, p) => t + p.amount, 0) - Math.max(0, n - others.length - 1) * r0.dailyAllowance / 2;
            const want = Math.max(0, raw);
            check(typeof ctx.plan_room_today === 'number' && ctx.plan_room_today <= want + 1e-6 && ctx.plan_room_today >= want - 0.01 - 1e-6, 'plan_room_today != the half-pace room', { got: ctx.plan_room_today, want });
            check(ctx.plans_supported === true, 'supported user');
            check(!('comeback' in ctx), 'no comeback started: the field is omitted, never null/0');
            bump('context.checked');
        });
    });

    it('planDayView: ready cards always write a plan that fits, say what they write, and re-derive to the same view', () => {
        runProperty('planDayView', 140_000_000, 4000, ({ rng, repro }) => {
            const factor = rng.pick([100, 100, 1000]);
            const todayNum = rng.int(RANGE_START, RANGE_END);
            const n = rng.pick([1, 2, 3, 7, 13, 30]);
            const base = Math.round(rng.float(0.5, 90) * factor) / factor;
            const now = localAt(todayNum, rng.pick([0, 12, 23]), rng.int(0, 59));
            const plans: PlannedDay[] = [];
            const checkInput: PlanDayCheck = { now, supported: true, unsupportedReason: null, base: { allowanceWithoutPlans: base, payCycle: { daysRemaining: n }, isStretchMode: false }, plans, minorUnitFactor: factor, homeCurrency: factor === 1000 ? 'OMR' : 'GBP' };
            for (let i = 0, k = rng.pick([0, 0, 1, 2]); i < k; i++) {
                const date = keyFromNumber(todayNum + rng.int(0, n - 1));
                if (plans.some(p => p.date === date)) continue;
                const room = previewPlannedDay(checkInput.base!, date, 0, plans, { now, minorUnitFactor: factor }).maxAmount;
                if (room > 0) plans.push({ date, amount: Math.round(room * rng.float(0.2, 1) * factor) / factor || room });
            }
            const date = keyFromNumber(todayNum + rng.int(-2, n + 2));
            const amount = Math.round(rng.float(0.01, base * n * 1.4 + 1) * factor) / factor;
            repro({ base, n, factor, plans, date, amount });
            const view = planDayView(checkInput, { date, amount });
            const offset = numberFromKey(date) - todayNum;
            if (offset < 0 || offset > n - 1) { check(view.kind === 'outside', 'a day outside today..payday-1 must be "outside"', { view }); return; }
            if (view.kind !== 'ready') { check(view.kind === 'no_room', 'an in-window day is ready or has no room', { view }); bump('card.noRoom'); return; }
            const half = 0.5 / factor;
            const room = previewPlannedDay(checkInput.base!, date, 0, plans, { now, minorUnitFactor: factor }).maxAmount;
            check(view.amount > 0 && view.amount <= room + half, 'the card would write more than the room', { view, room });
            check(view.capped === (amount > room + 1e-9), 'capped must mean the asked amount was over the room', { view, room, amount });
            if (view.capped) check(Math.abs(view.amount - room) < 1e-9 && view.requestedAmount === amount, 'a capped card writes exactly the room ("Plan £75")', { view, room });
            else check(Math.abs(view.amount - amount) < 1e-9, 'an uncapped card writes what was asked', { view });
            const written = previewPlannedDay(checkInput.base!, date, view.amount, plans, { now, minorUnitFactor: factor });
            check(written.fits && Math.abs(written.otherDaily - view.otherDaily) < 1e-9 && written.otherDays === view.otherDays, 'the card\'s other-days line is not what the write produces', { view, written });
            check(view.dayLabel === (offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : 'date'), 'dayLabel', { view, offset });
            // Re-deriving from the written amount gives the same card (what the confirm compares), and a moved number differs.
            const again = planDayView(checkInput, { date, amount: view.amount });
            check(again.kind === 'ready' && samePlanDayView(view, again, factor), 'the confirm re-derive differs from the card', { view, again });
            if (again.kind === 'ready' && view.otherDays > 0) check(!samePlanDayView(view, { ...again, otherDaily: again.otherDaily + 2 * half + 0.01 }, factor), 'a moved other-days number must not match');
            bump('card.ready');
            if (view.capped) bump('card.capped');
        });
    });
});

it('atlas parity reaches the states it claims to (coverage floor)', () => {
    console.log('plansStressAtlas', JSON.stringify(stats));
    expect(stats['parity.accepted']).toBeGreaterThan(1500);
    expect(stats['parity.rejected']).toBeGreaterThan(800);
    expect(stats['parity.defaultLabel']).toBeGreaterThan(50);
    expect(stats['parity.longLabel']).toBeGreaterThan(20);
    expect(stats['window.checked']).toBe(4000);
    expect(stats['context.checked']).toBeGreaterThan(2000);
    expect(stats['card.ready']).toBeGreaterThan(1000);
    expect(stats['card.capped']).toBeGreaterThan(200);
    expect(stats['card.noRoom']).toBeGreaterThan(100);
});
