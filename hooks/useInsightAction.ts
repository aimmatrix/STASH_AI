/**
 * hooks/useInsightAction.ts
 *
 * Dispatch hook: translates a resolved InsightAction into a router.push call.
 * Fires an analytics event first (best-effort, never throws).
 *
 * Added 2026-06-23 (Feature F: Aggregation-to-Action).
 *
 * Route mapping (verified via grep of existing router.push calls in app/):
 *  draft_complaint         → /complaints/new       (app/complaints/index.tsx)
 *  open_auto_save          → /auto-save            (app/(tabs)/profile.tsx)
 *  open_subscriptions      → /obligations          (NO /subscriptions route exists;
 *                                                   /obligations is the recurring-
 *                                                   payment list confirmed in
 *                                                   app/(tabs)/profile.tsx + app/_layout.tsx)
 *  open_audit_subscriptions→ /(tabs)/audit?section=subscriptions
 *  open_goals              → /goals                (app/(tabs)/index.tsx)
 *  open_spending           → /spending             (app/(tabs)/index.tsx)
 *  open_audit              → /(tabs)/audit         (app/connected-accounts.tsx)
 *  ask_atlas               → /assistant/atlas?ask= (app/(tabs)/index.tsx + onboarding.tsx)
 */

import { isFeatureAvailable } from '../lib/featureGates';
import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { Analytics } from '../lib/analytics';
import { renderInsightAskSeed, type InsightAction } from '../lib/insightActions';
import { translateUiString } from '../lib/i18n/translationStore';

export function useInsightAction(): (action: InsightAction, source?: string) => void {
  const router = useRouter();

  return useCallback(
    (action: InsightAction, source?: string) => {
      // Fire analytics first — best-effort, never crashes the app.
      try {
        const analyticsAny = Analytics as any;
        if (typeof analyticsAny.insightActionTapped === 'function') {
          analyticsAny.insightActionTapped({
            type: action.type,
            source: source ?? 'unknown',
            ...(action.intentId ? { intent_id: action.intentId } : {}),
          });
        }
      } catch {
        // swallow
      }

      switch (action.type) {
        case 'draft_complaint':
          // Off-thesis gate (lib/featureGates): never route into the placeholder.
          if (isFeatureAvailable('complaints')) router.push('/complaints/new' as any);
          break;

        case 'open_auto_save':
          router.push('/auto-save' as any);
          break;

        case 'open_subscriptions':
          // No /subscriptions route exists in this app.
          // /obligations is the verified recurring-payment list screen.
          router.push('/obligations' as any);
          break;

        case 'open_audit_subscriptions':
          router.push('/(tabs)/audit?section=subscriptions' as any);
          break;

        case 'open_goals':
          router.push('/goals' as any);
          break;

        case 'open_spending':
          router.push('/spending' as any);
          break;

        case 'open_audit':
          router.push('/(tabs)/audit' as any);
          break;

        case 'ask_atlas':
        default:
          router.push(
            `/assistant/atlas?ask=${encodeURIComponent(renderInsightAskSeed(action, translateUiString))}` as any,
          );
          break;
      }
    },
    [router],
  );
}
