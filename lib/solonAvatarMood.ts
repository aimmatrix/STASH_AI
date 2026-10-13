/**
 * lib/solonAvatarMood.ts
 *
 * The rules behind the Solon character's feelings (components/SolonCharacterAvatar):
 * which mood a reply puts them in, which one-shot reaction a poke, a tickle or
 * an interruption earns, and what each of those looks like on the face. Pure,
 * so every rule is unit-tested directly.
 *
 *   mood      lasts for a whole reply (and lingers a moment after it): the
 *             verdict or the words decide it — a "skip it" is angry, a "go for
 *             it" is happy, a reply that comforts someone is concerned.
 *   reaction  a short beat that overrides the mood for a second or two: poked,
 *             tickled, cut off mid-sentence, hearing "I spent £300…", being
 *             told to f*** off with "Let Solon swear" on (the middle finger),
 *             or an idle habit (Shifu nodding off, the banker sniffing).
 *
 * Comedy never lands on hardship: a reply that comforts the user is always
 * 'concerned' — no steam, no sparkles — whatever the verdict says, and a user
 * who is struggling or asks Solon to stop never gets the finger.
 */

import type { SolonCharacter } from './solonCharacter';
import type { Viseme } from './solonAvatarPose';
import type { SolonVerdictSignal } from './solon/verdictSignal';

export type AvatarMood = 'neutral' | 'happy' | 'angry' | 'shocked' | 'suspicious' | 'concerned' | 'laughing';

export type AvatarReaction =
    | 'boing'        // poked on the head: squash, eyes pop
    | 'giggle'       // poked on the body: ticklish
    | 'side-eye'     // poked again: "…really?"
    | 'fume'         // still poking: red face, steam, shaking
    | 'dizzy'        // poked silly: spiral eyes, stars
    | 'double-take'  // the user mentions a spend: eyes pop, jump back
    | 'interrupted'  // cut off mid-sentence: frozen, then offended
    | 'flip-off'     // the user is fighting Solon (swearing on only): the middle finger
    | 'glance'       // idle: looks around the room
    | 'quirk';       // idle: the character's own habit

export type EyeShape = 'open' | 'up' | 'closed' | 'happy' | 'wide' | 'squint' | 'angry' | 'side' | 'dizzy';
export type BrowShape = 'neutral' | 'think' | 'angry' | 'sad' | 'up' | 'skeptic';
export type MouthShape =
    | Viseme
    | 'smile' | 'hmm' | 'sleep'
    | 'grin' | 'frown' | 'grit' | 'shock' | 'smirk' | 'wobble';

/** Comic marks drawn around the head. */
export type MoodMark = 'anger' | 'steam' | 'sparkle' | 'bang' | 'question' | 'stars' | 'note' | 'zzz' | 'sweat' | 'tears';

/** Whole-body moves, played once when a mood or reaction starts. */
export type BodyMove = 'hop' | 'tremble' | 'jump-back' | 'lean-in' | 'boing' | 'giggle' | 'wobble' | 'doze' | 'sniff' | 'glance' | 'nod';

/** Where the eyes point: x and y in -1..1 (0,0 = at you). */
export interface Gaze { x: number; y: number }

export interface Expression {
    eyes: EyeShape;
    brows: BrowShape;
    /** null = keep the pose's own mouth (lip-sync while talking). */
    mouth: MouthShape | null;
    /** 0 none, 1 the drawn cheeks, 2 a proper blush. */
    blush: 0 | 1 | 2;
    /** Red-faced. */
    flush: boolean;
    marks: readonly MoodMark[];
    gaze: Gaze;
}

const AT_YOU: Gaze = { x: 0, y: 0 };

const face = (e: Partial<Expression>): Expression => ({
    eyes: 'open',
    brows: 'neutral',
    mouth: null,
    blush: 1,
    flush: false,
    marks: [],
    gaze: AT_YOU,
    ...e,
});

// ─── Moods ────────────────────────────────────────────────────────────────

