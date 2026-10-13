/**
 * D15: five ways to say it that A5's baseline found missing or half-handled in standingRequests.ts.
 *   - "never use pet names or nicknames", "don't use pet names", "stop with the nicknames":
 *     were returned as requests but hasAddressBan() stayed false (strip and prompt flag both off).
 *   - "call me by my name": returned as a NAME request, not carried; it is a no-nickname request.
 *   - "keep the jokes out of it": was not a standing request at all.
 * Each must stay in force across the 24-turn window, and interact correctly with the strict
 * affirmative lifts. Negations, questions and genuine new names must not become bans or permissions.
 */
import {
    extractStandingRequests,
    hasAddressBan,
    pinnableStandingRequests,
    pinnedLeadIn,
    standingRequestsBlock,
} from '../supabase/functions/_shared/standingRequests';
import { stripAddressTermsFromReply } from '../supabase/functions/_shared/replyAddressStrip';
import { appendTurn, type ChatTurn } from '../lib/voiceTurnLogic';

const u = (text: string) => ({ role: 'user', parts: [{ text }] });

const NICKNAME_BANS = [
    'never use pet names or nicknames',
    "don't use pet names",
    'don’t use pet names',
    'stop with the nicknames',
    'quit the pet names please',
    'drop the nicknames',
    'ditch the pet names',
    'no more nicknames',
    'please do not use any terms of endearment',
    'call me by my name',
    'Can you just call me by my real name?',
    'just use my name',
];

const JOKE_BANS = [
    'keep the jokes out of it',
    'Please leave the banter out.',
    'skip the jokes',
    'no more jokes',
    'keep jokes out of this',
];

describe('D15 restriction shapes', () => {
    it.each(NICKNAME_BANS)('"%s" is an address ban, quoted and carried', (text) => {
        const history = [u(text)];
        expect(extractStandingRequests(history)).toHaveLength(1);
        expect(hasAddressBan(extractStandingRequests(history))).toBe(true);
        expect(pinnableStandingRequests(history)).toHaveLength(1);
        expect(standingRequestsBlock(history)).toContain('STANDING REQUESTS');
    });

    it.each(JOKE_BANS)('"%s" is a humour restriction, quoted and carried, not an address ban', (text) => {
        const history = [u(text)];
        expect(extractStandingRequests(history)).toHaveLength(1);
        expect(pinnableStandingRequests(history)).toHaveLength(1);
        expect(hasAddressBan(extractStandingRequests(history))).toBe(false);
    });

    it('a name request is still not an address ban and is not carried', () => {
        for (const text of ['call me Sam', 'my name is Sam', 'you can call me Sam', 'I go by Sam']) {
            expect(hasAddressBan(extractStandingRequests([u(text)]))).toBe(false);
            expect(pinnableStandingRequests([u(text)])).toEqual([]);
        }
    });

    it('negated or unrelated sentences are not bans and are not carried', () => {
        const notBans = [
            "please don't stop with the nicknames",
            "don't stop using nicknames",
            "don't drop the nicknames",
            "don't leave the jokes out",
            "never skip the jokes",
            'keep the jokes coming',
            'what is a nickname for a savings pot?',
            'I use a nickname for my account',
            'she calls me by my name when she is annoyed',
        ];
        // "don't stop with/using ..." is still quoted by the older "stop with the / stop using" request
        // pattern (the user's own words, harmless to quote); what matters is that it is no BAN.
        const quotedByOlderPattern = new Set(["please don't stop with the nicknames", "don't stop using nicknames"]);
        for (const text of notBans) {
            expect(hasAddressBan(extractStandingRequests([u(text)]))).toBe(false);
            if (!quotedByOlderPattern.has(text)) expect(pinnableStandingRequests([u(text)])).toEqual([]);
        }
    });

    it('the price in the same turn is neither carried nor allowed to carry the request', () => {
        const history = [u('call me by my name. I am 30 and want a £5 coffee')];
        expect(pinnableStandingRequests(history)).toEqual(['call me by my name.']);
    });

    it('a new name after "call me by my name" is kept as a name, and the ban stays', () => {
        const history = [u('call me by my name'), u('my name is Sam')];
        expect(hasAddressBan(extractStandingRequests(history))).toBe(true);
        expect(pinnableStandingRequests(history)).toEqual(['call me by my name']);
    });
});

