import {
    GET_MONEY_IDEAS,
    GET_MONEY_SECTIONS,
    REGION_ANY,
    type GetMoneyIdea,
} from '../constants/getMoney';
import {
    buildGetMoneyContent,
    buildTagAffinity,
    findIdea,
    ideasForRegion,
    orderIdeas,
    scoreIdea,
} from '../lib/getMoneyContent';
// parseFindMoneyResponse is pure, but lib/findMoney also imports the network
// path — which drags in expo-secure-store via lib/supabase and blows up the
// jest environment on load. Stub the I/O edges; the parser under test is real.
jest.mock('../lib/atlasContext', () => ({ buildAtlasContext: jest.fn() }));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));
jest.mock('../lib/regionService', () => ({
    getCachedRegion: jest.fn(() => null),
    resolveRegion: jest.fn(),
}));

import { parseFindMoneyResponse } from '../lib/findMoney';

// ─── Content integrity ───────────────────────────────────────────────────────
//
// These are the compliance guards, not style checks. The bands in this content
// are the one thing a 16-year-old could misread as guaranteed income, so the
// copy rules are enforced here rather than left to review.

describe('get money content integrity', () => {
    it('has unique, stable ids', () => {
        const ids = GET_MONEY_IDEAS.map((i) => i.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('gives every idea a section, a region and a first step', () => {
        for (const idea of GET_MONEY_IDEAS) {
            expect(GET_MONEY_SECTIONS).toContain(idea.section);
            expect(idea.regions.length).toBeGreaterThan(0);
            expect(idea.title.trim().length).toBeGreaterThan(0);
            expect(idea.blurb.trim().length).toBeGreaterThan(0);
            expect(idea.firstStep.trim().length).toBeGreaterThan(0);
        }
    });

    it('never writes an inverted or negative band', () => {
        for (const idea of GET_MONEY_IDEAS) {
            if (!idea.band) continue;
            expect(idea.band.min).toBeGreaterThanOrEqual(0);
            expect(idea.band.max).toBeGreaterThan(idea.band.min);
            expect(idea.band.currency).toMatch(/^[A-Z]{3}$/);
        }
    });

    it('ships no affiliate links in v1', () => {
        for (const idea of GET_MONEY_IDEAS) {
            expect(idea.affiliateUrl).toBeUndefined();
        }
    });

    it('never promises income', () => {
        // "Could a 16-year-old misread this as guaranteed income?"
        const banned = /\b(guaranteed?|passive income|easy money|risk[- ]free|get rich|make \$?£?\d+ (a|per) (day|week|month))\b/i;
        for (const idea of GET_MONEY_IDEAS) {
            const copy = `${idea.title} ${idea.blurb} ${idea.firstStep} ${idea.ageNote ?? ''}`;
            expect(copy).not.toMatch(banned);
        }
    });

    it('carries no gambling, crypto or MLM content', () => {
        const banned = /\b(crypto|bitcoin|forex|trading|betting|gambling|casino|lottery|MLM|multi[- ]level)\b/i;
        for (const idea of GET_MONEY_IDEAS) {
            const copy = `${idea.title} ${idea.blurb} ${idea.firstStep}`;
            expect(copy).not.toMatch(banned);
        }
    });

    it('gives every section a REGION_ANY fallback so no region renders empty', () => {
        for (const section of GET_MONEY_SECTIONS) {
            expect(ideasForRegion(section, 'ZZ').length).toBeGreaterThan(0);
            expect(ideasForRegion(section, null).length).toBeGreaterThan(0);
        }
    });
});

// ─── Region selection ────────────────────────────────────────────────────────

describe('ideasForRegion', () => {
    it('shows only UK-specific sell ideas to a UK user', () => {
        const ideas = ideasForRegion('sell', 'GB');
        expect(ideas.length).toBeGreaterThan(0);
        for (const idea of ideas) {
            expect(idea.regions).toContain('GB');
            expect(idea.regions).not.toContain(REGION_ANY);
        }
    });

    it('falls back to the generic set for an unsupported region', () => {
        const ideas = ideasForRegion('sell', 'JP');
        expect(ideas.length).toBeGreaterThan(0);
        for (const idea of ideas) {
            expect(idea.regions).toContain(REGION_ANY);
        }
    });

    it('normalizes lowercase region codes', () => {
        expect(ideasForRegion('student', 'gb')).toEqual(ideasForRegion('student', 'GB'));
    });

    it('falls back to generic when a section has no regional entries', () => {
        // Every hustle idea is region-agnostic today; a UK user still gets them.
        expect(ideasForRegion('hustle', 'GB').length).toBeGreaterThan(0);
    });
});

// ─── Personalization ─────────────────────────────────────────────────────────

describe('buildTagAffinity', () => {
    it('returns nothing for missing or empty input', () => {
        expect(buildTagAffinity(null)).toEqual({});
        expect(buildTagAffinity(undefined)).toEqual({});
        expect(buildTagAffinity([])).toEqual({});
    });

    it('weights a merchant hit above a category hit', () => {
        const merchant = buildTagAffinity([{ category: 'Other', description: 'STEAM GAMES' }]);
        const category = buildTagAffinity([{ category: 'Entertainment', description: null }]);
        expect(merchant.gaming ?? 0).toBeGreaterThan(category.gaming ?? 0);
    });

    it('is case-insensitive on merchant names', () => {
        expect(buildTagAffinity([{ description: 'vinted' }]).fashion)
            .toBe(buildTagAffinity([{ description: 'VINTED*ORDER' }]).fashion);
    });

    it('ignores junk rows without throwing', () => {
        expect(() => buildTagAffinity([
            { category: null, description: null },
            {} as never,
        ])).not.toThrow();
    });
});

describe('orderIdeas', () => {
    const sample: GetMoneyIdea[] = [
        { id: 'a', section: 'sell', regions: [REGION_ANY], title: 'A', blurb: '', firstStep: '', effort: 'high', tags: ['fashion'] },
        { id: 'b', section: 'sell', regions: [REGION_ANY], title: 'B', blurb: '', firstStep: '', effort: 'low', tags: ['gaming'] },
        { id: 'c', section: 'sell', regions: [REGION_ANY], title: 'C', blurb: '', firstStep: '', effort: 'medium' },
    ];

    it('keeps the authored order when there is no affinity', () => {
        // b (low) outranks c (medium) outranks a (high) on the effort tiebreak.
        expect(orderIdeas(sample, {}).map((i) => i.id)).toEqual(['b', 'c', 'a']);
    });

    it('promotes an idea matching the user\'s own spending, effort notwithstanding', () => {
        const ordered = orderIdeas(sample, { fashion: 9 });
        expect(ordered[0].id).toBe('a');
    });

    it('is stable — equal score and effort preserve content order', () => {
        const tied: GetMoneyIdea[] = [
            { id: 'x', section: 'sell', regions: [REGION_ANY], title: 'X', blurb: '', firstStep: '', effort: 'low' },
            { id: 'y', section: 'sell', regions: [REGION_ANY], title: 'Y', blurb: '', firstStep: '', effort: 'low' },
        ];
        expect(orderIdeas(tied, {}).map((i) => i.id)).toEqual(['x', 'y']);
    });

    it('scores an untagged idea at zero', () => {
        expect(scoreIdea(sample[2], { fashion: 5, gaming: 5 })).toBe(0);
    });
});

describe('buildGetMoneyContent', () => {
    it('returns every section, populated, for a UK user with no transactions', () => {
        const content = buildGetMoneyContent('GB', []);
        expect(content.map((s) => s.section)).toEqual([...GET_MONEY_SECTIONS]);
        for (const section of content) {
            expect(section.ideas.length).toBeGreaterThan(0);
        }
    });

    it('leads the sell list with tech for a user who buys tech', () => {
        const content = buildGetMoneyContent('GB', [
            { category: 'Shopping', description: 'CURRYS PC WORLD' },
            { category: 'Entertainment', description: 'STEAM' },
            { category: 'Entertainment', description: 'PLAYSTATION NETWORK' },
        ]);
        const sell = content.find((s) => s.section === 'sell')!;
        expect(sell.ideas[0].tags).toEqual(expect.arrayContaining([expect.stringMatching(/tech|gaming/)]));
    });
});

describe('findIdea', () => {
    it('resolves a real id and rejects an invented one', () => {
        expect(findIdea(GET_MONEY_IDEAS[0].id)?.id).toBe(GET_MONEY_IDEAS[0].id);
        expect(findIdea('totally_made_up')).toBeUndefined();
    });
});

// ─── Atlas response validation ───────────────────────────────────────────────

describe('parseFindMoneyResponse', () => {
    const meta = { currencySymbol: '£', incomeMode: 'none', hasHighGoal: true };
    const realId = GET_MONEY_IDEAS[0].id;

    it('never throws on garbage', () => {
        for (const raw of ['', 'not json', '[]', 'null', '{"leaks":"nope"}']) {
            expect(() => parseFindMoneyResponse(raw, meta)).not.toThrow();
        }
        expect(parseFindMoneyResponse('not json', meta).ideas).toEqual([]);
    });

    it('drops ideas the catalogue does not contain', () => {
        const raw = JSON.stringify({
            opening: 'Here you go.',
            leaks: [],
            ideas: [
                { idea_id: 'hallucinated_scheme', why_you: 'trust me' },
                { idea_id: realId, why_you: 'fits you' },
            ],
            goal_tie: null,
        });
        const result = parseFindMoneyResponse(raw, meta);
        expect(result.ideas).toHaveLength(1);
        expect(result.ideas[0].ideaId).toBe(realId);
    });

    it('renders our catalogue title, not the model\'s', () => {
        const raw = JSON.stringify({
            ideas: [{ idea_id: realId, why_you: 'x', title: 'MAKE £500 FAST' }],
        });
        const result = parseFindMoneyResponse(raw, meta);
        expect(result.ideas[0].title).toBe(GET_MONEY_IDEAS[0].title);
    });

    it('caps leaks at two and drops the unusable ones', () => {
        const raw = JSON.stringify({
            leaks: [
                { title: 'Subscriptions', amount_per_month: 12.5, how: 'cancel two' },
                { title: 'No amount', amount_per_month: 0, how: 'nothing' },
                { title: '', amount_per_month: 40, how: 'nameless' },
                { title: 'Takeaways', amount_per_month: 30, how: 'cook twice' },
            ],
        });
        const result = parseFindMoneyResponse(raw, meta);
        expect(result.leaks).toHaveLength(1);
        expect(result.leaks[0].title).toBe('Subscriptions');
    });

    it('coerces a nonsense leak amount rather than rendering it', () => {
        const raw = JSON.stringify({
            leaks: [{ title: 'Weird', amount_per_month: -999, how: 'x' }],
        });
        expect(parseFindMoneyResponse(raw, meta).leaks).toEqual([]);
    });

    it('keeps at most two ideas', () => {
        const ids = GET_MONEY_IDEAS.slice(0, 4).map((i) => i.id);
        const raw = JSON.stringify({ ideas: ids.map((id) => ({ idea_id: id, why_you: 'y' })) });
        expect(parseFindMoneyResponse(raw, meta).ideas).toHaveLength(2);
    });

    it('drops a half-formed goal tie', () => {
        expect(parseFindMoneyResponse(JSON.stringify({ goal_tie: { goal_name: 'Ibiza' } }), meta).goalTie).toBeNull();
        expect(parseFindMoneyResponse(JSON.stringify({
            goal_tie: { goal_name: 'Ibiza', line: 'That covers six weeks of the gap.' },
        }), meta).goalTie).toEqual({ goalName: 'Ibiza', line: 'That covers six weeks of the gap.' });
    });

    it('carries the analytics metadata through untouched', () => {
        const result = parseFindMoneyResponse('{}', meta);
        expect(result.incomeMode).toBe('none');
        expect(result.hasHighGoal).toBe(true);
        expect(result.currencySymbol).toBe('£');
    });
});
