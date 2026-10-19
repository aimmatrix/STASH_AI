// Everything Stash Bot can choose to do, with when it makes sense.
//
// One row per behaviour: who can do it (stage, what he holds), how long it takes, how
// soon it may come back (cooldown), how much a recent repeat counts against it, whether
// a tap may interrupt it, and what it becomes with Reduce Motion (the scene plays a
// face-and-light version of every new behaviour; older actions are skipped). Every row
// is cosmetic: the `cosmetic: true` literal is required by the type, so a behaviour that
// spends points or touches money cannot be added here.

import type { LifeBehaviour, LifeStage, Placement } from './types';
import type { LifeTone } from './state';

export type BehaviourKind =
    /** Chosen by the director when nothing else is going on. */
    | 'idle'
    /** A project with progress that survives interruption. */
    | 'project'
    /** An answer to something that happened. */
    | 'reaction'
    /** Stepping back so the user can work. */
    | 'quiet';

export interface IdleCtx {
    stage: LifeStage;
    held: string | null;
    hat: string | null;
    night: boolean;
    tone: LifeTone;
    curiosity: number;
    energy: number;
    stimulation: number;
    placement: Placement;
    /** Personality dials from the soul, 0–100 (stashBotMind.ts). */
    soul: { cute: number; drama: number; sass: number; moody: number };
    /** Preferences the user stated or showed (memory.ts). */
    likes: { coin: number; antenna: number };
    skill: { wave: number; coinBalance: number };
}

export interface BehaviourDef {
    id: LifeBehaviour;
    kind: BehaviourKind;
    cosmetic: true;
    /** Typical length; the watchdog waits this long plus a margin for the scene's answer. */
    durationMs: number;
    cooldownMs: number;
    /** How much each play in the last 10 minutes divides its weight by (1 + n × penalty). */
    repeatPenalty: number;
    /** May a tap or a more important event cut it short? Projects always settle their prop first. */
    interruptible: boolean;
    /** Arms needed (a baby has none). */
    needsArms?: boolean;
    /** Something in the hand of this kind. */
    needsHeld?: string;
    /** Only in the dedicated room (too big for a card). */
    roomOnly?: boolean;
    /** Base weight for idle picks (0 = never picked idly). */
    weight: (c: IdleCtx) => number;
}

const ARMS = (s: LifeStage) => s !== 'baby';

