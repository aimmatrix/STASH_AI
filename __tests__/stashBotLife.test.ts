/**
 * Stash Bot's life (lib/stashBot/life): the director, its inbox, memory and policy.
 * Everything runs on a manual clock and a fixed seed, with a fake scene that answers
 * every command, so each test is a replayable story.
 */
import {
    checkDecision, citeFacts, CATALOGUE, crossedMilestones, decay, Director, Inbox, isKind, manualClock, newLifeState, newMemory, nudge,
    observe, parseMemory, practise, prefers, setPreference, settleTone, skillFor, SpeechBudget, startVisit, VISIT_GAP_MS,
    type CompanionEvent, type DirectorContext, type LifeAck, type LifeCommand,
} from '../lib/stashBot/life';

const T0 = Date.UTC(2026, 9, 19, 12, 0, 0);
const ROOM: Partial<DirectorContext> = { stage: 'teen', battery: 'ok', visible: true };

/** A director with a fake scene: every 'do' is answered after its expected length (or not, with `silent`). */
function harness(o: { seed?: number; owner?: string; silent?: boolean; outcome?: (c: Extract<LifeCommand, { type: 'do' }>) => Partial<LifeAck> } = {}) {
    const clock = manualClock(T0);
    const sent: (LifeCommand & { at: number })[] = [];
    const pending: { due: number; ack: LifeAck }[] = [];
    const d = new Director({
        seed: o.seed ?? 7, clock, owner: o.owner ?? 'user-a', placement: 'room',
        send: (cmd) => {
            sent.push({ ...cmd, at: clock.now() });
            if (cmd.type === 'do' && !o.silent) {
                const extra = o.outcome?.(cmd) ?? {};
                pending.push({ due: clock.now() + cmd.expectMs, ack: { id: cmd.id, behaviour: cmd.behaviour, outcome: 'done', ...(cmd.behaviour === 'coinBalance' ? { success: Number(cmd.params.successAt) > 0 } : {}), ...extra } });
            }
            if (cmd.type === 'cancel') {
                const i = pending.findIndex((p) => p.ack.id === cmd.id);
                if (i >= 0) { const [p] = pending.splice(i, 1); d.ack({ ...p.ack, outcome: 'cancelled', progress: 0.33 }); }
            }
        },
    });
    d.setContext(ROOM);
    const run = (ms: number, step = 1000) => {
        for (let t = 0; t < ms; t += step) {
            clock.advance(step);
            for (const p of pending.filter((x) => x.due <= clock.now())) { pending.splice(pending.indexOf(p), 1); d.ack(p.ack); }
            d.tick();
        }
    };
    let n = 0;
    const event = (e: Record<string, unknown> & { kind: CompanionEvent['kind'] }) => d.ingest({ id: `e${++n}`, at: clock.now(), ...e } as CompanionEvent);
    const dos = () => sent.filter((c): c is Extract<LifeCommand, { type: 'do' }> & { at: number } => c.type === 'do');
    const says = () => sent.filter((c): c is Extract<LifeCommand, { type: 'say' }> & { at: number } => c.type === 'say').map((c) => c.key)
        .concat(dos().filter((c) => c.say).map((c) => c.say!));
    return { d, clock, sent, run, event, dos, says, pending };
}

describe('the director replays exactly', () => {
    it('gives the same story for the same seed and inputs', () => {
        const story = (seed: number) => {
            const h = harness({ seed });
            h.event({ kind: 'arrive', awayMs: 0, first: true });
            h.run(10 * 60_000);
            h.event({ kind: 'tap', part: 'head' });
            h.run(10 * 60_000);
            return h.sent.map((c) => `${Math.round((c.at - T0) / 1000)}:${c.type}:${'behaviour' in c ? c.behaviour : 'target' in c ? c.target : 'key' in c ? c.key : ''}`);
        };
        expect(story(11)).toEqual(story(11));
        expect(story(11)).not.toEqual(story(12));
    });
});

