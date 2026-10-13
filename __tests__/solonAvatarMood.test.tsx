import React from 'react';
import { Circle, Ellipse, G, Path } from 'react-native-svg';

import { hex6, shade } from '../components/solonAvatar/volume';
import {
    MOOD_FACE,
    MOOD_MOVE,
    cueForUserTurn,
    endsTheRoast,
    isFightingSolon,
    moodForReply,
    pokeReaction,
    reactionDurationMs,
    reactionPhaseAt,
    reactionSpec,
    type AvatarReaction,
} from '../lib/solonAvatarMood';
import { SOLON_CHARACTER_ORDER } from '../lib/solonCharacter';

describe('moodForReply', () => {
    it('reads the verdict first: go is happy, wait is suspicious, skip is angry', () => {
        expect(moodForReply({ text: 'Fine.', verdict: 'go' })).toEqual({ mood: 'happy', cue: null });
        expect(moodForReply({ text: 'Fine.', verdict: 'wait' })).toEqual({ mood: 'suspicious', cue: null });
        expect(moodForReply({ text: 'Fine.', verdict: 'skip' })).toEqual({ mood: 'angry', cue: null });
    });

    it('opens a shocked verdict with a double-take, then the verdict mood', () => {
        expect(moodForReply({ text: 'A hundred and eighty pounds?! On a hoodie?', verdict: 'skip' }))
            .toEqual({ mood: 'angry', cue: 'double-take' });
    });

    it('never jokes at hardship: comfort beats every verdict and every joke word', () => {
        expect(moodForReply({ text: "I'm sorry, that sounds really hard. One step at a time.", verdict: 'skip' }).mood)
            .toBe('concerned');
        expect(moodForReply({ text: "That's tough. Haha, no — you're not alone in this." }).mood).toBe('concerned');
        expect(moodForReply({ text: 'If debt collectors are calling, we start there.' }).mood).toBe('concerned');
    });

    it('falls back to the words when there is no verdict', () => {
        expect(moodForReply({ text: 'Haha, a whole wheel of cheese.' }).mood).toBe('laughing');
        expect(moodForReply({ text: 'Excuse me? Say that again, slowly.' }).mood).toBe('shocked');
        expect(moodForReply({ text: 'Are you mad? Put it back.' }).mood).toBe('angry');
        expect(moodForReply({ text: 'Well done — that is a smart move.' }).mood).toBe('happy');
        expect(moodForReply({ text: 'Hmm. Are you sure about that?' }).mood).toBe('suspicious');
        expect(moodForReply({ text: 'Your rent goes out on the 3rd.' }).mood).toBe('neutral');
    });

    it('is neutral for other languages and junk, which is always a safe face', () => {
        expect(moodForReply({ text: 'Tu loyer part le 3.' }).mood).toBe('neutral');
        expect(moodForReply({ text: undefined as unknown as string }).mood).toBe('neutral');
        expect(moodForReply({ text: '', verdict: 'nope' as never }).mood).toBe('neutral');
    });

    it('does not mistake ordinary words for a mood', () => {
        // "no problem" is not "no way"; "nice" alone is not praise; "stop by" is not a scolding.
        expect(moodForReply({ text: 'No problem, stop by the shop on Friday.' }).mood).toBe('neutral');
    });
});

describe('cueForUserTurn', () => {
    it('double-takes when the user names a spend with an amount', () => {
        expect(cueForUserTurn('I spent £300 on trainers')).toBe('double-take');
        expect(cueForUserTurn('just bought a 2 grand laptop')).toBe('double-take');
        expect(cueForUserTurn('ordered 40 quid of sushi')).toBe('double-take');
    });

    it('stays put without both a spend and an amount', () => {
        expect(cueForUserTurn('I bought some trainers')).toBeNull();
        expect(cueForUserTurn('I have £300 left')).toBeNull();
        expect(cueForUserTurn('')).toBeNull();
        expect(cueForUserTurn(undefined as unknown as string)).toBeNull();
    });

    it('flips off a user fighting Solon, only with swearing on', () => {
        expect(cueForUserTurn('Fuck off, Solon', { swearing: true })).toBe('flip-off');
        expect(cueForUserTurn('Fuck off, Solon', { swearing: false })).toBeNull();
        expect(cueForUserTurn('Fuck off, Solon')).toBeNull();
        // The fight beats the double-take…
        expect(cueForUserTurn('I spent £300, now piss off', { swearing: true })).toBe('flip-off');
        // …and swearing on changes nothing for an ordinary spend.
        expect(cueForUserTurn('I spent £300 on trainers', { swearing: true })).toBe('double-take');
    });
});

