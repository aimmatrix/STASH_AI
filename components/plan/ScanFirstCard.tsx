// components/plan/ScanFirstCard.tsx
//
// Home's scan-first card for an account with no spending yet (lib/scanFirstHome.ts has
// who gets it and why). One job: get the first spending in, in bulk. "Scan a bank
// screenshot" is the one filled button on Home while it shows (Home does not draw its
// floating Add expense button then); typing is the quiet "Add one manually" under it,
// which opens the same expense form. Drawn where the first-use card is drawn, directly
// under the number, so its title and button are on screen on arrival. The two never
// show together: they share the next-step slot and the first-use card ranks above.
//
// Looks like the first-use card's scan mode on purpose: same surface, same button, so
// a person who saw that card in week one meets the same thing, not a new design.
// Copy: constants/i18n/scanFirstHomeStrings.ts (Text and Pressable translate their own
// children and accessibility labels).

import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { QUIET } from '../dashboard/QuietCard';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

export interface ScanFirstCardProps {
    /** "3 free scans left", already translated: said before any screenshot is chosen. null for Pro, a pilot member or unknown. */
    freeScansLabel: string | null;
    onScan: () => void;
    onManual: () => void;
    onDismiss: () => void;
}

export function ScanFirstCard({ freeScansLabel, onScan, onManual, onDismiss }: ScanFirstCardProps) {
    return (
        <View style={styles.card} testID="scan-first-card" accessibilityLiveRegion="polite">
            <View style={styles.headerRow}>
                <Text style={styles.title} accessibilityRole="header">Add your spending in one go</Text>
                <Pressable
                    ph-label="home.scan-first.dismiss"
                    onPress={onDismiss}
                    hitSlop={8}
                    style={styles.dismiss}
                    accessibilityRole="button"
                    accessibilityLabel="Hide this card"
                    testID="scan-first-dismiss"
                >
                    <X size={18} color={QUIET.muted} />
                </Pressable>
            </View>
            <Text style={styles.detail}>Screenshot your bank app&apos;s list of payments. Stash reads them and updates what you can spend.</Text>
            <Pressable ph-label="home.scan-first.scan" onPress={onScan} style={styles.primary} accessibilityRole="button" accessibilityLabel="Scan a bank screenshot" testID="scan-first-scan">
                <Text style={styles.primaryText}>Scan a bank screenshot</Text>
            </Pressable>
            <View style={styles.footRow}>
                <Pressable ph-label="home.scan-first.manual" onPress={onManual} style={styles.quiet} accessibilityRole="button" accessibilityLabel="Add one manually" testID="scan-first-manual">
                    <Text style={styles.quietText}>Add one manually</Text>
                </Pressable>
                {freeScansLabel ? <Text style={styles.scansLeft} translate={false} testID="scan-first-scans-left">{freeScansLabel}</Text> : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { marginTop: 10, marginBottom: 12, padding: 20, borderRadius: 20, backgroundColor: QUIET.surface, gap: 8 },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    title: { flex: 1, color: QUIET.text, fontSize: 19, lineHeight: 25, fontFamily: 'Inter_700Bold' },
    dismiss: { width: 44, height: 44, marginTop: -12, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    detail: { color: QUIET.muted, fontSize: 15, lineHeight: 22, fontFamily: 'Inter_400Regular' },
    primary: {
        marginTop: 4, minHeight: 52, borderRadius: 14, backgroundColor: QUIET.accent,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18,
    },
    primaryText: { color: '#04140E', fontSize: 16, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
    quiet: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
    quietText: { color: QUIET.accentText, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_600SemiBold' },
    scansLeft: { color: QUIET.muted, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium' },
});

export default ScanFirstCard;