describe('he notices you', () => {
    it('greets a first visit, glances on a quick return, and waves after hours away', () => {
        const h = harness();
        h.event({ kind: 'arrive', awayMs: 0, first: true });
        expect(h.dos()[0]).toMatchObject({ behaviour: 'greet', params: { first: true } });
        h.run(5000);
        // closing and reopening a minute later: no grand entrance
        h.d.setContext({ visible: false }); h.clock.advance(60_000); h.d.setContext({ visible: true });
        const before = h.dos().length;
        h.event({ kind: 'arrive', awayMs: 60_000 });
        expect(h.dos().length).toBe(before);
        expect(h.sent[h.sent.length - 1]).toMatchObject({ type: 'attend', target: 'user' });
        // four hours later: a proper hello, a warm line, no guilt
        h.d.setContext({ visible: false }); h.clock.advance(4 * 3600_000); h.d.setContext({ visible: true });
        h.event({ kind: 'arrive', awayMs: 4 * 3600_000 });
        const greet = h.dos()[h.dos().length - 1];
        expect(greet).toMatchObject({ behaviour: 'greet', params: { style: 'wave' }, say: 'welcome_back' });
    });

    it('only nods after a short break, and never greets twice within 20 minutes', () => {
        const h = harness();
        h.event({ kind: 'arrive', awayMs: 0, first: true }); h.run(5000);
        h.d.setContext({ visible: false }); h.clock.advance(VISIT_GAP_MS + 1000); h.d.setContext({ visible: true });
        h.event({ kind: 'arrive', awayMs: VISIT_GAP_MS + 1000 });
        expect(h.dos().filter((c) => c.behaviour === 'greet')).toHaveLength(1); // within 20 min of the first
        h.d.setContext({ visible: false }); h.clock.advance(30 * 60_000); h.d.setContext({ visible: true });
        h.event({ kind: 'arrive', awayMs: 30 * 60_000 });
        expect(h.dos().filter((c) => c.behaviour === 'greet').pop()).toMatchObject({ params: { style: 'nod' } });
    });
});

describe('he has intentions', () => {
    it('pauses his coin project when tapped, keeps the coin, and picks it back up later', () => {
        // the scene cuts the project short on a tap and says how far it got
        const h = harness();
        h.event({ kind: 'arrive', awayMs: 0, first: true });
        h.run(4000);
        // force the project now (as the playground does)
        let coin: Extract<LifeCommand, { type: 'do' }> | undefined;
        for (let i = 0; i < 40 && !coin; i++) { h.run(30_000); coin = h.dos().find((c) => c.behaviour === 'coinBalance'); }
        expect(coin).toBeDefined();
        // tapped mid-balance: the scene answers 'interrupted'
        const p = h.pending.find((x) => x.ack.id === coin!.id);
        if (p) { h.pending.splice(h.pending.indexOf(p), 1); h.event({ kind: 'tap', part: 'head' }); h.d.ack({ ...p.ack, outcome: 'interrupted', progress: 0.4 }); }
        expect(h.d.memorySnapshot().intention).toMatchObject({ paused: true, holding: true });
        h.run(20_000);
        const resumed = h.dos().filter((c) => c.behaviour === 'coinBalance').pop()!;
        expect(resumed.params).toMatchObject({ resuming: true, holding: true });
        expect(h.says()).toContain('resume');
    });

    it('settles a command whose answer never comes (no stuck prop, no stuck state)', () => {
        const h = harness({ silent: true });
        h.event({ kind: 'outfit_preview', slot: 'hat', item: 'crown' });
        h.run(1000);
        expect(h.d.running()).toBe('inspectItem');
        h.run(15_000);
        expect(h.d.running()).toBeNull();
        expect(h.sent.some((c) => c.type === 'cancel' && c.reason === 'timeout')).toBe(true);
    });
});