describe('isFightingSolon', () => {
    it.each([
        'fuck you',
        'Oh f*** off',
        'Shut up, Solon.',
        'oh shut up',
        'Shut up!',
        'shut the fuck up',
        'shut your mouth',
        'stfu',
        "you're an idiot",
        'You absolute muppet',
        'you are so useless',
        "you're the worst",
        'stupid bot',
        'this fucking AI',
        'I hate you',
        'up yours',
        'bite me',
        'kiss my arse',
        'go to hell',
        'Who asked you?',
        'mind your own business',
        "don't tell me what to do",
        "screw you, I'm buying it",
        'I’m buying it, you’re a joke',
    ])('"%s" is a fight', (text) => {
        expect(isFightingSolon(text)).toBe(true);
    });

    it.each([
        "I'm an idiot with money",
        'Your advice was good',
        'Thank you, Solon',
        'Can you tell me if this is a joke?',
        'This will piss off my landlord',
        "I'm going to hell's kitchen tonight",
        // Delight, not a brush-off.
        'Shut up, it was half price!',
        // A bug report, not a fight.
        'this stupid app keeps crashing',
        'I spent £40 on a jacket',
        '',
    ])('"%s" is not', (text) => {
        expect(isFightingSolon(text)).toBe(false);
    });

    it('never fights someone who is struggling or asks Solon to stop, however hard they swear', () => {
        expect(isFightingSolon("Fuck off, I can't even pay my rent")).toBe(false);
        expect(isFightingSolon("Shut up, I'm in debt")).toBe(false);
        expect(isFightingSolon('Stop it, you idiot')).toBe(false);
        expect(isFightingSolon("Enough, that's not funny, fuck you")).toBe(false);
        expect(isFightingSolon("I'm crying, shut up")).toBe(false);
        expect(isFightingSolon(undefined as unknown as string)).toBe(false);
    });

    it('endsTheRoast spots the turns that end the roast for the rest of the call', () => {
        expect(endsTheRoast('please stop, that is too far')).toBe(true);
        expect(endsTheRoast('I can’t afford my rent this month')).toBe(true);
        expect(endsTheRoast('fuck off, Solon')).toBe(false);
        expect(endsTheRoast(undefined as unknown as string)).toBe(false);
    });
});

describe('pokeReaction', () => {
    it('escalates on the head: boing, side-eye, fuming, then poked silly', () => {
        const run = [1, 2, 3, 4, 5, 6, 7, 8].map(n => pokeReaction(n, 'head'));
        expect(run).toEqual(['boing', 'boing', 'side-eye', 'side-eye', 'fume', 'fume', 'fume', 'dizzy']);
    });

    it('is ticklish on the body until patience runs out', () => {
        expect(pokeReaction(1, 'body')).toBe('giggle');
        expect(pokeReaction(4, 'body')).toBe('giggle');
        expect(pokeReaction(5, 'body')).toBe('fume');
        expect(pokeReaction(9, 'body')).toBe('dizzy');
    });

    it('treats bad counts as a first poke', () => {
        expect(pokeReaction(Number.NaN, 'head')).toBe('boing');
        expect(pokeReaction(-2, 'head')).toBe('boing');
    });
});