/** How each mood looks. `mouth` is used when the character is not talking. */
export const MOOD_FACE: Record<AvatarMood, Expression> = {
    neutral: face({}),
    happy: face({ eyes: 'happy', brows: 'up', mouth: 'grin', blush: 2, marks: ['sparkle'] }),
    angry: face({ eyes: 'angry', brows: 'angry', mouth: 'grit', flush: true, marks: ['anger', 'steam'] }),
    shocked: face({ eyes: 'wide', brows: 'up', mouth: 'shock', marks: ['bang', 'sweat'] }),
    suspicious: face({ eyes: 'side', brows: 'skeptic', mouth: 'smirk', marks: ['question'], gaze: { x: 0.8, y: 0 } }),
    concerned: face({ eyes: 'open', brows: 'sad', mouth: 'wobble', blush: 1 }),
    laughing: face({ eyes: 'happy', brows: 'up', mouth: 'grin', blush: 2, marks: ['tears'] }),
};

/** The move a mood makes as it arrives. Concerned stays still on purpose. */
export const MOOD_MOVE: Record<AvatarMood, BodyMove | null> = {
    neutral: null,
    happy: 'hop',
    angry: 'tremble',
    shocked: 'jump-back',
    suspicious: 'lean-in',
    concerned: null,
    laughing: 'giggle',
};