describe('he understands outcomes', () => {
    it('celebrates a goal milestone once, however often it is delivered', () => {
        const h = harness();
        const e = { kind: 'goal_progress' as const, goalId: 'g1', before: 0.4, after: 0.55 };
        h.d.ingest({ id: 'c1', at: h.clock.now(), ...e });
        h.d.ingest({ id: 'c1', at: h.clock.now(), ...e }); // the same delivery twice
        h.run(5000);
        h.d.ingest({ id: 'c1-retry', at: h.clock.now(), ...e }); // a retry with a new id
        h.run(5000);
        const cheers = h.dos().filter((c) => c.behaviour === 'goalCheer');
        expect(cheers).toHaveLength(2); // the milestone, then a plain small cheer for the second deposit
        expect(cheers[0]).toMatchObject({ params: { size: 'medium' }, say: 'goal_half' });
        expect(cheers[1]).toMatchObject({ params: { size: 'small' } });
        expect(cheers[1].say).toBeUndefined();
    });

    it('celebrates one deposit once, even when the server pays for it later', () => {
        const h = harness();
        h.event({ kind: 'goal_progress', goalId: 'g3', before: 0.1, after: 0.2 });
        h.run(5000);
        h.event({ kind: 'goal_deposit' });
        h.run(5000);
        expect(h.dos().filter((c) => c.behaviour === 'goalCheer')).toHaveLength(1);
    });

    it('gives a finished goal its own celebration', () => {
        const h = harness();
        h.event({ kind: 'goal_progress', goalId: 'g2', before: 0.9, after: 1 });
        expect(h.dos()[0]).toMatchObject({ behaviour: 'goalComplete', say: 'goal_done' });
        expect(h.d.memorySnapshot().moments.some((m) => m.kind === 'goal_done')).toBe(true);
    });

    it('reads milestones from the app’s own fractions', () => {
        expect(crossedMilestones(0.2, 0.8)).toEqual([25, 50, 75]);
        expect(crossedMilestones(0.5, 0.5)).toEqual([]);
        expect(crossedMilestones(0.8, 0.6)).toEqual([]);
        expect(crossedMilestones(NaN, 1)).toEqual([]);
    });

    it('never celebrates imported history, and nods once for a burst of expenses', () => {
        const h = harness();
        h.event({ kind: 'expense_saved', source: 'import' });
        h.run(3000);
        expect(h.dos()).toHaveLength(0);
        for (let i = 0; i < 5; i++) { h.event({ kind: 'expense_saved', source: 'live' }); h.clock.advance(200); }
        h.run(3000);
        const nods = h.dos().filter((c) => c.behaviour === 'expenseNod');
        expect(nods).toHaveLength(1);
        expect(nods[0].params.n).toBe(5);
    });

    it('stays calm under budget pressure: attentive, factual, once a day', () => {
        const h = harness();
        h.event({ kind: 'budget', level: 'over' });
        h.run(3000);
        h.event({ kind: 'budget', level: 'over' });
        h.run(3000);
        const a = h.dos().filter((c) => c.behaviour === 'attentive');
        expect(a).toHaveLength(1);
        expect(a[0].say).toBe('budget_over');
        expect(h.dos().some((c) => (c.behaviour as string) === 'cross' || c.behaviour === 'dance')).toBe(false);
    });
});