export const CATALOGUE: Record<LifeBehaviour, BehaviourDef> = {
    // ── his own little projects and habits ───────────────────────────────────
    coinBalance: {
        id: 'coinBalance', kind: 'project', cosmetic: true, durationMs: 9000, cooldownMs: 150_000, repeatPenalty: 1.2,
        interruptible: true, roomOnly: true,
        // he likes it more as he gets better, and more if you have shown you like it
        weight: (c) => (c.held ? 0 : (0.9 + c.curiosity) * (1 + 0.6 * c.skill.coinBalance) * (1 + c.likes.coin) * (c.tone === 'sleepy' ? 0.2 : 1)),
    },
    antennaSpark: {
        id: 'antennaSpark', kind: 'idle', cosmetic: true, durationMs: 6500, cooldownMs: 300_000, repeatPenalty: 2,
        interruptible: true, roomOnly: true,
        weight: (c) => 0.35 * (0.5 + c.curiosity) * (1 + c.likes.antenna) * (c.night ? 1.4 : 1),
    },
    tidy: {
        id: 'tidy', kind: 'idle', cosmetic: true, durationMs: 4200, cooldownMs: 90_000, repeatPenalty: 1.5,
        interruptible: true, needsArms: true,
        // signature: he straightens what he wears (a hat most of all)
        weight: (c) => (c.hat ? 1.1 : 0.45) * (0.7 + c.soul.cute / 200),
    },
    practiceWave: {
        id: 'practiceWave', kind: 'idle', cosmetic: true, durationMs: 5200, cooldownMs: 240_000, repeatPenalty: 2,
        interruptible: true, needsArms: true, roomOnly: true,
        // practises while it is still a work in progress
        weight: (c) => (c.skill.wave < 0.85 ? 0.8 * (1 - c.skill.wave) + 0.15 : 0.05),
    },
    // the scene's older actions, now picked with cooldowns and repeat penalties instead of at random
    stretch: { id: 'stretch', kind: 'idle', cosmetic: true, durationMs: 2800, cooldownMs: 120_000, repeatPenalty: 2, interruptible: true, needsArms: true, weight: (c) => (c.tone === 'sleepy' ? 1 : 0.35) },
    sit: { id: 'sit', kind: 'idle', cosmetic: true, durationMs: 6400, cooldownMs: 180_000, repeatPenalty: 2, interruptible: true, needsArms: true, roomOnly: true, weight: (c) => (c.energy < 0.45 ? 0.8 : 0.25) },
    nod: { id: 'nod', kind: 'idle', cosmetic: true, durationMs: 3400, cooldownMs: 120_000, repeatPenalty: 2, interruptible: true, needsArms: true, weight: (c) => (c.tone === 'sleepy' || c.night ? 0.9 : 0) },
    dance: { id: 'dance', kind: 'idle', cosmetic: true, durationMs: 4400, cooldownMs: 300_000, repeatPenalty: 3, interruptible: true, needsArms: true, roomOnly: true, weight: (c) => (c.tone === 'bright' ? 0.6 : 0.12) * (0.6 + c.soul.drama / 100) },
    walk: { id: 'walk', kind: 'idle', cosmetic: true, durationMs: 6000, cooldownMs: 200_000, repeatPenalty: 2, interruptible: true, needsArms: true, roomOnly: true, weight: (c) => 0.25 * (0.5 + c.curiosity) },
    sip: { id: 'sip', kind: 'idle', cosmetic: true, durationMs: 3200, cooldownMs: 60_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'drink', weight: () => 0.9 },
    flip: { id: 'flip', kind: 'idle', cosmetic: true, durationMs: 1700, cooldownMs: 60_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'coin', weight: () => 0.9 },
    tug: { id: 'tug', kind: 'idle', cosmetic: true, durationMs: 1900, cooldownMs: 60_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'balloon', weight: () => 0.7 },
    scroll: { id: 'scroll', kind: 'idle', cosmetic: true, durationMs: 3400, cooldownMs: 90_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'phone', weight: () => 0.8 },
    lick: { id: 'lick', kind: 'idle', cosmetic: true, durationMs: 3000, cooldownMs: 60_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'icecream', weight: () => 0.8 },
    shake: { id: 'shake', kind: 'idle', cosmetic: true, durationMs: 2000, cooldownMs: 90_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'piggy', weight: () => 0.7 },
    read: { id: 'read', kind: 'idle', cosmetic: true, durationMs: 3400, cooldownMs: 90_000, repeatPenalty: 1.5, interruptible: true, needsArms: true, needsHeld: 'receipt', weight: () => 0.7 },
    wrist: { id: 'wrist', kind: 'idle', cosmetic: true, durationMs: 2600, cooldownMs: 120_000, repeatPenalty: 2, interruptible: true, needsArms: true, weight: () => 0 }, // only when he wears a watch (director adds it)

    // ── answers to what happened ─────────────────────────────────────────────
    greet: { id: 'greet', kind: 'reaction', cosmetic: true, durationMs: 3200, cooldownMs: 20 * 60_000, repeatPenalty: 0, interruptible: true, weight: () => 0 },
    resume: { id: 'resume', kind: 'reaction', cosmetic: true, durationMs: 2200, cooldownMs: 0, repeatPenalty: 0, interruptible: true, roomOnly: true, weight: () => 0 },
    inspectItem: { id: 'inspectItem', kind: 'reaction', cosmetic: true, durationMs: 3400, cooldownMs: 0, repeatPenalty: 0, interruptible: true, weight: () => 0 },
    proud: { id: 'proud', kind: 'reaction', cosmetic: true, durationMs: 2600, cooldownMs: 0, repeatPenalty: 0, interruptible: true, weight: () => 0 },
    expenseNod: { id: 'expenseNod', kind: 'reaction', cosmetic: true, durationMs: 1800, cooldownMs: 0, repeatPenalty: 0, interruptible: true, weight: () => 0 },
    goalCheer: { id: 'goalCheer', kind: 'reaction', cosmetic: true, durationMs: 3600, cooldownMs: 0, repeatPenalty: 0, interruptible: false, weight: () => 0 },
    goalComplete: { id: 'goalComplete', kind: 'reaction', cosmetic: true, durationMs: 6200, cooldownMs: 0, repeatPenalty: 0, interruptible: false, weight: () => 0 },
    scanWatch: { id: 'scanWatch', kind: 'reaction', cosmetic: true, durationMs: 4000, cooldownMs: 0, repeatPenalty: 0, interruptible: true, weight: () => 0 },

    // ── stepping back ────────────────────────────────────────────────────────
    attentive: { id: 'attentive', kind: 'quiet', cosmetic: true, durationMs: 3000, cooldownMs: 10 * 60_000, repeatPenalty: 0, interruptible: true, weight: () => 0 },
    giveSpace: { id: 'giveSpace', kind: 'quiet', cosmetic: true, durationMs: 1600, cooldownMs: 0, repeatPenalty: 0, interruptible: true, weight: () => 0 },
};

/** Things the scene can only do while holding something of this kind. */
export const HELD_ACTIONS: Record<string, LifeBehaviour> = { drink: 'sip', coin: 'flip', balloon: 'tug', phone: 'scroll', icecream: 'lick', piggy: 'shake', receipt: 'read' };

/** Can he do this at all, here and now (before any scoring)? */
export function canDo(def: BehaviourDef, c: Pick<IdleCtx, 'stage' | 'held' | 'placement'>): boolean {
    if (def.needsArms && !ARMS(c.stage)) return false;
    if (def.needsHeld && def.needsHeld !== c.held) return false;
    if (def.roomOnly && c.placement !== 'room') return false;
    return true;
}