// Comforting words: Solon drops the act for hardship, and so does the face.
const CONCERNED = /\b(sorry to hear|i'?m (so |really )?sorry|that sounds (hard|tough|rough|scary|stressful)|that'?s (really )?(hard|tough|rough)|be kind to yourself|you'?re not alone|take a (deep )?breath|one step at a time|you'?ll get through|struggling|can'?t afford (rent|food|bills|to eat)|debt collectors?|bailiffs?|payday loans?)\b/i;
const LAUGHING = /(\b(?:ha){2,}\b|\bhehe+\b|\blol\b|\blmao\b|😂|🤣)/i;
const SHOCKED = /(\?!|!\?|\b(how much|excuse me|you did what|are you (serious|joking|kidding)|say that again|run that by me|wait,? what|oh my (god|days|word|goodness)|good heavens|good lord|hai ram|chai|haba|bruh)\b)/i;
const ANGRY = /\b(absolutely not|no way|not a chance|are you (mad|crazy|out of your mind)|have you lost your mind|lost the plot|don'?t you dare|nonsense|rubbish|ridiculous|what were you thinking|over my dead body|put it (back|down)|step away|unhinged|crime scene|hostage situation)\b/i;
const HAPPY = /\b(well done|proud of you|brilliant|amazing|love (that|this|it)|nice one|great (job|choice|move|work|call)|good (job|choice|move|call)|smart move|that'?s the spirit|treat yourself|you deserve|big w|chef'?s kiss|you ate|slay(ed)?)\b/i;
const SUSPICIOUS = /\b(hmm+|really\?|are you sure|is that so|tell me (the truth|honestly)|who are you trying to impress|suspicious|sus|i'?m watching you)\b/i;

const VERDICT_MOOD: Record<SolonVerdictSignal, AvatarMood> = {
    go: 'happy',
    wait: 'suspicious',
    skip: 'angry',
};

export interface ReplyMood {
    mood: AvatarMood;
    /** A beat to play first, before the mood settles (shock, then the verdict). */
    cue: AvatarReaction | null;
}

/**
 * Solon's reply → the mood the character delivers it in.
 *
 * Order matters: comfort beats everything (no comedy on hardship); the
 * verdict is the most reliable signal, so it beats the words; a shocked
 * phrase on a verdict reply becomes a double-take before the verdict mood.
 * The word lists are English: other languages fall back to the verdict, or
 * neutral, which is always a safe face.
 */
export function moodForReply(reply: { text: string; verdict?: SolonVerdictSignal | null }): ReplyMood {
    const text = typeof reply.text === 'string' ? reply.text : '';
    if (CONCERNED.test(text)) return { mood: 'concerned', cue: null };
    const shocked = SHOCKED.test(text);
    if (reply.verdict && VERDICT_MOOD[reply.verdict]) {
        return { mood: VERDICT_MOOD[reply.verdict], cue: shocked ? 'double-take' : null };
    }
    if (LAUGHING.test(text)) return { mood: 'laughing', cue: null };
    if (shocked) return { mood: 'shocked', cue: null };
    if (ANGRY.test(text)) return { mood: 'angry', cue: null };
    if (HAPPY.test(text)) return { mood: 'happy', cue: null };
    if (SUSPICIOUS.test(text)) return { mood: 'suspicious', cue: null };
    return { mood: 'neutral', cue: null };
}

const SPEND_VERB = /\b(spent|spend|spending|bought|buy|buying|ordered|splurged|treated myself|paid|blew)\b/i;
const AMOUNT = /([£$€₹₦]\s?\d|\b\d[\d,.]*\s?(pounds?|quid|dollars?|euros?|grand|k)\b)/i;

// Fighting Solon: insults and brush-offs aimed AT Solon, as speech-to-text
// writes them (sometimes starred: "f***"). English only, whole words. Precision
// over recall: a missed finger costs nothing, a finger at the wrong moment is
// rude for real. "I'm an idiot", "your advice" and "this stupid app keeps
// crashing" (a bug report, not a fight) are not a fight.
const F = String.raw`f[u*][c*][k*]`;
const FIGHTING_SOLON = new RegExp([
    String.raw`\b(?:${F}|screw|sod|bugger|piss)\s+(?:you|u|off)\b(?!\s+(?:my|the|his|her|their|our|him|them|everyone)\b)`,
    // Bare "shut up" is also delight ("shut up, it was half price!"), so it
    // counts only as a brush-off: "oh shut up", "shut up, Solon", or on its own.
    String.raw`\bshut\s+the\s+(?:${F}|hell|heck)\s+up\b`,
    String.raw`\b(?:oh|just|ugh|please|will\s+you|can\s+you|would\s+you)\s+shut\s+up\b`,
    String.raw`\bshut\s+up,?\s+(?:solon|already|mate|man|bro)\b`,
    String.raw`^\W*shut\s+up\W*$`,
    String.raw`\bshut\s+your\s+(?:${F}\w*\s+|bloody\s+)?(?:mouth|face|trap|gob)\b`,
    String.raw`\bstfu\b`,
    String.raw`\byou(?:'re|\s+are)?\s+(?:(?:such|so|a|an|the|absolute|complete|total|utter|real|little|bloody|${F}\w*|stupid|useless|dumb)\s+){0,3}(?:idiot|moron|muppet|clown|joke|loser|prick|dick|dickhead|knob|knobhead|twat|wanker|tosser|bellend|arsehole|asshole|bastard|bitch|cunt|dumbass|jackass|pillock|plonker|useless|stupid|dumb|worst)\b`,
    String.raw`\b(?:stupid|useless|dumb|shit|shitty|crap|crappy|rubbish|bloody|${F}\w*)\s+(?:bot|robot|ai|solon|machine)\b`,
    String.raw`\bi\s+hate\s+you\b`,
    String.raw`\bup\s+yours\b`,
    String.raw`\bbite\s+me\b`,
    String.raw`\bkiss\s+my\s+(?:ass|arse)\b`,
    String.raw`\bgo\s+to\s+hell\b(?!')`,
    String.raw`\b(?:nobody|no\s+one|who)\s+asked\s+you\b`,
    String.raw`\bmind\s+your\s+own\s+(?:${F}\w*\s+)?business\b`,
    String.raw`\bdon'?t\s+tell\s+me\s+what\s+to\s+do\b`,
].join('|'), 'i');
// Never flip off someone who is struggling or asking Solon to stop: both end
// the roast on the server (the ROAST prompt and roastFloorGuard), so the face
// stops fighting too, however hard they swore.
const NOT_A_FIGHT = /\b(stop|enough|too far|not funny|that hurt|hurts? my feelings|be (nice|kind)|rent|bills?|debts?|overdra(ft|wn)|can'?t (afford|pay)|cannot (afford|pay)|struggling|evict\w*|bailiffs?|debt collectors?|payday loans?|food ?bank|lost my job|laid off|redundan\w+|kill myself|suicid\w*|end it all|self[- ]harm|want to die|depress\w*|anxiety|anxious|panic\w*|crying|cried|in tears|grief|funeral|passed away|died)\b/i;

const normalise = (text: string) => text.replace(/[‘’]/g, "'");

/**
 * The user is struggling or asks Solon to stop. The server ends the roast for
 * the REST of the call on this (and on hardship it sees in the numbers), so a
 * call that ever hears it never shows the finger again.
 */
export function endsTheRoast(transcript: string): boolean {
    return typeof transcript === 'string' && NOT_A_FIGHT.test(normalise(transcript));
}

/** The user is having a go at Solon (and is not struggling or asking to stop). */
export function isFightingSolon(transcript: string): boolean {
    if (typeof transcript !== 'string') return false;
    const text = normalise(transcript);
    return FIGHTING_SOLON.test(text) && !NOT_A_FIGHT.test(text);
}

/**
 * What the user just said → a reaction while Solon thinks. "I spent £300 on
 * trainers" earns a double-take before the answer arrives. With "Let Solon
 * swear" on, a user fighting Solon gets the middle finger instead; with it off
 * (and on every older binary) the finger never shows.
 */
export function cueForUserTurn(transcript: string, opts?: { swearing?: boolean }): AvatarReaction | null {
    if (typeof transcript !== 'string') return null;
    if (opts?.swearing === true && isFightingSolon(transcript)) return 'flip-off';
    return SPEND_VERB.test(transcript) && AMOUNT.test(transcript) ? 'double-take' : null;
}

// ─── Pokes ────────────────────────────────────────────────────────────────

export type PokeZone = 'head' | 'body';

/** Pokes further apart than this start the count again. */
export const POKE_RESET_MS = 3500;

/**
 * The nth poke in a run → the reaction. It escalates: a startled boing, a
 * "…really?" side-eye, steam, then they're poked silly. The body is ticklish
 * until they lose patience.
 */
export function pokeReaction(count: number, zone: PokeZone): AvatarReaction {
    const n = Number.isFinite(count) ? Math.max(1, Math.trunc(count)) : 1;
    if (n >= 8) return 'dizzy';
    if (n >= 5) return 'fume';
    if (zone === 'body') return 'giggle';
    if (n >= 3) return 'side-eye';
    return 'boing';
}

// ─── Reactions ────────────────────────────────────────────────────────────

export interface ReactionPhase {
    ms: number;
    face: Expression;
    /** A hand held up for this phase (it drops again in the next one). */
    hand?: 'middle-finger';
}

export interface ReactionSpec {
    phases: readonly ReactionPhase[];
    move: BodyMove | null;
    haptic: 'light' | 'medium' | 'heavy' | null;
}

const REACTIONS: Record<Exclude<AvatarReaction, 'quirk'>, ReactionSpec> = {
    boing: {
        phases: [
            { ms: 450, face: face({ eyes: 'wide', brows: 'up', mouth: 'o', marks: ['bang'] }) },
            { ms: 350, face: face({ eyes: 'closed', brows: 'up', mouth: 'smile' }) },
        ],
        move: 'boing',
        haptic: 'light',
    },
    giggle: {
        phases: [{ ms: 1300, face: face({ eyes: 'happy', brows: 'up', mouth: 'grin', blush: 2, marks: ['note'] }) }],
        move: 'giggle',
        haptic: 'light',
    },
    'side-eye': {
        phases: [{ ms: 1500, face: face({ eyes: 'side', brows: 'skeptic', mouth: 'hmm', marks: ['question'], gaze: { x: 0.9, y: 0 } }) }],
        move: 'lean-in',
        haptic: 'light',
    },
    fume: {
        phases: [{ ms: 2200, face: face({ eyes: 'angry', brows: 'angry', mouth: 'grit', flush: true, marks: ['anger', 'steam'] }) }],
        move: 'tremble',
        haptic: 'medium',
    },
    dizzy: {
        phases: [{ ms: 2600, face: face({ eyes: 'dizzy', brows: 'sad', mouth: 'wobble', marks: ['stars'] }) }],
        move: 'wobble',
        haptic: 'heavy',
    },
    'double-take': {
        phases: [{ ms: 950, face: face({ eyes: 'wide', brows: 'up', mouth: 'shock', marks: ['bang', 'sweat'] }) }],
        move: 'jump-back',
        haptic: null,
    },
    interrupted: {
        phases: [
            { ms: 450, face: face({ eyes: 'wide', brows: 'up', mouth: 'o', marks: ['bang'] }) },
            { ms: 900, face: face({ eyes: 'side', brows: 'skeptic', mouth: 'frown', gaze: { x: -0.8, y: 0 } }) },
        ],
        move: 'jump-back',
        haptic: null,
    },
    // "Excuse me?" — then the finger, unbothered — then pleased with itself as it drops.
    'flip-off': {
        phases: [
            { ms: 350, face: face({ eyes: 'wide', brows: 'up', mouth: 'o' }) },
            { ms: 1700, face: face({ eyes: 'squint', brows: 'skeptic', mouth: 'smirk' }), hand: 'middle-finger' },
            { ms: 350, face: face({ eyes: 'happy', brows: 'up', mouth: 'smirk' }) },
        ],
        move: 'lean-in',
        haptic: null,
    },
    glance: {
        phases: [
            { ms: 700, face: face({ gaze: { x: -0.9, y: 0 } }) },
            { ms: 700, face: face({ gaze: { x: 0.9, y: -0.2 } }) },
            { ms: 300, face: face({}) },
        ],
        move: 'glance',
        haptic: null,
    },
};

/**
 * Each character's idle habit, from its personality: Solon's eyebrow, the
 * Mum's look, the Aunty's head tilt, the banker's sniff, the bestie laughing
 * at her phone, Shifu nodding off.
 */
const QUIRKS: Record<SolonCharacter, ReactionSpec> = {
    solon: {
        phases: [{ ms: 1400, face: face({ brows: 'skeptic', mouth: 'smirk' }) }],
        move: 'nod',
        haptic: null,
    },
    african_mum: {
        phases: [{ ms: 1600, face: face({ eyes: 'side', brows: 'skeptic', mouth: 'hmm', gaze: { x: 0.9, y: 0 } }) }],
        move: 'lean-in',
        haptic: null,
    },
    desi_aunty: {
        phases: [{ ms: 1600, face: face({ eyes: 'happy', mouth: 'smile', blush: 2 }) }],
        move: 'wobble',
        haptic: null,
    },
    posh_banker: {
        phases: [{ ms: 1500, face: face({ eyes: 'closed', brows: 'up', mouth: 'smirk' }) }],
        move: 'sniff',
        haptic: null,
    },
    gen_z_bestie: {
        phases: [{ ms: 1400, face: face({ eyes: 'happy', brows: 'up', mouth: 'grin', blush: 2, gaze: { x: 0.6, y: 0.8 } }) }],
        move: 'giggle',
        haptic: null,
    },
    wise_shifu: {
        phases: [
            { ms: 1900, face: face({ eyes: 'closed', mouth: 'sleep', marks: ['zzz'] }) },
            { ms: 600, face: face({ eyes: 'wide', brows: 'up', mouth: 'o', marks: ['bang'] }) },
        ],
        move: 'doze',
        haptic: null,
    },
    recap: {
        phases: [{ ms: 1200, face: face({ brows: 'skeptic', mouth: 'smirk' }) }],
        move: 'nod',
        haptic: null,
    },
};

export function reactionSpec(reaction: AvatarReaction, character: SolonCharacter): ReactionSpec {
    if (reaction === 'quirk') return QUIRKS[character] ?? QUIRKS.solon;
    return REACTIONS[reaction];
}

export function reactionDurationMs(spec: ReactionSpec): number {
    return spec.phases.reduce((sum, p) => sum + p.ms, 0);
}

/** The phase showing `elapsedMs` into a reaction, or null once it is over. */
export function reactionPhaseAt(spec: ReactionSpec, elapsedMs: number): ReactionPhase | null {
    if (!(elapsedMs >= 0)) return null;
    let t = 0;
    for (const phase of spec.phases) {
        t += phase.ms;
        if (elapsedMs < t) return phase;
    }
    return null;
}

/** How long a reply's mood stays on the face after the character stops talking. */
export const MOOD_LINGER_MS = 1400;
