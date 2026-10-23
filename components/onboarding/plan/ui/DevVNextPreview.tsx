// components/onboarding/plan/ui/DevVNextPreview.tsx
//
// Development builds only: the vNext states that need a signed-in account,
// drawn with synthetic fixtures so they can be inspected on a simulator
// without creating an account on the production backend (Home's first-use
// card in every mode, the scanner's first-use explanation, the reminder sheet,
// the save summary). Outside __DEV__ it renders nothing. It is a design
// harness, not the live Home: what it proves is how the pieces look, not the
// wiring (that is covered by __tests__/firstUseHome.test.tsx and friends).
// Not translated, on purpose; the components inside it are.

import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { text as textToken } from '../../../../constants/designTokens';
import { vnextOutcome } from '../../../../lib/plan/planBills';
import { addDaysIso, todayIso } from '../../../../lib/plan/planMath';
import { FirstMoneyActionCard } from '../../../plan/FirstMoneyActionCard';
import { ReminderChoiceSheet } from '../../../plan/ReminderChoiceSheet';
import { ScanAnchorCard } from '../../../scan/ScanAnchorCard';
import { Pressable } from '../../../Pressable';
import { ScreenOverlay } from '../../../ScreenOverlay';
import { Text } from '../../../Text';
import { VNextSaveSummary } from '../screens/VNextScreens';

const noop = () => undefined;

export function DevVNextPreview({ visible, onClose }: { visible: boolean; onClose: () => void }) {
    const [sameDay, setSameDay] = useState<boolean | null>(null);
    const [reminderOpen, setReminderOpen] = useState(false);
    if (!__DEV__) return null;
    const today = todayIso();
    const end = addDaysIso(today, 10);
    const fixture = (over: object) => vnextOutcome({
        balanceText: '500', currencyCode: 'GBP', endDate: end, reserveText: '100', billsAnswer: 'listed',
        bills: [{ id: 'r', kind: 'rent', name: '', amount: 200, amountBasis: 'entered', due: addDaysIso(today, 3), dueBasis: 'entered', repeat: 'once' }],
        ...over,
    }, today);
    const card = (props: Partial<React.ComponentProps<typeof FirstMoneyActionCard>>) => (
        <FirstMoneyActionCard
            mode="scan" savedNotice={false} action={null} freeScansLabel={null} reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
            onScan={noop} onManual={noop} onSeeScanAccess={noop} onSetReminder={() => setReminderOpen(true)} onReminderNotNow={noop} onOpenSettings={noop} onDismiss={noop}
            {...props}
        />
    );
    return (
        <ScreenOverlay visible={visible} onRequestClose={onClose} animationType="fade" accessibilityLabel="vNext preview">
            <View style={styles.root}>
                <View style={styles.header}>
                    <Text style={styles.title} translate={false}>vNext preview (dev, synthetic data)</Text>
                    <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close preview" testID="dev-preview-close">
                        <Text style={styles.closeText} translate={false}>Close</Text>
                    </Pressable>
                </View>
                <ScrollView contentContainerStyle={styles.body}>
                    <Text style={styles.section} translate={false}>Home · first-use card</Text>
                    {card({ savedNotice: true, freeScansLabel: '3 free scans left' })}
                    {card({ mode: 'checking' })}
                    {card({ mode: 'manual_offline' })}
                    {card({ mode: 'manual_no_scans' })}
                    {card({ mode: 'done', action: { kind: 'scan', count: 4, alreadyCounted: 3, balanceAfter: 490, at: '' } })}
                    {card({ mode: 'done', action: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: '' }, reminderAnswered: 'set', reminderTimeLabel: '20:30' })}
                    <Text style={styles.section} translate={false}>Scanner · first-use review</Text>
                    <ScanAnchorCard dayLabel="Thu 23 Oct" before={3} sameDay={2} after={1} sameDayIncluded={sameDay} onSameDay={setSameDay} />
                    <Text style={styles.section} translate={false}>Save · summary states</Text>
                    {[fixture({}), fixture({ bills: [], billsAnswer: 'later' }), fixture({ balanceText: '100', reserveText: '' }), fixture({ balanceText: '200', reserveText: '' })].map((outcome, i) => (
                        <View key={i} style={styles.summary}>
                            <VNextSaveSummary outcome={outcome} endDate={end} today={today} language="en" currencySymbol="£" />
                        </View>
                    ))}
                </ScrollView>
            </View>
            <ReminderChoiceSheet visible={reminderOpen} busy={false} onClose={() => setReminderOpen(false)} onSet={() => setReminderOpen(false)} />
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#0b1220', paddingTop: 54 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 8 },
    title: { color: textToken.primary, fontSize: 15, fontWeight: '700' },
    close: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
    closeText: { color: '#34D399', fontSize: 15, fontWeight: '600' },
    body: { paddingHorizontal: 20, paddingBottom: 60 },
    section: { color: textToken.secondary, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: 18, marginBottom: 8 },
    summary: { padding: 14, borderRadius: 14, backgroundColor: '#101b2a', marginBottom: 10 },
});

export default DevVNextPreview;
