import { readFileSync } from 'fs';
import { join } from 'path';

const source = readFileSync(
    join(__dirname, '..', 'components', 'onboarding', 'OnboardingFlow.tsx'),
    'utf8',
);
const handler = source.slice(
    source.indexOf('const handleSmartImportAnalyse = async () =>'),
    source.indexOf('// Funnel entry:', source.indexOf('const handleSmartImportAnalyse = async () =>')),
);

describe('onboarding statement allowance contract', () => {
    it('lets the server decide eligibility and identifies the call as onboarding', () => {
        expect(handler).toContain("context: 'onboarding'");
        expect(handler).not.toContain('getSubscriptionStatus');
    });

    it('opens the paywall only when the server rejects the free allowance', () => {
        expect(handler).toContain('parsedError.status === 402');
        expect(handler).toContain("parsedError.code === 'PRO_REQUIRED'");
        expect(handler).toContain('setShowPaywall(true)');
    });
});
