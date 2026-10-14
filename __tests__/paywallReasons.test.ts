import {
    GENERIC_PAYWALL_BENEFITS,
    PAYWALL_REASON_SOURCES,
    REASON_TRIGGERS,
    getPaywallReason,
} from '../lib/paywallReasons';

const GENERIC_TRIGGERS = [
    'upgrade', 'pro_badge', 'promo_expiry', 'promo_offer_unavailable', 'compare', 'profile_plan',
    'referral', 'unspecified', 'dashboard_widget', 'pro_gate', 'onboarding_offer', 'something_new', '',
];

describe('getPaywallReason', () => {
    it.each(REASON_TRIGGERS.map(t => [t]))('%s has its own sentence and at most 3 benefits', trigger => {
        const r = getPaywallReason(trigger, { limits: { pots: 3, goals: 3 }, scan: { remaining: 0, cap: 1 } });
        expect(r.headline).toEqual(expect.any(String));
        expect(r.benefits.length).toBeGreaterThan(0);
        expect(r.benefits.length).toBeLessThanOrEqual(3);
        for (const b of r.benefits) expect(b.length).toBeLessThanOrEqual(75);
    });

    it.each(GENERIC_TRIGGERS.map(t => [t]))('generic trigger "%s" keeps the heading and gets the generic list', trigger => {
        const r = getPaywallReason(trigger);
        expect(r.headline).toBeNull();
        expect(r.benefits).toEqual([...GENERIC_PAYWALL_BENEFITS]);
        expect(r.benefits).toHaveLength(3);
    });

    it('does not mistake object prototype keys for triggers', () => {
        expect(getPaywallReason('constructor').headline).toBeNull();
        expect(getPaywallReason('__proto__').headline).toBeNull();
    });

    it('maps every Atlas gate and shares copy where the meaning is shared', () => {
        expect(getPaywallReason('atlas_limit').headline).toBe("You've used today's free chats with Atlas.");
        expect(getPaywallReason('atlasUnlimited')).toEqual(getPaywallReason('atlas_limit'));
        expect(getPaywallReason('value_moment').headline).toBe('Keep chatting with Atlas, your AI money coach.');
        expect(getPaywallReason('solon_call')).toEqual(getPaywallReason('solonCall'));
    });

    describe('scanReceipts follows the live allowance', () => {
        const head = (scan: { remaining: number | null; cap: number | null } | null | undefined) =>
            getPaywallReason('scanReceipts', { scan });
        it('never says used while scans remain', () => {
            expect(head({ remaining: 2, cap: 3 }).headline).toBe("Scan your bank app's payments with Pro.");
            expect(head({ remaining: 1, cap: 1 }).headline).toBe("Scan your bank app's payments with Pro.");
        });
        it('cap 1 and cap 3 read the cap, with no baked-in number', () => {
            const one = head({ remaining: 0, cap: 1 });
            expect(one.headline).toBe("You've used your free scan.");
            const three = head({ remaining: 0, cap: 3 });
            expect(three.headline).toBe("You've used your {count} free scans.");
            expect(three.count).toBe(3);
            expect(head({ remaining: 0, cap: 5 }).count).toBe(5);
        });
        it('none left with an unknown total is the plain used sentence', () => {
            expect(head({ remaining: 0, cap: null }).headline).toBe("You've used your free scans.");
        });
        it('an unknown allowance or no free scans never claims they were used', () => {
            for (const s of [null, undefined, { remaining: null, cap: null }, { remaining: null, cap: 3 }, { remaining: 0, cap: 0 }]) {
                expect(head(s).headline).toBe("Scan your bank app's payments with Pro.");
            }
        });
        it('no scan copy contains a literal 3', () => {
            for (const s of [{ remaining: 2, cap: 3 }, { remaining: 0, cap: 3 }, { remaining: 0, cap: 1 }, null]) {
                const r = head(s);
                expect([r.headline, ...r.benefits].join(' ')).not.toMatch(/\b3\b/);
            }
        });
    });

    it('limit gates read the free limits, and degrade without a number', () => {
        const pots = getPaywallReason('pot_limit', { limits: { pots: 3 } });
        expect(pots.headline).toBe('Free accounts can have up to {count} pots.');
        expect(pots.count).toBe(3);
        const goals = getPaywallReason('goal_limit', { limits: { goals: 4 } });
        expect(goals.count).toBe(4);
        expect(goals.benefits).toContain("Goals you've reached don't count");
        const none = getPaywallReason('pot_limit');
        expect(none.headline).toBe("You've reached the free limit for pots.");
        expect(none.count).toBeUndefined();
    });

    it('simulator is named only at the simulator gate', () => {
        const all = (t: string) => getPaywallReason(t).benefits.concat(getPaywallReason(t).headline ?? []).join(' ');
        expect(all('simulator')).toMatch(/simulator|forecast/i);
        expect(GENERIC_PAYWALL_BENEFITS.join(' ')).not.toMatch(/simulator/i);
    });

    it('no copy uses "control" or promises automatic bank monitoring or "unlimited"', () => {
        for (const s of PAYWALL_REASON_SOURCES) {
            expect(s).not.toMatch(/\bcontrol/i);
            expect(s).not.toMatch(/unlimited/i);
            expect(s).not.toMatch(/monitor(s|ing)? your bank|automatically (track|monitor)/i);
        }
    });
});
