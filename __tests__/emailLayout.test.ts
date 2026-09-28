// Pins the product email layout (_shared/emailLayout.ts): the two copy
// conventions it draws specially (numbered tips, the founder sign-off), HTML
// escaping of everything a caller passes in, and the footer each email class
// gets.

import { readFileSync } from 'fs';
import { join } from 'path';

import {
    FOUNDER_SIGNATURE,
    layoutBlocks,
    renderEmailHtml,
} from '../supabase/functions/_shared/emailLayout';

const UNSUB = 'https://x.supabase.co/functions/v1/lifecycle-unsubscribe?u=abc&sig=def';

function render(paragraphs: string[], unsubscribeUrl: string | null = UNSUB): string {
    return renderEmailHtml({
        heading: 'A few days of free Pro left',
        paragraphs,
        cta: 'Open Stash',
        ctaUrl: 'https://stashai.co.uk',
        unsubscribeUrl,
    });
}

describe('layoutBlocks', () => {
    it('groups consecutive numbered paragraphs into one list, first sentence as the title', () => {
        const { blocks } = layoutBlocks([
            'Hi Sam, here are two things:',
            '1. Call Solon. Tap the call button and talk it through.',
            '2. Ask "what if?". The simulator shows what happens.',
            'That is all.',
        ]);
        expect(blocks).toEqual([
            { kind: 'paragraph', text: 'Hi Sam, here are two things:' },
            {
                kind: 'list',
                items: [
                    { n: '1', title: 'Call Solon', body: 'Tap the call button and talk it through.' },
                    { n: '2', title: 'Ask "what if?"', body: 'The simulator shows what happens.' },
                ],
            },
            { kind: 'paragraph', text: 'That is all.' },
        ]);
    });

    it('keeps a one-sentence item whole as its title', () => {
        const { blocks } = layoutBlocks(['1. Update the app']);
        expect(blocks).toEqual([{ kind: 'list', items: [{ n: '1', title: 'Update the app', body: '' }] }]);
    });

    it('pulls the founder signature out of the body', () => {
        const { blocks, signed } = layoutBlocks(['Hello.', FOUNDER_SIGNATURE]);
        expect(signed).toBe(true);
        expect(blocks).toEqual([{ kind: 'paragraph', text: 'Hello.' }]);
    });

    it('leaves prices and ordinary sentences as paragraphs', () => {
        const { blocks, signed } = layoutBlocks(['It costs £3.99 a month. 2 people already use it.']);
        expect(signed).toBe(false);
        expect(blocks).toEqual([{ kind: 'paragraph', text: 'It costs £3.99 a month. 2 people already use it.' }]);
    });
});

describe('renderEmailHtml', () => {
    it('draws the sign-off after the button, not as a paragraph', () => {
        const html = render(['Hello.', FOUNDER_SIGNATURE]);
        expect(html).not.toContain(`>${FOUNDER_SIGNATURE}<`);
        expect(html.indexOf('Muhammad Usman')).toBeGreaterThan(html.indexOf('Open Stash'));
    });

    it('omits the sign-off when the copy has none', () => {
        expect(render(['Hello.'])).not.toContain('Muhammad Usman');
    });

    it('escapes every caller-supplied string', () => {
        const html = renderEmailHtml({
            heading: 'Tom & <b>Jerry</b>',
            paragraphs: ['<script>x</script>', '1. <i>Tip</i>. Body & more.'],
            cta: 'Go "now"',
            ctaUrl: 'https://stashai.co.uk/?a=1&b=2',
            unsubscribeUrl: UNSUB,
        });
        expect(html).not.toMatch(/<script>|<b>|<i>/);
        expect(html).toContain('Tom &amp; &lt;b&gt;Jerry&lt;/b&gt;');
        expect(html).toContain('Go &quot;now&quot;');
        expect(html).toContain('href="https://stashai.co.uk/?a=1&amp;b=2"');
    });

    it('marketing mail carries an escaped unsubscribe link', () => {
        const html = render(['Hello.']);
        expect(html).toContain('href="https://x.supabase.co/functions/v1/lifecycle-unsubscribe?u=abc&amp;sig=def"');
        expect(html).toContain('>Unsubscribe</a>');
    });

    it('transactional mail says why it was sent and has no unsubscribe link', () => {
        const html = render(['Hello.'], null);
        expect(html).toContain('This is an account notification about your Stash AI account.');
        expect(html).not.toContain('Unsubscribe');
    });

    it('uses the first paragraph as the inbox preview', () => {
        const html = render(['1. A tip. Body.', 'Hi Sam, your week at a glance.']);
        expect(html).toMatch(/<div style="display:none[^>]*>Hi Sam, your week at a glance\./);
    });

    // Gmail's dark mode recolours text but not background images, so a
    // background image can end up under dark text. See the header comment.
    it('never paints a background image', () => {
        expect(render(['1. A. B.', 'Hello.', FOUNDER_SIGNATURE])).not.toMatch(/background-image|url\(/);
    });
});

describe('callers', () => {
    it('adhoc-email signs with the shared signature, so it renders as the sign-off', () => {
        const src = readFileSync(join(__dirname, '../supabase/functions/adhoc-email/index.ts'), 'utf8');
        expect(src).toContain('const SIGNATURE = FOUNDER_SIGNATURE;');
    });
});
