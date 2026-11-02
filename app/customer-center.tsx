import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Alert, InteractionManager, Linking, Platform } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import RevenueCatUI, { type CustomerCenterManagementOptionEvent } from 'react-native-purchases-ui';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useProStatus } from '../context/ProStatusContext';
import {
  ExitSurveyModal,
  type ExitSurveyResult,
  type ExitSurveySaveAction,
} from '../components/ExitSurveyModal';
import { TRIAL_CANCEL_REASONS } from '../lib/exitSurveyReasons';
import { recordExitSurvey } from '../lib/exitSurvey';
import {
  resolveCancelSaveStep,
  SAVE_ACTION_SUPPORT,
  type SaveStepSpec,
} from '../lib/retentionOffers';
import { isRetentionOfferAvailable, requestRetentionExtension } from '../lib/retentionGrant';
import { Analytics } from '../lib/analytics';
import { emitRestoreStarted } from '../lib/purchaseFunnel';
import { ensureStashProSync, getSubscriptionStatus, restorePurchases } from '../lib/subscription';
import { translateUiString } from '../lib/i18n/translationStore';
import { LEGAL_URLS } from '../constants/Legal';

// Subscription management screen. Two entry intents (via the `intent` param):
//
//   (default)       → open RevenueCat's Customer Center directly (manage / update
//                     payment / restore / cancel). NO survey — opening or managing
//                     a subscription should never be interrupted by a survey.
//   ?intent=cancel  → the user EXPLICITLY chose to cancel, so we ask the optional
//                     "why are you cancelling?" survey FIRST, then (if the reason
//                     maps to one — lib/retentionOffers.ts) show ONE save card
//                     naming the fix / offering the one-time free extension,
//                     then hand off to Apple's cancel confirmation.
//
// LIFETIME (2026-09-07): the one-time purchase has no subscription behind it —
// no renewal, no billing date, nothing to manage or cancel. Both intents above
// are therefore short-circuited for a lifetime entitlement: no Customer Center,
// no cancel survey, no retention save card (offering someone 30 free days on a
// plan that never ends is nonsense). They get a plain statement of what they own
// plus Restore purchases, the only action that is still meaningful.
//
// iOS does not let an app intercept Apple's native cancel confirmation, so the
// survey is bound to the explicit cancel intent. As a bonus, the RevenueCat
// callbacks below also capture a cancel that happens INSIDE the Customer Center
// (e.g. RevenueCat's dashboard-configured cancellation feedback survey).
export default function CustomerCenterScreen() {
  const router = useRouter();
  const { viewerIsPro, refreshProStatus } = useProStatus();
  const { intent } = useLocalSearchParams<{ intent?: string }>();
  const isCancelIntent = intent === 'cancel';
  // null until the entitlement read lands. Nothing on this screen may act
  // before it does: presenting the Customer Center to a lifetime owner is the
  // exact bug this gate exists to prevent.
  const [lifetime, setLifetime] = useState<boolean | null>(null);
  const [surveyVisible, setSurveyVisible] = useState(false);
  const [restoring, setRestoring] = useState(false);
  // Guard so the native Customer Center is presented at most once per visit.
  const presentedRef = useRef(false);
  // One survey record per visit. Both the in-app reason step AND RevenueCat's
  // own onFeedbackSurveyCompleted can fire for a single cancellation — without
  // this guard one cancel emits two subscription_cancelled_survey events,
  // which poisons the save-rate funnel's denominator.
  const surveyRecordedRef = useRef(false);
  // One retention_save_shown per visit (the funnel denominator).
  const saveShownRef = useRef(false);
  // Whether the server would honour the free extension. Unknown counts as no:
  // the save card then names only the fix, never an offer we would refuse.
  const offerAvailableRef = useRef(false);
  useEffect(() => {
    if (!isCancelIntent) return;
    let alive = true;
    void isRetentionOfferAvailable().then((available) => { if (alive) offerAvailableRef.current = available; });
    return () => { alive = false; };
  }, [isCancelIntent]);

  // Which shape of Pro is this? Everything else on the screen waits on it.
  useEffect(() => {
    let alive = true;
    void getSubscriptionStatus()
      .then((status) => { if (alive) setLifetime(!!status.lifetime); })
      // A failed read must not strand the screen: fall back to the
      // subscription flow, which is what every existing user gets today.
      .catch(() => { if (alive) setLifetime(false); });
    return () => { alive = false; };
  }, []);

  // The survey only opens once we know this is a real subscription.
  useEffect(() => {
    if (lifetime !== false) return;
    if (isCancelIntent) setSurveyVisible(true);
  }, [lifetime, isCancelIntent]);

  // The user explicitly chose to cancel — count the intent once, on entry,
  // not per button tap. (The Customer Center's own cancel option keeps its
  // separate source:'customer_center' event for the other entry path.) A
  // lifetime owner never reaches a cancel flow, so never counts as intent.
  useEffect(() => {
    if (lifetime !== false) return;
    if (isCancelIntent) Analytics.subscriptionCancelIntent({ source: 'in_app' });
  }, [lifetime, isCancelIntent]);

  const recordSurveyOnce = useCallback(
    (result: { reasonId: string | null; detail?: string }) => {
      if (surveyRecordedRef.current) return;
      surveyRecordedRef.current = true;
      void recordExitSurvey({
        kind: 'trial_cancel',
        reasonId: result.reasonId,
        detail: result.detail,
        wasPro: viewerIsPro,
      });
    },
    [viewerIsPro],
  );

  const presentCenter = useCallback(async () => {
    if (presentedRef.current) return;
    presentedRef.current = true;
    try {
      await RevenueCatUI.presentCustomerCenter({
        callbacks: {
          // If a RevenueCat dashboard cancellation/feedback survey is shown when
          // the user taps cancel inside the Customer Center, capture its result
          // (unless this visit already recorded the in-app survey).
          onFeedbackSurveyCompleted: ({ feedbackSurveyOptionId }) => {
            recordSurveyOnce({ reasonId: feedbackSurveyOptionId || null });
          },
          // Fires when the user picks a management option inside the center.
          onManagementOptionSelected: (event: CustomerCenterManagementOptionEvent) => {
            if (event.option === 'cancel') {
              Analytics.subscriptionCancelIntent({ source: 'customer_center' });
            }
          },
        },
      });
    } catch (e: any) {
      Alert.alert(translateUiString('Error'), e?.message ?? translateUiString('Could not open subscription management.'));
    } finally {
      router.back();
    }
  }, [router, recordSurveyOnce]);

  // Manage intent: open the Customer Center immediately (no survey).
  useEffect(() => {
    if (lifetime !== false) return;
    if (!isCancelIntent) {
      InteractionManager.runAfterInteractions(() => {
        void presentCenter();
      });
    }
  }, [lifetime, isCancelIntent, presentCenter]);

  // Cancel intent: after the survey (and any save step), proceed to the
  // Customer Center. The survey itself is recorded in onReasonSubmitted, so by
  // the time we get here there is nothing left to capture.
  //
  // iOS: presenting the Customer Center's native VC while the RN Modal's VC is
  // still animating away makes UIKit refuse the present ("already presenting
  // RCTFabricModalHostViewController" — seen live on the sim; interactions can
  // settle BEFORE the dismissal finishes, so runAfterInteractions is not
  // enough). Present from the Modal's onDismiss instead, which fires only when
  // the dismissal has completed. Android has no Modal onDismiss, so it keeps
  // the runAfterInteractions path.
  const pendingPresentRef = useRef(false);
  const handleProceed = useCallback(() => {
    pendingPresentRef.current = true;
    setSurveyVisible(false);
    if (Platform.OS !== 'ios') {
      InteractionManager.runAfterInteractions(() => {
        pendingPresentRef.current = false;
        void presentCenter();
      });
    }
  }, [presentCenter]);

  const handleSurveyNativeDismissed = useCallback(() => {
    if (!pendingPresentRef.current) return;
    pendingPresentRef.current = false;
    void presentCenter();
  }, [presentCenter]);

  const handleDismiss = useCallback(() => {
    setSurveyVisible(false);
    router.back();
  }, [router]);

  // Resolve the save card and count its render exactly once per visit.
  const resolveSaveStep = useCallback((result: ExitSurveyResult): SaveStepSpec | null => {
    const spec = resolveCancelSaveStep(result, { offerAvailable: offerAvailableRef.current });
    if (spec && !saveShownRef.current) {
      saveShownRef.current = true;
      Analytics.retentionSaveShown({
        flow: 'cancel',
        reason: result.reasonId ?? 'skipped',
        card_id: spec.id,
        has_fix: !!spec.fix,
        has_offer: !!spec.offer,
      });
    }
    return spec;
  }, []);

  const handleSaveAction = useCallback(
    (action: ExitSurveySaveAction, spec: SaveStepSpec, result: ExitSurveyResult) => {
      const reason = result.reasonId ?? 'skipped';
      Analytics.retentionSaveAction({ flow: 'cancel', reason, card_id: spec.id, action });

      if (action === 'fix_tapped' && spec.fix) {
        const route = spec.fix.route;
        setSurveyVisible(false);
        // Defer until the RN modal has dismissed (same reason as presentCenter:
        // navigating while a modal animates away gets swallowed on iOS).
        InteractionManager.runAfterInteractions(() => {
          if (route === SAVE_ACTION_SUPPORT) {
            void Linking.openURL(LEGAL_URLS.support).catch(() => {});
            router.back();
          } else {
            // Leave this screen entirely, landing on the fix — a back gesture
            // should not return the user to the cancellation flow.
            router.replace(route as never);
          }
        });
        return;
      }

      if (action === 'offer_accepted' && spec.offer) {
        setSurveyVisible(false);
        void (async () => {
          const grant = await requestRetentionExtension(reason);
          Analytics.retentionGrantResult({
            flow: 'cancel',
            reason,
            status: grant.status,
            days: spec.offer?.days ?? 0,
          });
          if (grant.status === 'granted') {
            void refreshProStatus?.();
            Alert.alert(
              translateUiString('You are all set'),
              translateUiString('Pro stays unlocked for the next 30 days, free. Nothing else changes.'),
            );
          } else if (grant.status === 'already_covered' || grant.status === 'already_granted') {
            Alert.alert(
              translateUiString('Pro is already active'),
              translateUiString('Your Pro access already runs past this offer, so there is nothing to add.'),
            );
          } else {
            Alert.alert(
              translateUiString('Something went wrong'),
              translateUiString('We could not apply the extension. Please try again, or email support.'),
            );
          }
          router.back();
        })();
        return;
      }
      // 'proceeded' → the modal calls onSubmit (handleProceed) itself.
      // 'dismissed' → the modal calls onDismiss (handleDismiss) itself.
    },
    [refreshProStatus, router],
  );

  const handleRestore = useCallback(async () => {
    setRestoring(true);
    // Reported once per tap: a throw AFTER the restore answered (the Pro sync)
    // must not add an 'error' on top of its real result.
    let reported = false;
    emitRestoreStarted('customer_center');
    try {
      const { success, isPro } = await restorePurchases();
      reported = true;
      try {
        Analytics.purchasesRestored({
          surface: 'customer_center',
          result: !success ? 'error' : isPro ? 'restored' : 'nothing_to_restore',
        });
      } catch { /* best-effort */ }
      if (isPro) {
        await ensureStashProSync();
        refreshProStatus?.();
        Alert.alert(
          translateUiString('Restored'),
          translateUiString('Stash Pro is active on this device.'),
        );
      } else {
        Alert.alert(
          translateUiString('No purchase found'),
          translateUiString('We could not find a Stash Pro purchase on this Apple ID.'),
        );
      }
    } catch (e: any) {
      if (!reported) {
        try {
          Analytics.purchasesRestored({ surface: 'customer_center', result: 'error' });
        } catch { /* best-effort */ }
      }
      Alert.alert(translateUiString('Error'), e?.message ?? translateUiString('Something went wrong'));
    } finally {
      setRestoring(false);
    }
  }, [refreshProStatus]);

  if (lifetime === true) {
    return (
      <View style={styles.container}>
        <View style={styles.lifetimeCard}>
          <Text style={styles.lifetimeTitle}>{translateUiString('Stash Pro — Lifetime')}</Text>
          <Text style={styles.lifetimeBody}>{translateUiString('Yours for good. Nothing renews.')}</Text>
        </View>
        <Pressable
          onPress={handleRestore}
          disabled={restoring}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={translateUiString('Restore purchases')}
          accessibilityState={{ disabled: restoring, busy: restoring }}
        >
          <Text style={styles.actionText}>{translateUiString('Restore purchases')}</Text>
        </Pressable>
        <Pressable
          onPress={() => router.back()}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={translateUiString('Close')}
        >
          <Text style={styles.closeText}>{translateUiString('Close')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        {isCancelIntent
          ? 'Cancel your Stash Pro subscription'
          : 'Opening subscription settings…'}
      </Text>
      {isCancelIntent && lifetime === false ? (
        <ExitSurveyModal
          visible={surveyVisible}
          title="Cancel Stash Pro"
          subtitle="Before you cancel — what's the main reason? This is optional and helps us improve."
          reasons={TRIAL_CANCEL_REASONS}
          primaryLabel="Continue to cancel"
          dismissLabel="Keep my Pro"
          onReasonSubmitted={recordSurveyOnce}
          resolveSaveStep={resolveSaveStep}
          onSaveAction={handleSaveAction}
          onSubmit={handleProceed}
          onDismiss={handleDismiss}
          onNativeDismissed={handleSurveyNativeDismissed}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827', paddingHorizontal: 24 },
  text: { color: '#6B7280', fontSize: 14 },
  lifetimeCard: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
    backgroundColor: 'rgba(16,185,129,0.08)',
    borderRadius: 18,
    paddingVertical: 22,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  lifetimeTitle: { color: '#F9FAFB', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  lifetimeBody: { color: '#9CA3AF', fontSize: 14, textAlign: 'center' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  actionText: { color: '#10B981', fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
  closeText: { color: '#9CA3AF', fontSize: 14 },
});
