// The director: the one place that decides what Stash Bot does next.
//
// Each step:
//  1. reject what can't happen now (hidden, asleep, shut down, a task on screen, no arms,
//     nothing to hold, on cooldown);
//  2. answer the user first (a tap, a try-on, a purchase), then what just happened in the app
//     (a goal, a logged expense, a scan);
//  3. otherwise, every 30–90 s in his room, score what he could do from his mood, his soul,
//     what he's been doing lately, his unfinished project and novelty;
//  4. pick with bounded, seeded randomness among the few best, where doing nothing is a
//     strong candidate;
//  5. de-duplicate, coalesce and expire events (inbox.ts) so a burst is one reaction.
// One behaviour plays at a time. Every command is acknowledged by the scene; if an
// acknowledgement is lost, a watchdog settles it. Nothing here touches money or points.

import { CATALOGUE, canDo, type BehaviourDef, type IdleCtx } from './catalogue';
import { crossedMilestones, EVENT_PRIORITY, Inbox } from './inbox';
import {
    addMoment, likes, markCelebrated, newMemory, observe, practise, prefers, setPreference, startVisit, wasCelebrated,
    type CompanionMemory,
} from './memory';
import { SpeechBudget, type SpeechKind } from './policy';
import { createRng, type Clock, type Rng } from './random';
import { decay, newLifeState, nudge, settleTone, type LifeDials, type LifeState } from './state';
import type {
    AttendTarget, CommandParams, CompanionEvent, FocusReason, LifeAck, LifeBattery, LifeBehaviour, LifeCommand, LifeStage, LineKey, Placement,
} from './types';

export interface DirectorContext {
    stage: LifeStage;
    battery: LifeBattery;
    asleep: boolean;
    night: boolean;
    held: string | null;
    hat: string | null;
    watch: boolean;
    reducedMotion: boolean;
    screenReader: boolean;
    offline: boolean;
    visible: boolean;
}

export interface DirectorOptions {
    seed: number;
    clock: Clock;
    owner: string;
    placement: Placement;
    memory?: CompanionMemory;
    life?: LifeState;
    /** Soul dials (stashBotMind.ts), 0–100. */
    soul?: IdleCtx['soul'];
    /** No guilt or shame (policy.ts). On by default. */
    calm?: boolean;
    send: (cmd: LifeCommand) => void;
    /** Something worth saving changed (memory or mood). */
    onChange?: () => void;
}

export interface LogEntry { at: number; kind: 'do' | 'nothing' | 'event' | 'ack' | 'cancel' | 'say' | 'skip' | 'attend'; text: string }

interface Running { cmd: Extract<LifeCommand, { type: 'do' }>; def: BehaviourDef; startedAt: number; deadline: number; priority: number }
interface Queued { make: () => Extract<LifeCommand, { type: 'do' }> | null; priority: number; at: number; label: string }

/** A new visit after this long away. */
export const VISIT_GAP_MS = 5 * 60_000;
/** A proper hello only after this long away; less is a nod. */
const WAVE_AFTER_MS = 3 * 3600_000;
const GREET_AGAIN_MS = 20 * 60_000;
const WATCHDOG_MARGIN_MS = 4000;
const QUEUE_MAX = 3;
const QUEUE_STALE_MS = 20_000;
const HISTORY_MS = 10 * 60_000;
const IDLE_ROOM: [number, number] = [30_000, 90_000];
const GLANCE: [number, number] = [6_000, 15_000];

export class Director {
    private rng: Rng;
    private inbox = new Inbox();
    private ctx: DirectorContext = { stage: 'baby', battery: 'ok', asleep: false, night: false, held: null, hat: null, watch: false, reducedMotion: false, screenReader: false, offline: false, visible: false };
    private memory: CompanionMemory;
    private life: LifeState;
    private soul: IdleCtx['soul'];
    private calm: boolean;
    private current: Running | null = null;
    private queue: Queued[] = [];
    private history: { b: LifeBehaviour; at: number }[] = [];
    private lastPlayed = new Map<LifeBehaviour, number>();
    private focus = new Set<FocusReason>();
    private nextIdleAt: number;
    private nextGlanceAt: number;
    private resumeAt: number | null = null;
    private version = 0;
    private seq = 0;
    private speech: SpeechBudget;
    private offlineSaid = false;
    private lastSuccessAt = -Infinity;
    private lastTickAt: number;
    private lastGoalAt = -Infinity;
    readonly log: LogEntry[] = [];