describe('he knows when to be quiet', () => {
    it('steps back for a task on screen and does nothing on his own until it closes', () => {
        const h = harness();
        h.event({ kind: 'focus', on: true, why: 'form_error' });
        expect(h.sent.some((c) => c.type === 'attend' && c.target === 'down')).toBe(true);
        h.run(10 * 60_000);
        expect(h.dos()).toHaveLength(0);
        h.event({ kind: 'focus', on: false, why: 'form_error' });
        h.run(10 * 60_000);
        expect(h.dos().length).toBeGreaterThan(0);
    });

    it('lets a try-on through while the shop is open, but nothing through a form error', () => {
        const h = harness();
        h.event({ kind: 'focus', on: true, why: 'sheet' });
        h.event({ kind: 'outfit_preview', slot: 'hat', item: 'crown' });
        h.run(1000);
        expect(h.dos().map((c) => c.behaviour)).toEqual(['inspectItem']);
        h.run(10_000);
        h.event({ kind: 'focus', on: true, why: 'form_error' });
        h.event({ kind: 'outfit_preview', slot: 'hat', item: 'tophat' });
        h.event({ kind: 'goal_progress', goalId: 'g', before: 0.4, after: 0.6 });
        h.run(5000);
        expect(h.dos()).toHaveLength(1);
        // the goal waited: it is celebrated once the error is fixed
        h.event({ kind: 'focus', on: false, why: 'form_error' });
        h.run(1000);
        expect(h.dos().filter((c) => c.behaviour === 'goalCheer')).toHaveLength(1);
    });

    it('does nothing at all while hidden, and does not replay what he missed', () => {
        const h = harness();
        h.d.setContext({ visible: false });
        h.event({ kind: 'tap', part: 'head' });
        h.event({ kind: 'expense_saved', source: 'live' });
        h.run(5 * 60_000);
        expect(h.sent).toHaveLength(0);
        h.d.setContext({ visible: true });
        h.event({ kind: 'arrive', awayMs: 5 * 60_000 });
        expect(h.dos().every((c) => c.behaviour !== 'expenseNod')).toBe(true);
    });

    it('says at most one unprompted line a visit, and nothing extra with less chat', () => {
        const h = harness();
        h.event({ kind: 'arrive', awayMs: 0, first: true });
        h.run(60 * 60_000);
        const unprompted = h.says().filter((k) => ['welcome_back', 'trick_success', 'wave_better', 'budget_near', 'budget_over'].includes(k));
        expect(unprompted.length).toBeLessThanOrEqual(1);
        h.event({ kind: 'preference', key: 'less_chat', value: true });
        const count = h.says().length;
        h.event({ kind: 'outfit_preview', slot: 'hat', item: 'crown' });
        h.run(30_000);
        expect(h.says().length).toBe(count);
        h.event({ kind: 'offline', on: true });
        expect(h.says()).toContain('offline'); // what the user needs still gets through
    });

    it('holds stillness often and does not loop one routine over an hour', () => {
        const h = harness({ seed: 3 });
        h.event({ kind: 'arrive', awayMs: 0, first: true });
        h.run(3 * 3600_000);
        const idle = h.dos().filter((c) => c.why.startsWith('idle'));
        const stillness = h.d.log.filter((l) => l.kind === 'nothing' && l.text.startsWith('chose stillness')).length;
        expect(idle.length).toBeGreaterThan(20);
        expect(idle.length).toBeLessThan(3 * 60); // nowhere near one a minute
        expect(stillness).toBeGreaterThan(idle.length * 0.3);
        const counts = new Map<string, number>();
        idle.forEach((c) => counts.set(c.behaviour, (counts.get(c.behaviour) ?? 0) + 1));
        expect(Math.max(...counts.values()) / idle.length).toBeLessThan(0.45);
        // never the same idle routine twice in a row inside its cooldown
        idle.forEach((c, i) => { if (i) { const prev = idle[i - 1]; if (prev.behaviour === c.behaviour) expect(c.at - prev.at).toBeGreaterThanOrEqual(CATALOGUE[c.behaviour].cooldownMs); } });
    });

    it('only does what his body allows (a baby has no arms)', () => {
        const h = harness();
        h.d.setContext({ stage: 'baby' });
        h.event({ kind: 'arrive', awayMs: 0, first: true });
        h.run(2 * 3600_000);
        const armed = h.dos().filter((c) => CATALOGUE[c.behaviour].needsArms);
        expect(armed).toHaveLength(0);
    });
});

