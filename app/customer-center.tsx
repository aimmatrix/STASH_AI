import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Alert, InteractionManager } from 'react-native';
import { Text } from '../components/Text';
import RevenueCatUI, { type CustomerCenterManagementOptionEvent } from 'react-native-purchases-ui';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useProStatus } from '../context/ProStatusContext';
import { ExitSurveyModal, type ExitSurveyResult } from '../components/ExitSurveyModal';
import { TRIAL_CANCEL_REASONS } from '../lib/exitSurveyReasons';
import { recordExitSurvey } from '../lib/exitSurvey';
import { Analytics } from '../lib/analytics';

// Subscription management screen. Two entry intents (via the `intent` param):
//
//   (default)       → open RevenueCat's Customer Center directly (manage / update
//                     payment / restore / cancel). NO survey — opening or managing
//                     a subscription should never be interrupted by a survey.
//   ?intent=cancel  → the user EXPLICITLY chose to cancel, so we ask the optional
//                     "why are you cancelling?" survey FIRST (before handing off to
//                     Apple's cancel confirmation), then open the Customer Center.
//
// iOS does not let an app intercept Apple's native cancel confirmation, so the
// survey is bound to the explicit cancel intent. As a bonus, the RevenueCat
// callbacks below also capture a cancel that happens INSIDE the Customer Center
// (e.g. RevenueCat's dashboard-configured cancellation feedback survey).
export default function CustomerCenterScreen() {
  const router = useRouter();
  const { viewerIsPro } = useProStatus();
  const { intent } = useLocalSearchParams<{ intent?: string }>();
  const isCancelIntent = intent === 'cancel';
  const [surveyVisible, setSurveyVisible] = useState(isCancelIntent);
  // Guard so the native Customer Center is presented at most once per visit.
  const presentedRef = useRef(false);

  const presentCenter = useCallback(async () => {
    if (presentedRef.current) return;
    presentedRef.current = true;
    try {
      await RevenueCatUI.presentCustomerCenter({
        callbacks: {
          // If a RevenueCat dashboard cancellation/feedback survey is shown when
          // the user taps cancel inside the Customer Center, capture its result.
          onFeedbackSurveyCompleted: ({ feedbackSurveyOptionId }) => {
            void recordExitSurvey({
              kind: 'trial_cancel',
              reasonId: feedbackSurveyOptionId || null,
              wasPro: viewerIsPro,
            });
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
      Alert.alert('Error', e?.message ?? 'Could not open subscription management.');
    } finally {
      router.back();
    }
  }, [router, viewerIsPro]);

  // Manage intent: open the Customer Center immediately (no survey).
  useEffect(() => {
    if (!isCancelIntent) {
      InteractionManager.runAfterInteractions(() => {
        void presentCenter();
      });
    }
  }, [isCancelIntent, presentCenter]);

  // Cancel intent: the survey's primary action proceeds to the Customer Center.
  const handleProceed = useCallback(
    (result: ExitSurveyResult) => {
      setSurveyVisible(false);
      Analytics.subscriptionCancelIntent({ source: 'in_app' });
      void recordExitSurvey({
        kind: 'trial_cancel',
        reasonId: result.reasonId,
        detail: result.detail,
        wasPro: viewerIsPro,
      });
      // Defer until the RN modal has dismissed so we don't present a native VC
      // while one is animating away.
      InteractionManager.runAfterInteractions(() => {
        void presentCenter();
      });
    },
    [presentCenter, viewerIsPro],
  );

  const handleDismiss = useCallback(() => {
    setSurveyVisible(false);
    router.back();
  }, [router]);

  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        {isCancelIntent
          ? 'Cancel your Stash Pro subscription'
          : 'Opening subscription settings…'}
      </Text>
      {isCancelIntent ? (
        <ExitSurveyModal
          visible={surveyVisible}
          title="Cancel Stash Pro"
          subtitle="Before you cancel — what's the main reason? This is optional and helps us improve."
          reasons={TRIAL_CANCEL_REASONS}
          primaryLabel="Continue to cancel"
          dismissLabel="Keep my Pro"
          onSubmit={handleProceed}
          onDismiss={handleDismiss}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827' },
  text: { color: '#6B7280', fontSize: 14 },
});
