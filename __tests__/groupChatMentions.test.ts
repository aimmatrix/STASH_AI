import {
    applyMention,
    detectMentionInText,
    detectMentionQuery,
    filterMentionOptions,
    filterMemberMentions,
} from '../lib/groupChatMentions';

describe('detectMentionQuery', () => {
    it('returns null when the text is empty', () => {
        expect(detectMentionQuery('')).toBeNull();
    });

    it('detects a bare @ at the start of input', () => {
        const m = detectMentionQuery('@');
        expect(m).toEqual({ at: 0, end: 1, query: '' });
    });

    it('detects an @ after whitespace', () => {
        const m = detectMentionQuery('hey @at');
        expect(m).toEqual({ at: 4, end: 7, query: 'at' });
    });

    it('keeps periods inside a username mention token', () => {
        const m = detectMentionQuery('hey @jane.doe');
        expect(m).toEqual({ at: 4, end: 13, query: 'jane.doe' });
    });

    it('ignores email-style @ (preceded by a word char)', () => {
        expect(detectMentionQuery('me@example.com')).toBeNull();
    });

    it('returns null when caret is past the mention token', () => {
        // "@atlas " — caret after the trailing space → not in a mention token.
        expect(detectMentionQuery('@atlas ')).toBeNull();
    });

    it('respects the caret position when given', () => {
        const text = '@atlas hello';
        // Caret in the middle of the mention.
        expect(detectMentionQuery(text, 4)).toEqual({ at: 0, end: 4, query: 'atl' });
    });
});

describe('filterMentionOptions', () => {
    it('returns all personas when query is empty', () => {
        const opts = filterMentionOptions('');
        expect(opts.map((o) => o.persona)).toEqual(['atlas', 'solon', 'simulator']);
    });

    it('filters to Atlas when query starts with a', () => {
        const opts = filterMentionOptions('a');
        expect(opts.map((o) => o.persona)).toEqual(['atlas']);
    });

    it('lists both Solon and Simulator for the ambiguous "s" prefix', () => {
        expect(filterMentionOptions('s').map((o) => o.persona)).toEqual(['solon', 'simulator']);
    });

    it('filters to Solon when query starts with sol', () => {
        const opts = filterMentionOptions('sol');
        expect(opts.map((o) => o.persona)).toEqual(['solon']);
    });

    it('filters to Simulator when query starts with si', () => {
        expect(filterMentionOptions('si').map((o) => o.persona)).toEqual(['simulator']);
    });

    it('returns empty when nothing matches', () => {
        expect(filterMentionOptions('xyz')).toEqual([]);
    });

    it('matches case-insensitively', () => {
        expect(filterMentionOptions('AT').map((o) => o.persona)).toEqual(['atlas']);
    });
});

describe('detectMentionInText', () => {
    it('detects a mention at the start of the message', () => {
        expect(detectMentionInText('@atlas hi')).toBe('atlas');
    });

    it('detects a mention after other words', () => {
        expect(detectMentionInText('hey @solon')).toBe('solon');
    });

    it('does not match "@atlassian" as a mention', () => {
        expect(detectMentionInText('@atlassian')).toBeNull();
    });

    it('does not match an email-style "bob@atlas.io"', () => {
        expect(detectMentionInText('bob@atlas.io')).toBeNull();
    });

    it('matches case-insensitively', () => {
        expect(detectMentionInText('@ATLAS')).toBe('atlas');
    });

    it('matches when the mention is followed by punctuation', () => {
        expect(detectMentionInText('@atlas.')).toBe('atlas');
    });

    it('returns the last mentioned persona when multiple are present', () => {
        expect(detectMentionInText('@atlas or maybe @solon?')).toBe('solon');
    });

    it('returns null for an empty body', () => {
        expect(detectMentionInText('')).toBeNull();
    });
});

describe('applyMention', () => {
    it('replaces a bare @ with the full mention plus trailing space', () => {
        const match = detectMentionQuery('@')!;
        const out = applyMention('@', match, 'atlas');
        expect(out.text).toBe('@atlas ');
        expect(out.caret).toBe(7);
    });

    it('replaces a partial query with the chosen persona', () => {
        const text = 'hey @at';
        const match = detectMentionQuery(text)!;
        const out = applyMention(text, match, 'atlas');
        expect(out.text).toBe('hey @atlas ');
        expect(out.caret).toBe(11);
    });

    it('preserves text after the cursor', () => {
        const text = 'hey @s there';
        // Caret positioned right after the 's'.
        const match = detectMentionQuery(text, 6)!;
        const out = applyMention(text, match, 'solon');
        expect(out.text).toBe('hey @solon  there');
        expect(out.caret).toBe('hey @solon '.length);
    });
});


describe('group member mentions', () => {
    const members = [
        { id: 'self', username: 'me', label: 'Me' },
        { id: 'friend', username: 'sarah_j', label: 'Sarah Jones' },
        { id: 'no-handle', username: null, label: 'New member' },
    ];
    it('offers other members by username or display name, without inventing handles', () => {
        expect(filterMemberMentions('', members, 'self').map((m: { persona: string }) => m.persona)).toEqual(['sarah_j']);
        expect(filterMemberMentions('SAR', members, 'self')).toHaveLength(1);
        expect(filterMemberMentions('jones', members, 'self')).toHaveLength(1);
        expect(filterMemberMentions('unknown', members, 'self')).toHaveLength(0);
    });
    it('inserts a friend into the middle of a message without invoking a coach', () => {
        const text = 'Hello @sar see you';
        const match = detectMentionQuery(text, 10)!;
        const result = applyMention(text, match, 'sarah_j');
        expect(result.text).toBe('Hello @sarah_j  see you');
        expect(detectMentionInText(result.text)).toBeNull();
    });
});