    constructor(private o: DirectorOptions) {
        const now = o.clock.now();
        this.rng = createRng(o.seed);
        this.memory = o.memory ?? newMemory(o.owner, now);
        this.life = o.life ?? newLifeState(now);
        this.soul = o.soul ?? { cute: 50, drama: 50, sass: 50, moody: 50 };
        this.calm = o.calm ?? true;
        this.speech = new SpeechBudget(prefers(this.memory, 'less_chat', now));
        this.nextIdleAt = now + this.rng.range(8_000, 20_000); // the first idea comes a little sooner
        this.nextGlanceAt = now + this.rng.range(...GLANCE);
        this.lastTickAt = now;
    }

    // ── reading ────────────────────────────────────────────────────────────────

    /** Bumped by anything the user does or anything that changes what is on screen. Late AI replies compare it. */
    contextVersion(): number { return this.version; }
    snapshot(): { memory: CompanionMemory; life: LifeState } { return { memory: this.memory, life: this.life }; }
    running(): LifeBehaviour | null { return this.current?.cmd.behaviour ?? null; }
    dials(): LifeDials { return decay(this.life, this.now()).dials; }
    tone() { return this.life.tone; }
    memorySnapshot(): CompanionMemory { return this.memory; }
    lessChat(): boolean { return this.speech.lessChat; }

    // ── inputs ─────────────────────────────────────────────────────────────────

    setContext(p: Partial<DirectorContext>): void {
        const was = this.ctx;
        this.ctx = { ...this.ctx, ...p };
        if (was.visible && !this.ctx.visible) this.stop('hidden');
        if (!this.canAct() && this.current && this.current.def.kind !== 'reaction') this.stop(this.ctx.asleep ? 'asleep' : 'unavailable');
    }

    setSoul(soul: IdleCtx['soul']): void { this.soul = soul; }

    /** Something happened. Answered at the next pump (now, unless a burst is still forming). */
    ingest(e: CompanionEvent): void {
        const now = this.now();
        if (!this.inbox.push(e, now)) { this.note('skip', `${e.kind} ${e.id}: duplicate or stale`); return; }
        this.note('event', `${e.kind}${'part' in e ? ` (${e.part})` : ''}`);
        // These change what he may do straight away.
        if (e.kind === 'tap' || e.kind === 'pat' || e.kind === 'outfit_preview' || e.kind === 'purchase' || e.kind === 'focus' || e.kind === 'arrive') this.version++;
        // What the user said in his settings counts at once, seen or not, so the switch shows it straight away.
        if (e.kind === 'preference') {
            this.memory = setPreference(this.memory, e.key, e.value, now);
            if (e.key === 'less_chat') this.speech.lessChat = e.value;
            this.changed();
        }
        if (e.kind === 'focus') {
            if (e.on) this.focus.add(e.why); else this.focus.delete(e.why);
            if (e.on && this.current && this.current.def.interruptible) this.stop('focus');
            if (e.on && e.why !== 'sheet') this.attend('down', 2500, `stepping back: ${e.why}`);
        }
        if (e.kind === 'tap' || e.kind === 'pat') {
            this.life = nudge(this.life, { stimulation: 0.12, curiosity: -0.05 }, now);
            // a project he was busy with pauses (the scene already caught the prop) and comes back later
            if (this.memory.intention?.paused) this.resumeAt = now + this.rng.range(7_000, 14_000);
        }
        this.pump();
    }

    /** The scene's answer to a 'do'. */
    ack(a: LifeAck): void {
        const now = this.now();
        this.note('ack', `${a.behaviour} ${a.outcome}${a.success === undefined ? '' : a.success ? ' (success)' : ' (no luck)'}`);
        if (a.behaviour === 'coinBalance') this.coinResult(a, now);
        if (a.behaviour === 'practiceWave' && a.outcome === 'done') {
            const before = this.memory.tricks.wave.skill;
            this.memory = practise(this.memory, 'wave', this.ctx.stage, now);
            if (Math.floor(this.memory.tricks.wave.skill * 4) > Math.floor(before * 4)) this.say('wave_better', 'unsolicited');
            this.changed();
        }
        if (this.current && this.current.cmd.id === a.id) {
            this.finish(a.outcome === 'skipped');
            this.pump();
        }
    }