describe('he remembers, for this account only', () => {
    it('needs repeated evidence over more than one visit before a habit becomes a preference', () => {
        let m = startVisit(newMemory('u', T0), T0, 1);
        for (let i = 0; i < 6; i++) m = observe(m, 'likes_antenna', T0 + i);
        expect(prefers(m, 'likes_antenna', T0 + 10)).toBe(false); // one visit, however many taps
        m = startVisit(m, T0 + 3600_000, 1);
        m = observe(m, 'likes_antenna', T0 + 3600_000);
        expect(prefers(m, 'likes_antenna', T0 + 3600_001)).toBe(true);
        expect(m.prefs[0]).toMatchObject({ provenance: 'observed' });
        expect(prefers(m, 'likes_antenna', T0 + 40 * 86_400_000)).toBe(false); // it fades unless seen again
    });

    it('keeps what the user said, above any guess', () => {
        let m = setPreference(newMemory('u', T0), 'likes_antenna', false, T0);
        for (let i = 0; i < 10; i++) m = startVisit(observe(m, 'likes_antenna', T0 + i), T0 + i, 1);
        expect(prefers(m, 'likes_antenna', T0 + 100)).toBe(false);
        expect(m.prefs).toEqual([expect.objectContaining({ provenance: 'explicit', expiresAt: null })]);
    });

    it('learns a little each day, capped by how grown up he is', () => {
        let m = newMemory('u', T0);
        for (let i = 0; i < 10; i++) m = practise(m, 'wave', 'grown', T0 + i);
        expect(m.tricks.wave.practice).toBe(3); // three a day count
        for (let day = 1; day < 30; day++) for (let i = 0; i < 3; i++) m = practise(m, 'wave', 'kid', T0 + day * 86_400_000 + i);
        expect(m.tricks.wave.skill).toBeCloseTo(skillFor(1000, 'kid'));
        expect(m.tricks.wave.skill).toBeLessThanOrEqual(0.6);
    });

    it('survives a restart for the same account and gives another account a fresh bot', () => {
        let m = startVisit(newMemory('alice', T0), T0, 1);
        m = setPreference(m, 'less_chat', true, T0);
        m = practise(m, 'coinBalance', 'teen', T0, true);
        const saved = JSON.parse(JSON.stringify(m));
        const back = parseMemory(saved, 'alice', T0 + 1000);
        expect(back.tricks.coinBalance.practice).toBe(1);
        expect(prefers(back, 'less_chat', T0 + 1000)).toBe(true);
        expect(back.moments.some((x) => x.kind === 'first_balance')).toBe(true);
        const other = parseMemory(saved, 'bob', T0 + 1000);
        expect(other.owner).toBe('bob');
        expect(other.tricks.coinBalance.practice).toBe(0);
        expect(prefers(other, 'less_chat', T0 + 1000)).toBe(false);
        expect(parseMemory({ v: 2, owner: 'alice' }, 'alice', T0).visits.count).toBe(0);
    });

    it('changes a later visit: the remembered preference holds after a restart', () => {
        const owner = 'alice';
        const h1 = harness({ owner });
        h1.event({ kind: 'preference', key: 'no_greeting', value: true });
        const saved = JSON.parse(JSON.stringify(h1.d.snapshot().memory));
        const h2 = harness({ owner });
        const d2 = new Director({ seed: 7, clock: h2.clock, owner, placement: 'room', memory: parseMemory(saved, owner, h2.clock.now()), send: (c) => h2.sent.push({ ...c, at: h2.clock.now() }) });
        d2.setContext(ROOM);
        d2.ingest({ id: 'a', at: h2.clock.now(), kind: 'arrive', awayMs: 6 * 3600_000 });
        expect(h2.sent.filter((c) => c.type === 'do')).toHaveLength(0);
        expect(h2.sent[0]).toMatchObject({ type: 'attend', target: 'user' });
    });
});

describe('the inbox', () => {
    it('drops duplicates, stale events and late arrivals about something newer', () => {
        const inbox = new Inbox();
        expect(inbox.push({ id: 'a', at: T0, kind: 'tap', part: 'head' }, T0)).toBe(true);
        expect(inbox.push({ id: 'a', at: T0, kind: 'tap', part: 'head' }, T0)).toBe(false);
        expect(inbox.push({ id: 'b', at: T0 - 10_000, kind: 'tap', part: 'head' }, T0)).toBe(false);
        inbox.push({ id: 'g2', at: T0 + 10, kind: 'goal_progress', goalId: 'g', before: 0.5, after: 0.6 }, T0 + 10);
        inbox.take(T0 + 10);
        expect(inbox.push({ id: 'g1', at: T0, kind: 'goal_progress', goalId: 'g', before: 0.4, after: 0.5 }, T0 + 20)).toBe(false);
    });

    it('stays bounded under a storm', () => {
        const inbox = new Inbox();
        for (let i = 0; i < 500; i++) inbox.push({ id: `s${i}`, at: T0, kind: 'scan', phase: 'processing' }, T0);
        for (let i = 0; i < 500; i++) inbox.push({ id: `g${i}`, at: T0, kind: 'goal_progress', goalId: `g${i}`, before: 0, after: 0.3 }, T0);
        expect(inbox.size()).toBeLessThanOrEqual(24);
    });
});

