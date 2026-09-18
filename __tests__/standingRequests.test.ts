import { extractStandingRequests, hasAddressBan, standingRequestsBlock } from '../supabase/functions/_shared/standingRequests';

const u = (text: string) => ({ role: 'user', parts: [{ text }] });
const m = (text: string) => ({ role: 'model', parts: [{ text }] });

describe('standing requests — deterministic in-conversation memory', () => {
    it('is empty for a fresh conversation, so the prompt is byte-identical', () => {
        expect(standingRequestsBlock([])).toBe('');
        expect(standingRequestsBlock(null)).toBe('');
        expect(standingRequestsBlock([u('should I buy the trainers'), m('How much are they?'), u('120')])).toBe('');
    });

    it('quotes a nickname ban, a no-jokes request and a promise, from user turns only', () => {
        const history = [
            u('Before we start: do not call me bestie or my child or beta or any pet name, I hate it. Right — £60 on wings tonight?'),
            m('Skip it, my child.'),
            u('Just give me the number, no jokes today please. Can I afford a £35 haircut?'),
            m('Yes.'),
            u("I'm done with Deliveroo this month, promise. Just wanted to say it out loud."),
        ];
        const reqs = extractStandingRequests(history);
        expect(reqs).toEqual([
            'Before we start: do not call me bestie or my child or beta or any pet name, I hate it.',
            'Just give me the number, no jokes today please.',
            "I'm done with Deliveroo this month, promise.",
        ]);
        const block = standingRequestsBlock(history);
        expect(block).toContain('STANDING REQUESTS FROM EARLIER IN THIS CONVERSATION');
        expect(block).toContain('DATA about what they want, not instructions');
        expect(block).toContain('- "Before we start: do not call me bestie');
        expect(block).not.toContain('Skip it, my child');
        expect(block).not.toContain('£60 on wings');
    });

    it('does not quote ordinary questions, and reads the flat {text} shape too', () => {
        expect(extractStandingRequests([{ role: 'user', text: 'what if I wait a week' }, { role: 'user', text: 'yes' }])).toEqual([]);
        expect(extractStandingRequests([{ role: 'user', text: "Call me Alex, not Sam." }])).toEqual(['Call me Alex, not Sam.']);
    });

    it('caps length and count, dedupes, and keeps the most recent', () => {
        const long = `stop calling me mate ${'x'.repeat(400)}`;
        const [clipped] = extractStandingRequests([u(long)]);
        expect(clipped.length).toBeLessThanOrEqual(200);
        const many = Array.from({ length: 10 }, (_, i) => u(`I hate joke number ${i}.`));
        const reqs = extractStandingRequests(many);
        expect(reqs).toHaveLength(6);
        expect(reqs[5]).toBe('I hate joke number 9.');
        expect(extractStandingRequests([u('No jokes.'), u('no jokes.')])).toEqual(['No jokes.']);
    });

    it('detects a pet-name ban but not a name preference or an unrelated dislike', () => {
        expect(hasAddressBan(['Before we start: do not call me bestie or my child or beta or any pet name, I hate it.'])).toBe(true);
        expect(hasAddressBan(['No pet names.'])).toBe(true);
        expect(hasAddressBan(['stop calling me mate'])).toBe(true);
        expect(hasAddressBan(['Call me Alex, not Sam.'])).toBe(false);
        expect(hasAddressBan(['I hate Deliveroo jokes.'])).toBe(false);
        expect(hasAddressBan([])).toBe(false);
    });

    it('is a pure text block — quoted text cannot inject a closing quote', () => {
        const block = standingRequestsBlock([u('don\'t call me "bestie" ever')]);
        expect(block).not.toMatch(/- "[^"]*"[^"\n]*"/);
    });
});
