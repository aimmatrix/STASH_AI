// Stash Bot's life: the shared vocabulary between the app, the director and the scene.
//
// Everything here is cosmetic. No type in this folder can describe spending points,
// saving an expense, moving money or changing a budget: those stay with the server
// and the screens that already confirm them.

export type LifeStage = 'baby' | 'kid' | 'teen' | 'grown';
export type LifeBattery = 'ok' | 'low' | 'glitch' | 'critical' | 'dead';
/** The dedicated Stash screen (rich), or the dashboard card (quiet). */
export type Placement = 'room' | 'card';

// ── what can happen around him ────────────────────────────────────────────────

/**
 * Something that happened, already confirmed by the app. A tap on Save is not an
 * expense: only a committed row is (lib/expenseLoggedEvents.ts). `id` is the
 * de-duplication key, so the same thing delivered twice is noticed once.
 */
export type CompanionEvent =
    /** The scene became visible after `awayMs` (0 on a first visit). */
    | { kind: 'arrive'; id: string; at: number; awayMs: number; first?: boolean }
    /** A direct touch on him (the scene has already answered it on screen). */
    | { kind: 'tap'; id: string; at: number; part: string }
    | { kind: 'pat'; id: string; at: number }
    /** A committed expense. `import` = historical rows (a statement): noted, never celebrated. */
    | { kind: 'expense_saved'; id: string; at: number; source: 'live' | 'offline' | 'import' }
    /**
     * Money went into a goal. `before`/`after` are the goal's saved fraction from the app's own
     * goal maths, after the server confirmed it. A failed or pending contribution is never sent.
     */
    | { kind: 'goal_progress'; id: string; at: number; goalId: string; before: number; after: number }
    /** The server paid points for a goal deposit (no fraction known). */
    | { kind: 'goal_deposit'; id: string; at: number }
    | { kind: 'week_good'; id: string; at: number }
    /** A bank-screenshot scan, following its real state. */
    | { kind: 'scan'; id: string; at: number; phase: 'processing' | 'needs_review' | 'done' | 'failed' }
    /** From the app's budget maths (lib/stashPet/habits.ts budgetMood). */
    | { kind: 'budget'; id: string; at: number; level: 'ok' | 'near' | 'over' }
    /** Trying something on: not owned, nothing spent. */
    | { kind: 'outfit_preview'; id: string; at: number; slot: string; item: string | null }
    /** Only after the purchase succeeded on the server. */
    | { kind: 'purchase'; id: string; at: number; item: string }
    | { kind: 'grew'; id: string; at: number; stage: LifeStage }
    | { kind: 'offline'; id: string; at: number; on: boolean }
    /** A task needs the screen: a keyboard, a sheet, a form error, a scan to review, a purchase in flight. */
    | { kind: 'focus'; id: string; at: number; on: boolean; why: FocusReason }
    /** Something the user said they like or don't (explicit, so it is remembered as such). */
    | { kind: 'preference'; id: string; at: number; key: PreferenceKey; value: boolean };

export type CompanionEventKind = CompanionEvent['kind'];
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** An event as the app sends it: id and time are filled in when missing. */
export type CompanionEventInput = DistributiveOmit<CompanionEvent, 'id' | 'at'> & { id?: string; at?: number };
export type FocusReason = 'keyboard' | 'sheet' | 'form_error' | 'scan_review' | 'purchase' | 'reveal' | 'workout' | 'dialog';
export type PreferenceKey = 'less_chat' | 'likes_coin_trick' | 'likes_antenna' | 'no_greeting';

// ── what he can do ────────────────────────────────────────────────────────────

/** Behaviours the scene knows (stash-pet/scene.js, Life mode), plus a few of its older actions. */
export const LIFE_BEHAVIOURS = [
    // new, with notice → orient → act → settle
    'greet', 'coinBalance', 'antennaSpark', 'inspectItem', 'tidy', 'practiceWave',
    'expenseNod', 'goalCheer', 'goalComplete', 'attentive', 'scanWatch', 'giveSpace', 'proud', 'resume',
    // the scene's existing actions, now chosen by the director
    'stretch', 'sit', 'nod', 'dance', 'walk', 'sip', 'flip', 'tug', 'scroll', 'lick', 'shake', 'read', 'wrist',
] as const;
export type LifeBehaviour = (typeof LIFE_BEHAVIOURS)[number];

/** Where his eyes go. The scene turns these into a gaze target; the head follows. */
export const ATTEND_TARGETS = ['user', 'item', 'hat', 'goal', 'aside', 'down', 'up', 'antenna', 'hand', 'none'] as const;
export type AttendTarget = (typeof ATTEND_TARGETS)[number];

export type CommandParams = Record<string, string | number | boolean>;

/** host → scene. Bounded: a known behaviour or gaze target, never code. */
export type LifeCommand =
    | { type: 'do'; id: string; behaviour: LifeBehaviour; params: CommandParams; expectMs: number; why: string; say?: LineKey }
    | { type: 'cancel'; id: string; reason: string }
    | { type: 'attend'; target: AttendTarget; holdMs: number; why: string }
    | { type: 'say'; key: LineKey; why: string };

/** scene → host, exactly once per 'do'. */
export interface LifeAck {
    id: string;
    behaviour: string;
    outcome: 'done' | 'interrupted' | 'cancelled' | 'skipped';
    /** How far a project got (coin balance attempts, 0–1). */
    progress?: number;
    /** coinBalance: did the coin stay up this time. */
    success?: boolean;
}

/** What the scene says about itself, when it changes. */
export interface SceneFacts {
    held: string | null; // kind of thing in the hand: drink, coin, phone…
    hat: string | null;
    asleep: boolean;
    night: boolean;
}

// ── lines (English sources, translated on the phone) ──────────────────────────

export const LIFE_LINES = {
    trick_success: ['I meant to do that.', 'Nailed it. Obviously.'],
    trick_close: ['Almost. Again.'],
    inspect_hat: ['Important robot business.'],
    inspect_item: ['Ooh. Let me look at this.'],
    resume: ['Right. Where was I?'],
    goal_half: ['Halfway there. That deserves a little dance.'],
    goal_quarter: ['A quarter of the way. Nice.'],
    goal_most: ['Three quarters. Nearly there.'],
    goal_done: ['You did it. The whole goal.'],
    goal_deposit: ['Into the goal it goes.'],
    week_good: ['A whole week on budget. Little dance.'],
    expense: ['Got it. Logged.'],
    offline: ['We can still log it here.'],
    antenna: ['It landed on me!'],
    wave_better: ['Getting better at this.'],
    welcome_back: ['There you are. Hello!', 'Oh, hello! Good timing.'],
    budget_near: ['This week is close to the budget.'],
    budget_over: ['This week is over the budget. One step at a time.'],
    proud: ['Looking sharp.'],
} as const;
export type LineKey = keyof typeof LIFE_LINES;