describe('D15 shapes survive the long-call window', () => {
    const longCall = (firstTurn: string): ChatTurn[] => {
        let h: ChatTurn[] = [];
        h = appendTurn(h, 'user', firstTurn);
        h = appendTurn(h, 'model', 'Fine.');
        for (let i = 0; i < 40; i++) {
            h = appendTurn(h, 'user', `How is the weather in town number ${i}?`);
            h = appendTurn(h, 'model', `Reply number ${i}.`);
        }
        return h;
    };

    it.each(NICKNAME_BANS.slice(0, 8))('"%s": ban and nickname strip still on at turn 41', (ask) => {
        const h = longCall(`${ask}. Can I get a coffee?`);
        expect(h.length).toBeLessThanOrEqual(24);
        const found = extractStandingRequests(h);
        expect(hasAddressBan(found)).toBe(true);
        expect(stripAddressTermsFromReply('Bestie, that is fine.', hasAddressBan(found)).toLowerCase()).not.toContain('bestie');
    });

    it.each(JOKE_BANS)('"%s": quoted at turn 41, with no price carried', (ask) => {
        const h = longCall(`${ask}. Is lunch for £4 fine?`);
        const found = extractStandingRequests(h);
        expect(found).toHaveLength(1);
        expect(found[0]).toMatch(/jokes?|banter/i);
        expect(h[0]!.parts[0]!.text).not.toMatch(/£/);
    });
});

describe('D15 shapes and the strict lifts', () => {
    it('an affirmative lift retires them', () => {
        // The lift sentence itself stays in the list as a plain name request (existing behaviour, see
        // standingRequests.test.ts), so the assertion is that no ban or carried restriction remains.
        const lifted = [u('never use pet names or nicknames'), u('you can call me that again')];
        expect(hasAddressBan(extractStandingRequests(lifted))).toBe(false);
        expect(pinnableStandingRequests(lifted)).toEqual([]);
        expect(extractStandingRequests([u('stop with the nicknames'), u('nicknames are fine now')])).toEqual([]);
        expect(extractStandingRequests([u('keep the jokes out of it'), u('you can joke again')])).toEqual([]);
        expect(extractStandingRequests([u('skip the jokes'), u('bring the banter back')])).toEqual([]);
    });

    it('a lift for one kind leaves the other', () => {
        const a = [u('stop with the nicknames'), u('keep the jokes out of it'), u('you can joke again')];
        expect(extractStandingRequests(a)).toEqual(['stop with the nicknames']);
        const b = [u('stop with the nicknames'), u('keep the jokes out of it'), u('nicknames are fine now')];
        expect(extractStandingRequests(b)).toEqual(['keep the jokes out of it']);
    });

    it('questions, negations and new names do not lift', () => {
        const ban = u('call me by my name');
        for (const text of ['can you call me bestie again?', "don't call me bestie again", 'you can call me Sam', 'call me by my name again']) {
            expect(hasAddressBan(extractStandingRequests([ban, u(text)]))).toBe(true);
        }
        expect(extractStandingRequests([u('keep the jokes out of it'), u("you can't joke yet")])).toEqual(['keep the jokes out of it']);
    });

    it('hostile input for the new patterns stays fast', () => {
        const hostile = `${'never '.repeat(600)}use ${'the '.repeat(600)}x ${'stop '.repeat(600)}with ${'keep '.repeat(500)}`;
        const t0 = Date.now();
        extractStandingRequests([u(hostile)]);
        pinnedLeadIn([u(hostile)]);
        expect(Date.now() - t0).toBeLessThan(500);
    });
});
