import { EMAIL_TEMPLATES, renderTemplate, type EmailTemplateKey } from '../supabase/functions/_shared/emailTemplates';

const ALL_KEYS: EmailTemplateKey[] = [
    'welcome', 'password_changed', 'pro_thanks',
    'subscription_cancelled', 'account_deleted', 'promo_ending',
];

describe('EMAIL_TEMPLATES', () => {
    it('defines every template the plan requires', () => {
        expect(Object.keys(EMAIL_TEMPLATES).sort()).toEqual([...ALL_KEYS].sort());
    });

    it('marks service mail transactional and promotional mail marketing', () => {
        expect(EMAIL_TEMPLATES.password_changed.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.account_deleted.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.pro_thanks.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.subscription_cancelled.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.welcome.class).toBe('marketing');
        expect(EMAIL_TEMPLATES.promo_ending.class).toBe('marketing');
    });

    it('renders a greeting that works without a name', () => {
        const r = renderTemplate('welcome', { name: null });
        expect(r.paragraphs[0]).toContain('Hi there');
        expect(r.paragraphs.join(' ')).not.toContain('null');
        expect(r.paragraphs.join(' ')).not.toContain('undefined');
    });

    it('uses the name when one exists', () => {
        expect(renderTemplate('welcome', { name: 'Alex' }).paragraphs[0]).toContain('Hi Alex');
    });

    it('gives every template a non-empty subject, heading and CTA', () => {
        for (const key of ALL_KEYS) {
            const r = renderTemplate(key, { name: null });
            expect(r.subject.length).toBeGreaterThan(0);
            expect(r.heading.length).toBeGreaterThan(0);
            expect(r.cta.length).toBeGreaterThan(0);
            expect(r.paragraphs.length).toBeGreaterThan(0);
        }
    });

    it('tells cancelled subscribers their access continues to the period end', () => {
        const r = renderTemplate('subscription_cancelled', { name: null, accessEndsOn: '1 September 2026' });
        expect(r.paragraphs.join(' ')).toContain('1 September 2026');
    });
});