    /** Call about once a second while the scene is visible (the host stops calling when hidden). */
    tick(): void {
        const now = this.now();
        if (this.current && now > this.current.deadline) {
            this.note('cancel', `${this.current.cmd.behaviour}: no answer from the scene, settling`);
            const lost = this.current;
            this.o.send({ type: 'cancel', id: lost.cmd.id, reason: 'timeout' });
            if (lost.cmd.behaviour === 'coinBalance') this.coinResult({ id: lost.cmd.id, behaviour: 'coinBalance', outcome: 'cancelled' }, now);
            this.finish(false);
        }
        this.life = settleTone(decay(this.life, now), { night: this.ctx.night, attentive: this.focus.size > 0 }, now);
        // being up and about uses a little energy: per minute visible, however often tick is called
        if (this.ctx.visible) this.life = nudge(this.life, { energy: -0.004 * Math.min(5, (now - this.lastTickAt) / 60_000) }, now);
        this.lastTickAt = now;
        this.pump();
    }

    // ── the step ───────────────────────────────────────────────────────────────

    private pump(): void {
        const now = this.now();
        if (!this.ctx.visible) return;
        // while a task needs the screen, celebrations wait (they keep until it closes, or expire)
        const busy = this.criticalFocus();
        for (const { e, n } of this.inbox.take(now, (e) => !busy || e.kind === 'focus' || e.kind === 'offline' || e.kind === 'preference' || e.kind === 'tap' || e.kind === 'pat')) {
            const reaction = this.react(e, n, now);
            if (reaction) this.offer(reaction);
        }
        if (!this.current) this.startQueued(now);
        if (!this.current && this.idleAllowed()) {
            if (this.memory.intention?.paused && this.resumeAt !== null && now >= this.resumeAt) this.resume(now);
            else if (now >= this.nextIdleAt) this.chooseIdle(now);
            else if (now >= this.nextGlanceAt) this.glance(now);
        }
    }

    /** What to do about one event, if anything. */
    private react(e: CompanionEvent, n: number, now: number): Queued | null {
        const q = (behaviour: LifeBehaviour, params: CommandParams, why: string, say?: [LineKey, SpeechKind]): Queued => ({
            priority: EVENT_PRIORITY[e.kind], at: now, label: behaviour,
            make: () => this.command(behaviour, params, why, say),
        });
        switch (e.kind) {
            case 'arrive': return this.arrive(e.awayMs, !!e.first, now);
            case 'tap': case 'pat': {
                if (e.kind === 'tap' && e.part === 'antenna') this.memory = observe(this.memory, 'likes_antenna', now);
                if (now - this.lastSuccessAt < 5000) this.memory = observe(this.memory, 'likes_coin_trick', now); // applause
                this.changed();
                this.attend('user', 1800, n > 1 ? `${n} taps: eye contact` : 'a tap: eye contact');
                return null;
            }
            case 'outfit_preview':
                if (!e.item) return null;
                return q('inspectItem', { slot: e.slot, target: e.slot === 'hat' ? 'hat' : 'item' }, `trying on ${e.item}`, [e.slot === 'hat' ? 'inspect_hat' : 'inspect_item', 'reply']);
            case 'purchase': return q('proud', { item: e.item }, `bought ${e.item}`);
            case 'expense_saved':
                if (e.source === 'import') { this.note('nothing', 'imported rows: noticed, not celebrated'); return null; }
                return q('expenseNod', { n }, n > 1 ? `${n} expenses saved` : 'an expense was saved');
            case 'goal_progress': {
                this.lastGoalAt = now;
                const fresh = crossedMilestones(e.before, e.after).filter((m) => !wasCelebrated(this.memory, `goal:${e.goalId}:${m}`));
                crossedMilestones(e.before, e.after).forEach((m) => { this.memory = markCelebrated(this.memory, `goal:${e.goalId}:${m}`); });
                this.changed();
                const top = fresh[fresh.length - 1];
                if (!top) return q('goalCheer', { size: 'small' }, 'money into a goal');
                if (top === 100) {
                    this.memory = addMoment(this.memory, { kind: 'goal_done', at: now });
                    return { ...q('goalComplete', {}, 'a goal is complete', ['goal_done', 'essential']), priority: 99 };
                }
                const line: LineKey = top === 50 ? 'goal_half' : top === 25 ? 'goal_quarter' : 'goal_most';
                return q('goalCheer', { size: top === 25 ? 'small' : 'medium' }, `goal ${top}% reached`, [line, 'event']);
            }
            case 'goal_deposit':
                // the server's payout for a deposit he already celebrated from the goal itself: once is enough
                if (now - this.lastGoalAt < 10 * 60_000) { this.note('skip', 'goal payout: already celebrated the deposit'); return null; }
                return q('goalCheer', { size: 'small' }, 'goal deposit confirmed', ['goal_deposit', 'event']);
            case 'week_good': return q('goalCheer', { size: 'medium' }, 'a week under budget', ['week_good', 'event']);
            case 'grew':
                this.memory = addMoment(this.memory, { kind: 'grew', at: now, v: { stage: e.stage } });
                this.changed();
                return q('proud', { grew: true }, `grew into a ${e.stage}`);
            case 'scan':
                if (e.phase === 'processing') return q('scanWatch', { phase: 'processing' }, 'a scan is reading');
                if (e.phase === 'done') return q('expenseNod', { n: 1 }, 'scan finished');
                if (e.phase === 'failed') return q('attentive', {}, 'scan failed: calm, no fake success');
                return null; // needs review: the focus event steps him back
            case 'budget': {
                if (e.level === 'ok') return null;
                const key = `budget:${e.level}:${new Date(now).toISOString().slice(0, 10)}`;
                if (wasCelebrated(this.memory, key)) return null; // once a day is plenty
                this.memory = markCelebrated(this.memory, key);
                this.changed();
                return q('attentive', { level: e.level }, `budget ${e.level}: calm and attentive`, this.calm ? [e.level === 'over' ? 'budget_over' : 'budget_near', 'unsolicited'] : undefined);
            }
            case 'offline':
                if (e.on && !this.offlineSaid) { this.offlineSaid = true; this.say('offline', 'essential'); }
                if (!e.on) this.offlineSaid = false;
                return null;
            case 'preference': return null; // already applied when it arrived (ingest)
            case 'focus': return null;
            default: return null;
        }
    }

