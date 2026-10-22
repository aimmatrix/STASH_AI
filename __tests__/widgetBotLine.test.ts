// What the Stash Bot Home Screen widget says (lib/widgetBotLine.ts): the nudge's own line where it
// names something, and a line about THIS user where it would have been generic.
import fs from 'fs';
import path from 'path';

import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { stripIsolates } from '../lib/currencyBidi';
import { NUDGE_LINES, type StashBotNudge, type StashBotNudgeKind } from '../lib/stashBot/nudges';
import {
    ASLEEP_FROM_HOUR,
    ASLEEP_UNTIL_HOUR,
    TIRED_FROM_MINUTE,
    WIDGET_LINES,
    allWidgetLineSources,
    nextStage,
    nightLines,
    specificLine,
    type WidgetLineFacts,
} from '../lib/widgetBotLine';

process.env.TZ = 'Europe/London';

const at = (h: number, day = 21) => new Date(2026, 9, day, h, 0); // 21 Oct 2026 is a Wednesday
const nudge = (kind: StashBotNudgeKind, line = 'NUDGE'): StashBotNudge => ({ id: kind, reaction: 'wave', line, analyticsKey: kind });
const facts = (over: Partial<WidgetLineFacts> = {}): WidgetLineFacts => ({
    now: at(12), seed: 42, family: 'warm', loggedToday: true, streakDays: 0, goals: [], bills: [],
    pet: { stage: 'teen', lifetime: 1200, look: { colour: 'cloud', led: 'green', face: 'dots', wear: {} } }, hideMoney: false, ...over,
});
const fill = (key: keyof typeof WIDGET_LINES, vars: Record<string, string>) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), WIDGET_LINES[key] as string);

afterEach(() => setActiveTranslationLanguage('en'));

describe('nothing logged yet', () => {
    it('says what to log by the time of day', () => {
        expect(specificLine(nudge('log_today'), facts({ loggedToday: false, now: at(9) }))).toBe(WIDGET_LINES.morning);
        expect(specificLine(nudge('log_today'), facts({ loggedToday: false, now: at(13) }))).toBe(WIDGET_LINES.midday);
        expect(specificLine(nudge('log_today'), facts({ loggedToday: false, now: at(19) }))).toBe(WIDGET_LINES.evening);
    });

    it('with a streak on the line, says so, with the number', () => {
        expect(specificLine(nudge('log_today'), facts({ loggedToday: false, streakDays: 6 }))).toBe(fill('streakAtRisk', { '{n}': '6' }));
    });
});

describe('nothing to say → a fact about this user', () => {
    const hello = nudge('hello');

    it('a streak', () => {
        const f = facts({ streakDays: 6, pet: null });
        expect(specificLine(hello, { ...f, now: at(12, 21) })).toBe(fill('streak', { '{n}': '6' }));
    });

    it('a goal in progress, as a percentage (never an amount) and named', () => {
        const f = facts({ pet: null, loggedToday: false, goals: [{ id: 'g', name: 'Holiday', current: 640, target: 1000 }], now: at(12, 22) });
        const line = specificLine(hello, f);
        expect(stripIsolates(line)).toBe(fill('goal', { '{goal}': 'Holiday', '{pct}': '64' }));
        expect(line).not.toMatch(/£|640|1000/);
    });

    it('leaves a goal that is nearly done to the nudge, and one barely started', () => {
        const near = facts({ pet: null, loggedToday: false, goals: [{ id: 'g', name: 'Holiday', current: 950, target: 1000 }, { id: 'h', name: 'Bike', current: 20, target: 1000 }] });
        expect(specificLine(hello, near)).toBe('NUDGE'); // nothing else to say: the nudge's own line
    });

    it('a bill this week, by name and weekday, but not tomorrow (the nudge covers that)', () => {
        const f = facts({ pet: null, loggedToday: false, bills: [{ id: 'b', name: 'Netflix', due: '2026-10-24' }, { id: 'c', name: 'Rent', due: '2026-10-22' }] });
        expect(stripIsolates(specificLine(hello, f))).toBe(fill('bill', { '{bill}': 'Netflix', '{day}': 'Saturday' }));
    });

    it('points until the next stage, and nothing once grown', () => {
        const f = facts({ loggedToday: false, pet: { stage: 'teen', lifetime: 2300, look: { colour: 'cloud', led: 'green', face: 'dots', wear: {} } } });
        expect(specificLine(hello, f)).toBe(fill('growth', { '{n}': '200', '{stage}': 'Grown' }));
        expect(specificLine(hello, { ...f, pet: { ...f.pet!, stage: 'grown', lifetime: 9000 } })).toBe('NUDGE');
        expect(nextStage('baby')).toBe('kid');
        expect(nextStage('grown')).toBeNull();
    });

    it('what it is wearing', () => {
        const f = facts({ loggedToday: false, pet: { stage: 'grown', lifetime: 9000, look: { colour: 'cloud', led: 'green', face: 'dots', wear: { hat: 'beanie' } } } });
        expect(stripIsolates(specificLine(hello, f))).toBe(fill('wearing', { '{item}': 'Beanie' }));
    });

    it('Monday and Friday know what day it is', () => {
        const base = facts({ loggedToday: false, pet: null });
        expect(specificLine(hello, { ...base, now: at(12, 19) })).toBe(WIDGET_LINES.monday);
        expect(specificLine(hello, { ...base, now: at(12, 23) })).toBe(WIDGET_LINES.friday);
    });

    it('stays the same all day and changes from day to day', () => {
        const f = facts({ streakDays: 6, goals: [{ id: 'g', name: 'Holiday', current: 400, target: 1000 }], bills: [{ id: 'b', name: 'Netflix', due: '2026-10-27' }] });
        const day = (d: number, h: number) => specificLine(hello, { ...f, now: at(h, d) });
        expect(day(21, 8)).toBe(day(21, 20));
        const seen = new Set([20, 21, 22, 23, 24, 25, 26, 27].map((d) => day(d, 12)));
        expect(seen.size).toBeGreaterThan(2);
    });

    it('the balance eye closed: no goal progress', () => {
        const f = facts({ pet: null, loggedToday: false, hideMoney: true, goals: [{ id: 'g', name: 'Holiday', current: 640, target: 1000 }] });
        expect(specificLine(hello, f)).toBe('NUDGE');
    });

    it('never puts an amount in a line', () => {
        const lines = [
            ...[6, 10, 14].map((n) => specificLine(hello, facts({ streakDays: n }))),
            specificLine(hello, facts({ goals: [{ id: 'g', name: 'Holiday', current: 640, target: 1000 }], now: at(12, 22) })),
        ];
        for (const l of lines) expect(l).not.toMatch(/[£$€]/);
    });

    it('isolates names so a Latin name reads right in Arabic', () => {
        setActiveTranslationLanguage('ar');
        const f = facts({ pet: null, loggedToday: false, bills: [{ id: 'b', name: 'Netflix', due: '2026-10-24' }] });
        expect(specificLine(hello, f)).toContain('⁨Netflix⁩');
    });
});