describe('his mood moves gently', () => {
    it('decays the same in one step as in many', () => {
        const s = nudge(newLifeState(T0), { stimulation: 0.7 }, T0);
        let many = s;
        for (let i = 1; i <= 60; i++) many = decay(many, T0 + i * 60_000);
        const one = decay(s, T0 + 60 * 60_000);
        expect(one.dials.stimulation).toBeCloseTo(many.dials.stimulation, 6);
    });

    it('does not flip tone on a burst (hysteresis and a minimum dwell)', () => {
        let s = newLifeState(T0);
        s = settleTone(nudge(s, { stimulation: 0.8 }, T0), { night: false, attentive: false }, T0);
        expect(s.tone).toBe('bright');
        s = settleTone(nudge(s, { energy: -0.6, stimulation: -0.8 }, T0 + 1000), { night: false, attentive: false }, T0 + 1000);
        expect(s.tone).toBe('bright'); // too soon to change again
        s = settleTone(s, { night: false, attentive: false }, T0 + 25_000);
        expect(s.tone).toBe('sleepy');
    });
});

describe('policy for the AI’s words', () => {
    const facts = [{ id: 'points', value: 340 }, { id: 'days', value: 2 }];
    const base = { contextVersion: 4, expressionId: 'happy' as const, factRefs: [] as string[], expiresAt: T0 + 60_000 };

    it('acts out a fresh, supported, kind line', () => {
        const text = '340 Stash Bucks. Shiny.';
        expect(checkDecision({ ...base, utterance: text, factRefs: citeFacts(text, facts) }, { version: 4, at: T0 }, facts, { calm: true }).ok).toBe(true);
    });

    it('drops a reply to an older moment, an expired one, or a number nobody gave it', () => {
        expect(checkDecision({ ...base, utterance: 'Hi!' }, { version: 5, at: T0 }, facts, { calm: true })).toEqual({ ok: false, reason: 'stale' });
        expect(checkDecision({ ...base, utterance: 'Hi!' }, { version: 4, at: T0 + 61_000 }, facts, { calm: true })).toEqual({ ok: false, reason: 'expired' });
        const invented = 'You spent 45 on takeaway.';
        expect(checkDecision({ ...base, utterance: invented, factRefs: citeFacts(invented, facts) }, { version: 4, at: T0 }, facts, { calm: true })).toEqual({ ok: false, reason: 'unsupported_number' });
    });

    it('keeps guilt and shame out with the calm policy', () => {
        expect(isKind('You left me. I was so lonely.')).toBe(false);
        expect(isKind('Log today or I die.')).toBe(false);
        expect(isKind('There you are. Hello!')).toBe(true);
        expect(checkDecision({ ...base, utterance: 'You forgot me.' }, { version: 4, at: T0 }, facts, { calm: true })).toEqual({ ok: false, reason: 'unkind' });
    });

    it('spaces lines out and keeps one unprompted line a visit', () => {
        const b = new SpeechBudget(false, 15_000);
        expect(b.canSay('unsolicited', T0)).toBe(true); b.spend('unsolicited', T0);
        expect(b.canSay('reply', T0 + 1000)).toBe(false);
        expect(b.canSay('reply', T0 + 16_000)).toBe(true);
        expect(b.canSay('unsolicited', T0 + 16_000)).toBe(false);
        b.newVisit();
        expect(b.canSay('unsolicited', T0 + 16_000)).toBe(true);
        expect(new SpeechBudget(true).canSay('essential', T0)).toBe(true);
        expect(b.canSay('event', T0 + 20_000)).toBe(true); // a confirmed outcome can follow a line closely
    });

    it('lets a goal milestone speak right after another line', () => {
        const h = harness();
        h.event({ kind: 'outfit_preview', slot: 'hat', item: 'crown' });
        h.run(4000);
        h.event({ kind: 'goal_progress', goalId: 'g', before: 0.4, after: 0.55 });
        h.run(1000);
        expect(h.says()).toEqual(expect.arrayContaining(['inspect_hat', 'goal_half']));
    });
});

describe('every behaviour is cosmetic', () => {
    it('has no row that can touch money', () => {
        Object.values(CATALOGUE).forEach((d) => expect(d.cosmetic).toBe(true));
    });
});

describe('his energy', () => {
    it('drains by the minute, not by how often the host ticks', () => {
        const fast = harness(), slow = harness();
        for (let i = 0; i < 600; i++) { fast.clock.advance(100); fast.d.tick(); } // 10 ticks a second
        for (let i = 0; i < 60; i++) { slow.clock.advance(1000); slow.d.tick(); }
        expect(fast.d.dials().energy).toBeCloseTo(slow.d.dials().energy, 3);
        expect(fast.d.dials().energy).toBeGreaterThan(0.6);
    });
});