    private arrive(awayMs: number, first: boolean, now: number): Queued | null {
        const newVisit = first || awayMs >= VISIT_GAP_MS || this.memory.visits.count === 0;
        if (newVisit) {
            this.memory = startVisit(this.memory, now, this.o.seed);
            this.speech.newVisit();
            // time away rests him; no loneliness, no catching up on everything missed
            this.life = nudge(decay(this.life, now), { energy: Math.min(0.3, awayMs / (8 * 3600_000) * 0.3), stimulation: -0.2 }, now);
            this.changed();
        }
        const since = now - this.memory.visits.lastGreetAt;
        const holding = !!this.memory.intention?.holding;
        if (prefers(this.memory, 'no_greeting', now)) { this.attend('user', 1500, 'arrived: a look, no greeting (preference)'); return null; }
        if (!newVisit || since < GREET_AGAIN_MS) { this.attend('user', 1400, 'arrived again soon: a glance, no entrance'); return null; }
        this.memory = { ...this.memory, visits: { ...this.memory.visits, lastGreetAt: now } };
        const big = first || awayMs >= WAVE_AFTER_MS;
        const style = big ? (this.memory.signature ?? 'wave') : 'nod';
        return {
            priority: EVENT_PRIORITY.arrive, at: now, label: 'greet',
            make: () => this.command('greet', { style, skill: round2(this.memory.tricks.wave.skill), holding, first }, big ? `back after ${Math.round(awayMs / 3600_000)}h: ${style}` : 'back after a short while: a nod', big && !first ? ['welcome_back', 'unsolicited'] : undefined),
        };
    }

    // ── choosing on his own ────────────────────────────────────────────────────

    private idleAllowed(): boolean {
        return this.canAct() && this.focus.size === 0 && this.o.placement === 'room' && this.queue.length === 0;
    }

    /** Anything but browsing a sheet (Dress up) needs him out of the way entirely. */
    private criticalFocus(): boolean {
        for (const why of this.focus) if (why !== 'sheet') return true;
        return false;
    }

    private canAct(): boolean {
        return this.ctx.visible && this.ctx.battery === 'ok' && !this.ctx.asleep;
    }

    private idleCtx(now: number): IdleCtx {
        const d = decay(this.life, now).dials;
        return {
            stage: this.ctx.stage, held: this.ctx.held, hat: this.ctx.hat, night: this.ctx.night, tone: this.life.tone,
            curiosity: d.curiosity, energy: d.energy, stimulation: d.stimulation, placement: this.o.placement, soul: this.soul,
            likes: { coin: likes(this.memory, 'likes_coin_trick', now), antenna: likes(this.memory, 'likes_antenna', now) },
            skill: { wave: this.memory.tricks.wave.skill, coinBalance: this.memory.tricks.coinBalance.skill },
        };
    }