describe('what keeps the nudge\'s own line', () => {
    it.each<StashBotNudgeKind>(['hungry', 'bill_tomorrow', 'over_budget', 'goal_close', 'streak'])('%s already names the thing', (kind) => {
        expect(specificLine(nudge(kind), facts({ streakDays: 6 }))).toBe('NUDGE');
    });

    it('a sulking bot keeps its grumpy lines', () => {
        expect(specificLine(nudge('hello', NUDGE_LINES.hello.sore[0]), facts({ family: 'sore', streakDays: 6 }))).toBe(NUDGE_LINES.hello.sore[0]);
        expect(nightLines(facts({ family: 'sore' }), nudge('hello', 'grr'))).toEqual({ tired: 'grr', asleep: 'grr' });
    });
});

describe('the evening', () => {
    it('tired: the streak if it has one, else how the day went', () => {
        expect(nightLines(facts({ streakDays: 6 }), nudge('hello')).tired).toBe(fill('tiredStreak', { '{n}': '6' }));
        expect(nightLines(facts({ streakDays: 0 }), nudge('hello')).tired).toBe(WIDGET_LINES.tiredLogged);
        expect(nightLines(facts({ loggedToday: false, streakDays: 6 }), nudge('hello')).tired).toBe(WIDGET_LINES.tiredNotLogged);
    });

    it('asleep', () => {
        expect(nightLines(facts({ streakDays: 6 }), nudge('hello')).asleep).toBe(fill('asleepStreak', { '{n}': '6' }));
        expect(nightLines(facts({ loggedToday: false, streakDays: 6 }), nudge('hello')).asleep).toBe(WIDGET_LINES.asleep);
    });

    it('the hours are the widget\'s and the 3D bot\'s', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'StashBotWidget.swift'), 'utf8');
        expect(swift).toContain(`static let tiredFromMinute = ${Math.floor(TIRED_FROM_MINUTE / 60)} * 60 + ${TIRED_FROM_MINUTE % 60}`);
        expect(swift).toContain(`static let asleepFromMinute = ${ASLEEP_FROM_HOUR} * 60`);
        expect(swift).toContain(`static let wakeMinute = ${ASLEEP_UNTIL_HOUR} * 60`);
        const scene = fs.readFileSync(path.join(__dirname, '..', 'stash-pet', 'scene.js'), 'utf8');
        expect(scene).toMatch(new RegExp(`BED_HOUR = ${ASLEEP_FROM_HOUR}\\b`));
        expect(scene).toMatch(new RegExp(`WAKE_HOUR = ${ASLEEP_UNTIL_HOUR}\\b`));
    });
});

describe('sources', () => {
    it('lists every English line once', () => {
        const all = allWidgetLineSources();
        expect(new Set(all).size).toBe(all.length);
        expect(all).toHaveLength(Object.keys(WIDGET_LINES).length);
    });
});
