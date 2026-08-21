import {
    buildInviteUrl,
    buildShareMessage,
    parseInviteUrl,
} from '../lib/inviteLinks';

describe('invite link domain migration', () => {
    it('uses stashai.co.uk for every newly produced web link', () => {
        expect(buildInviteUrl('split', ' ab12cd ')).toBe(
            'https://stashai.co.uk/join/AB12CD?k=split',
        );
        expect(buildInviteUrl('goal', 'ZX90')).toBe(
            'https://stashai.co.uk/join/ZX90?k=goal',
        );
        expect(buildShareMessage({ kind: 'challenge', code: 'SUMMER1', title: 'Summer' }))
            .toContain('https://stashai.co.uk/join/SUMMER1?k=challenge');
        expect(buildShareMessage({ kind: 'challenge', code: 'SUMMER1', title: 'Summer' }))
            .not.toContain('astraai.co.uk');
    });

    it('continues parsing previously shared links from the legacy host', () => {
        expect(parseInviteUrl('https://stash.astraai.co.uk/join/AB12CD?k=goal')).toEqual({
            kind: 'goal',
            code: 'AB12CD',
        });
        expect(parseInviteUrl('https://www.stash.astraai.co.uk/join/SUMMER1?k=challenge')).toEqual({
            kind: 'challenge',
            code: 'SUMMER1',
        });
    });

    it('does not accept unrelated Astra AI hosts', () => {
        expect(parseInviteUrl('https://astraai.co.uk/join/AB12CD?k=split')).toBeNull();
        expect(parseInviteUrl('https://other.astraai.co.uk/join/AB12CD?k=split')).toBeNull();
    });
});