    /** Score every eligible behaviour, then pick among the best few, or nothing. */
    private chooseIdle(now: number): void {
        const c = this.idleCtx(now);
        const scored: { b: LifeBehaviour | null; s: number }[] = [];
        for (const def of Object.values(CATALOGUE)) {
            if (def.kind !== 'idle' && def.kind !== 'project') continue;
            if (!canDo(def, c)) continue;
            const last = this.lastPlayed.get(def.id) ?? -Infinity;
            if (now - last < def.cooldownMs) continue;
            let w = def.weight(c);
            if (def.id === 'wrist' && this.ctx.watch) w = 0.5;
            if (w <= 0) continue;
            const recent = this.history.filter((h) => h.b === def.id && now - h.at < HISTORY_MS).length;
            w /= 1 + recent * def.repeatPenalty;
            // novelty: something not done for a long time is a little more tempting
            w *= 1 + Math.min(0.5, (now - last) / (30 * 60_000));
            if (this.ctx.reducedMotion && (def.id === 'walk' || def.id === 'dance')) w *= 0.2;
            scored.push({ b: def.id, s: w });
        }
        // Doing nothing wins often: more when much has happened, when sleepy, or with a screen reader.
        const rest = 2 * (1 + c.stimulation * 2) * (this.life.tone === 'sleepy' ? 1.5 : 1) * (this.ctx.screenReader ? 3 : 1);
        scored.sort((a, b) => b.s - a.s);
        const pool = [...scored.slice(0, 3), { b: null, s: rest }];
        const total = pool.reduce((t, x) => t + x.s, 0);
        let r = this.rng.next() * total, pick: LifeBehaviour | null = null;
        for (const x of pool) { r -= x.s; if (r <= 0) { pick = x.b; break; } }
        const quiet = this.ctx.screenReader ? 2 : 1;
        if (!pick) {
            this.note('nothing', `chose stillness over ${scored.slice(0, 3).map((x) => x.b).join(', ') || 'nothing eligible'}`);
            this.nextIdleAt = now + this.rng.range(15_000, 40_000) * quiet;
            this.nextGlanceAt = now + this.rng.range(...GLANCE);
            return;
        }
        const why = `idle: ${pick} (${scored.slice(0, 3).map((x) => `${x.b} ${x.s.toFixed(2)}`).join(', ')}; rest ${rest.toFixed(2)})`;
        const cmd = pick === 'coinBalance' ? this.coinCommand(false, why) : this.command(pick, this.idleParams(pick), why);
        if (cmd) this.start(cmd, 10);
        this.nextIdleAt = now + this.rng.range(...IDLE_ROOM) * (1 + c.stimulation) * quiet;
    }

    /** What the scene needs to know to play an idle behaviour well (how good his wave is). */
    private idleParams(b: LifeBehaviour): CommandParams {
        if (b === 'practiceWave') return { skill: round2(this.memory.tricks.wave.skill) };
        return {};
    }

    /** A small look somewhere: eyes lead, the scene lets the head follow. */
    private glance(now: number): void {
        this.nextGlanceAt = now + this.rng.range(...GLANCE);
        const options: [AttendTarget, number][] = [['aside', 3], ['down', 1.5], ['up', 1], ['user', 1.2], ['none', 2]];
        if (likes(this.memory, 'likes_antenna', now) > 0 || this.rng.next() < 0.15) options.push(['antenna', 1]);
        if (this.ctx.hat) options.push(['hat', 0.6]);
        const total = options.reduce((t, [, w]) => t + w, 0);
        let r = this.rng.next() * total;
        for (const [target, w] of options) { r -= w; if (r <= 0) { this.attend(target, this.rng.range(900, 2600), 'a glance'); return; } }
    }

    // ── the coin project ──────────────────────────────────────────────────────