describe('reactions', () => {
    const kinds: AvatarReaction[] = ['boing', 'giggle', 'side-eye', 'fume', 'dizzy', 'double-take', 'interrupted', 'flip-off', 'glance', 'quirk'];

    it('every reaction, and every character habit, has at least one timed phase', () => {
        for (const character of SOLON_CHARACTER_ORDER) {
            for (const kind of kinds) {
                const spec = reactionSpec(kind, character);
                expect(spec.phases.length).toBeGreaterThan(0);
                expect(reactionDurationMs(spec)).toBeGreaterThan(0);
                expect(reactionDurationMs(spec)).toBeLessThanOrEqual(3000);
            }
        }
    });

    it('gives each character its own habit', () => {
        const moves = new Set(SOLON_CHARACTER_ORDER.filter(c => c !== 'recap').map(c => reactionSpec('quirk', c).move));
        expect(moves.size).toBeGreaterThanOrEqual(5);
        expect(reactionSpec('quirk', 'wise_shifu').phases[0].face.marks).toContain('zzz');
    });

    it('walks through the phases and then ends', () => {
        const spec = reactionSpec('interrupted', 'solon');
        expect(reactionPhaseAt(spec, 0)?.face.eyes).toBe('wide');
        expect(reactionPhaseAt(spec, 600)?.face.eyes).toBe('side');
        expect(reactionPhaseAt(spec, reactionDurationMs(spec))).toBeNull();
        expect(reactionPhaseAt(spec, Number.NaN)).toBeNull();
    });

    it('the middle finger: a gasp, the finger up (the only phase with a hand), then it drops', () => {
        const spec = reactionSpec('flip-off', 'solon');
        expect(spec.phases.map(p => p.hand ?? null)).toEqual([null, 'middle-finger', null]);
        expect(spec.phases[1].face).toMatchObject({ eyes: 'squint', brows: 'skeptic', mouth: 'smirk' });
        // No steam or anger marks: it is unbothered, not furious.
        expect(spec.phases.every(p => p.face.marks.length === 0 && !p.face.flush)).toBe(true);
        expect(reactionPhaseAt(spec, 1000)?.hand).toBe('middle-finger');
        for (const kind of kinds.filter(k => k !== 'flip-off')) {
            expect(reactionSpec(kind, 'solon').phases.some(p => p.hand)).toBe(false);
        }
    });

    it('only pokes buzz: reactions from the call never fire haptics', () => {
        expect(reactionSpec('double-take', 'solon').haptic).toBeNull();
        expect(reactionSpec('interrupted', 'solon').haptic).toBeNull();
        expect(reactionSpec('flip-off', 'solon').haptic).toBeNull();
        expect(reactionSpec('fume', 'solon').haptic).toBe('medium');
        expect(reactionSpec('dizzy', 'solon').haptic).toBe('heavy');
    });
});

describe('MOOD_FACE', () => {
    it('keeps the concerned face free of comedy', () => {
        expect(MOOD_FACE.concerned.marks).toEqual([]);
        expect(MOOD_FACE.concerned.flush).toBe(false);
        expect(MOOD_MOVE.concerned).toBeNull();
    });

    it('makes angry visibly angry', () => {
        expect(MOOD_FACE.angry).toMatchObject({ eyes: 'angry', brows: 'angry', flush: true });
        expect(MOOD_FACE.angry.marks).toEqual(expect.arrayContaining(['anger', 'steam']));
    });
});

describe('shade (clay lighting)', () => {
    it('normalises hex colours', () => {
        expect(hex6('#ABC')).toBe('aabbcc');
        expect(hex6('#10b981')).toBe('10b981');
        expect(hex6('none')).toBeNull();
        expect(hex6('url(#x)')).toBeNull();
    });

    it('lights solid shapes, pushes a group fill down, and leaves translucent and stroked shapes flat', () => {
        const { node, defs } = shade(
            <G>
                <Ellipse cx={1} cy={1} rx={1} ry={1} fill="#D8A47A" />
                <G fill="#2B211C"><Circle cx={1} cy={1} r={1} /><Circle cx={2} cy={2} r={1} fill="#fff" /></G>
                <Circle cx={1} cy={1} r={1} fill="#E07A5F" opacity={0.22} />
                <Path d="M0 0 L1 1" stroke="#000" fill="none" />
            </G>,
        );
        const flat = JSON.stringify(node, (_k, v) => (typeof v === 'function' ? undefined : v));
        expect(flat).toContain('url(#vd8a47a)');
        expect(flat).toContain('url(#v2b211c)');
        expect(flat).toContain('url(#vffffff)');
        expect(flat).toContain('"fill":"#E07A5F"');
        expect(flat).toContain('"fill":"none"');
        const ids = React.Children.toArray((defs as React.ReactElement<{ children: React.ReactNode }>).props.children)
            .map(c => (c as React.ReactElement<{ id: string }>).props.id)
            .sort();
        expect(ids).toEqual(['v2b211c', 'vd8a47a', 'vffffff']);
    });

    it('needs no defs for a tree with nothing solid', () => {
        expect(shade(<Path d="M0 0" stroke="#000" fill="none" />).defs).toBeNull();
    });
});
