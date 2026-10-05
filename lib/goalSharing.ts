/**
 * Turning a solo goal into a shared one.
 *
 * Lifted out of the goals list when the card lost its permanent "Make shared"
 * footer: the action now lives on the goal's own screen — where you look when
 * you want to change something about a goal — and on the save-with-friends
 * nudge. Two callers, one confirm + Pro gate + update.
 */
import { Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { supabase } from './supabase';
import { getSubscriptionStatus } from './subscription';
import { emitGoalsChanged } from './goals';
import { emitDashboardInvalidate } from './offlineEvents';

interface ConvertToSharedArgs {
    goal: { id: string; name: string };
    /** The owner. A member of someone else's goal can't convert it. */
    userId: string;
    /** Shared goals are Pro — the caller shows its own paywall. */
    onUpgradeNeeded: () => void;
    /** Fired once the goal is shared, before the caller navigates. */
    onConverted?: () => void | Promise<void>;
}

export function promptConvertToShared({ goal, userId, onUpgradeNeeded, onConverted }: ConvertToSharedArgs) {
    Alert.alert(
        'Turn this into a shared goal?',
        `"${goal.name}" will become a group goal. You'll get an invite code to share with friends or family so they can contribute too. Your current balance carries over, but the contribution history starts fresh.`,
        [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Make It Shared',
                onPress: async () => {
                    const { isPro } = await getSubscriptionStatus().catch(() => ({ isPro: false }));
                    if (!isPro) {
                        onUpgradeNeeded();
                        return;
                    }

                    const { error } = await supabase
                        .from('goals')
                        .update({ is_shared: true })
                        .eq('id', goal.id)
                        .eq('user_id', userId);

                    if (error) {
                        Alert.alert('Could not convert', error.message || 'Please try again.');
                        return;
                    }

                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    // Any goals list already mounted picks this up without
                    // waiting for its on-focus freshness window to lapse.
                    emitGoalsChanged({ goalId: goal.id, reason: 'updated' });
                    // Converting to shared moves priority to the viewer's own prefs.
                    emitDashboardInvalidate('goal-shared');
                    await onConverted?.();
                },
            },
        ]
    );
}