    private coinCommand(resuming: boolean, why: string): Extract<LifeCommand, { type: 'do' }> | null {
        const skill = this.memory.tricks.coinBalance.skill;
        const it = this.memory.intention;
        // a few tries, each more likely to work as he gets better; the outcome is decided here
        // with the seeded random, so the same seed always tells the same story
        const tries = it ? Math.max(1, 3 - it.attempts) : 1 + Math.floor(this.rng.next() * 3);
        let successAt = 0;
        for (let i = 1; i <= tries; i++) if (this.rng.next() < 0.25 + 0.6 * skill) { successAt = i; break; }
        if (!it) this.memory = { ...this.memory, intention: { project: 'coinBalance', attempts: 0, progress: 0, paused: false, holding: false, at: this.now(), expiresAt: this.now() + 30 * 60_000 } };
        else this.memory = { ...this.memory, intention: { ...it, paused: false } };
        return this.command('coinBalance', { tries, successAt, skill: round2(skill), resuming, holding: !!it?.holding, baby: this.ctx.stage === 'baby' }, why);
    }

    private coinResult(a: LifeAck, now: number): void {
        const it = this.memory.intention;
        if (a.outcome === 'done') {
            this.memory = practise(this.memory, 'coinBalance', this.ctx.stage, now, !!a.success);
            this.memory = { ...this.memory, intention: null };
            if (a.success) { this.lastSuccessAt = now; this.say('trick_success', 'unsolicited'); this.attend('user', 1500, 'did you see that?'); }
            this.life = nudge(this.life, { curiosity: -0.25, stimulation: 0.1, energy: -0.03 }, now);
        } else if (a.outcome === 'interrupted' || a.outcome === 'cancelled') {
            // he keeps the coin in his hand and the project waits
            const attempts = (it?.attempts ?? 0) + Math.round((a.progress ?? 0) * 3);
            this.memory = { ...this.memory, intention: { project: 'coinBalance', attempts, progress: a.progress ?? it?.progress ?? 0, paused: true, holding: true, at: now, expiresAt: now + 30 * 60_000 } };
            this.resumeAt = now + this.rng.range(7_000, 14_000);
        } else {
            this.memory = { ...this.memory, intention: null };
        }
        this.changed();
    }

    private resume(now: number): void {
        this.resumeAt = null;
        const cmd = this.coinCommand(true, 'picking his project back up');
        if (!cmd) return;
        this.say('resume', 'reply');
        this.start(cmd, 30);
    }

    // ── plumbing ─────────────────────────────────────────────────────────────

    private command(behaviour: LifeBehaviour, params: CommandParams, why: string, say?: [LineKey, SpeechKind]): Extract<LifeCommand, { type: 'do' }> | null {
        const def = CATALOGUE[behaviour];
        const c = this.idleCtx(this.now());
        if (!canDo(def, c)) { this.note('skip', `${behaviour}: can't here (${this.ctx.stage}${def.needsHeld ? `, needs ${def.needsHeld}` : ''})`); return null; }
        const cmd: Extract<LifeCommand, { type: 'do' }> = { type: 'do', id: `life-${++this.seq}`, behaviour, params, expectMs: def.durationMs, why };
        if (say && this.speech.canSay(say[1], this.now())) cmd.say = say[0];
        return cmd;
    }

    private offer(q: Queued): void {
        // a task that needs the screen (a form error, a keyboard, a purchase in flight): reactions wait it out
        if (this.criticalFocus()) { this.note('skip', `${q.label}: a task is on screen`); return; }
        const cur = this.current;
        if (!cur) { const cmd = q.make(); if (cmd) this.start(cmd, q.priority); return; }
        if (q.priority > cur.priority && cur.def.interruptible) {
            this.stop(`superseded by ${q.label}`);
            const cmd = q.make(); if (cmd) this.start(cmd, q.priority);
            return;
        }
        this.queue.push(q);
        this.queue.sort((a, b) => b.priority - a.priority || a.at - b.at);
        if (this.queue.length > QUEUE_MAX) { const dropped = this.queue.pop()!; this.note('skip', `${dropped.label}: queue full`); }
    }

    private startQueued(now: number): void {
        while (!this.current && this.queue.length) {
            const q = this.queue.shift()!;
            if (now - q.at > QUEUE_STALE_MS) { this.note('skip', `${q.label}: too late now`); continue; }
            const cmd = q.make(); if (cmd) this.start(cmd, q.priority);
        }
    }

