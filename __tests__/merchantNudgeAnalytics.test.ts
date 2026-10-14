/**
 * __tests__/merchantNudgeAnalytics.test.ts
 *
 * Smart Swap taps carry the stable Atlas intent id (insight.merchant_nudge), so
 * the click can be joined to the Atlas question it opens without reading text.
 */
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));

import { Analytics } from '../lib/analytics';
import { CHANGELOG } from '../lib/analyticsCatalogue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { MERCHANT_NUDGE_INTENT_ID } from '../lib/insightActions';

const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };

beforeEach(() => {
    posthog.capture.mockReset();
    resetPolicyViolations();
});

it('sends the stable intent id with the Smart Swap click, unchanged by the sanitiser', () => {
    Analytics.merchantNudgeClicked({ category: 'Groceries', intent_id: MERCHANT_NUDGE_INTENT_ID });
    const [event, props] = posthog.capture.mock.calls[0] as [string, Record<string, unknown>];
    expect(event).toBe('merchant_nudge_clicked');
    expect(props).toMatchObject({ category: 'Groceries', intent_id: 'insight.merchant_nudge' });
    expect(props).not.toHaveProperty('policy_edits');
    expect(getPolicyViolations()).toEqual([]);
});

it('records the additive property in the schema changelog', () => {
    const row = CHANGELOG.find((r) => r.event === 'merchant_nudge_clicked' && r.kind === 'added_prop');
    expect(row?.added_props).toEqual(['intent_id']);
});