    private start(cmd: Extract<LifeCommand, { type: 'do' }>, priority: number): void {
        const now = this.now();
        const def = CATALOGUE[cmd.behaviour];
        this.current = { cmd, def, startedAt: now, deadline: now + cmd.expectMs * 1.6 + WATCHDOG_MARGIN_MS, priority };
        this.lastPlayed.set(cmd.behaviour, now);
        this.history = [...this.history.filter((h) => now - h.at < HISTORY_MS), { b: cmd.behaviour, at: now }].slice(-40);
        this.note('do', `${cmd.behaviour}: ${cmd.why}`);
        if (cmd.say) { this.speech.spend(this.speechKindFor(cmd.say), now); this.note('say', cmd.say); }
        this.o.send(cmd);
    }

    private speechKindFor(key: LineKey): SpeechKind {
        if (key === 'offline' || key === 'goal_done') return 'essential';
        if (key.startsWith('goal_') || key === 'week_good') return 'event';
        return key === 'welcome_back' || key === 'trick_success' || key === 'wave_better' || key.startsWith('budget') ? 'unsolicited' : 'reply';
    }

    private finish(skipped: boolean): void {
        const cur = this.current;
        if (!cur) return;
        this.current = null;
        if (skipped) this.lastPlayed.set(cur.cmd.behaviour, this.now()); // try something else for a while
        const now = this.now();
        if (cur.def.kind === 'idle' || cur.def.kind === 'project') this.life = nudge(this.life, { curiosity: -0.1, energy: -0.01 }, now);
        if (cur.def.kind === 'reaction') this.life = nudge(this.life, { stimulation: 0.15 }, now);
        this.nextGlanceAt = Math.max(this.nextGlanceAt, now + 2500);
    }

    private stop(reason: string): void {
        const cur = this.current;
        if (!cur) return;
        this.note('cancel', `${cur.cmd.behaviour}: ${reason}`);
        this.o.send({ type: 'cancel', id: cur.cmd.id, reason });
        this.current = null;
        // the scene answers 'cancelled' with the project's progress; until then the project counts as paused
        if (cur.cmd.behaviour === 'coinBalance' && this.memory.intention) {
            this.memory = { ...this.memory, intention: { ...this.memory.intention, paused: true, holding: true } };
            this.resumeAt = this.now() + this.rng.range(8_000, 15_000);
        }
    }

    private attend(target: AttendTarget, holdMs: number, why: string): void {
        if (!this.ctx.visible) return;
        if (this.current && target !== 'user' && target !== 'down') return; // a routine steers its own eyes
        this.note('attend', `${target}: ${why}`);
        this.o.send({ type: 'attend', target, holdMs: Math.round(holdMs), why });
    }

    private say(key: LineKey, kind: SpeechKind): void {
        const now = this.now();
        if (!this.speech.canSay(kind, now)) { this.note('skip', `line ${key}: speech budget`); return; }
        this.speech.spend(kind, now);
        this.note('say', key);
        this.o.send({ type: 'say', key, why: kind });
    }

    private changed(): void { this.o.onChange?.(); }
    private now(): number { return this.o.clock.now(); }
    private note(kind: LogEntry['kind'], text: string): void {
        this.log.push({ at: this.now(), kind, text });
        if (this.log.length > 200) this.log.splice(0, this.log.length - 200);
    }

    /** Development only (the playground): play this behaviour now, through the normal checks. */
    debugPlay(behaviour: LifeBehaviour): boolean {
        if (this.current) this.stop('playground');
        const P: Partial<Record<LifeBehaviour, CommandParams>> = {
            goalCheer: { size: 'medium' }, inspectItem: { slot: 'hat', target: 'hat' }, expenseNod: { n: 1 },
            greet: { style: this.memory.signature ?? 'wave', skill: round2(this.memory.tricks.wave.skill) },
        };
        const cmd = behaviour === 'coinBalance' ? this.coinCommand(false, 'playground') : this.command(behaviour, P[behaviour] ?? this.idleParams(behaviour), 'playground');
        if (!cmd) return false;
        this.start(cmd, 20);
        return true;
    }

    /** Development only: the next idle choice (or a waiting project) happens now. */
    debugIdleNow(): void { this.nextIdleAt = this.now(); if (this.resumeAt !== null) this.resumeAt = this.now(); }

    /** Forget what he learned (Stash screen, "Reset what Stash Bot learned"). His soul's memories are untouched. */
    reset(): void {
        this.memory = newMemory(this.o.owner, this.now());
        this.speech.lessChat = false;
        this.stop('reset');
        this.changed();
    }
}

const round2 = (v: number) => Math.round(v * 100) / 100;
