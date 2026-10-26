// components/onboarding/plan/screens/VNextStatementScreen.tsx
//
// vNext, between the date and the bills list — "Got a bank statement?"
// (owner, 26 Oct: an easy, optional way to fill bills from a statement).
// One filled button uploads one (the same anonymous statement scan the bills
// list's "Find bills from a statement" row runs; its review sheet is the only
// thing that adds bills). "Later" goes straight to the bills list, where the
// same row stays, so skipping here never loses the option.

import { Check, FileUp } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { AMBER_TEXT } from '../ui/Alert';
import { PlanButton } from '../ui/PlanFooter';
import { StageHeader, useFocusOnMount } from '../ui/StageHeader';
import { planStyles as p } from '../ui/planStyles';
import { useIsRtl } from '../ui/useIsRtl';
import { Lead, VFrame, vnextStyles } from './VNextScreens';

/** Short promises, each true for the pre-account scan (lib/plan/statementScan.ts). */
const POINTS = ['PDF or CSV from your banking app', 'Your first one is free', 'No bank login needed'] as const;

export interface VNextStatementProps {
    /** Opens the file picker and runs the scan; its review sheet adds the bills. */
    onUpload: () => void;
    /** Skip to the bills list. */
    onLater: () => void;
    /** Already translated: why the last upload did not add anything. */
    message?: string | null;
    onBack: () => void;
}

export function VNextStatementScreen({ onUpload, onLater, message, onBack }: VNextStatementProps) {
    const headingRef = React.useRef<React.ElementRef<typeof Text>>(null);
    useFocusOnMount(headingRef);
    const isRtl = useIsRtl();
    return (
        <VFrame
            header={<StageHeader stage="money" step={3} onBack={onBack} />}
            footer={(
                <View style={s.footer}>
                    <PlanButton title="Upload a statement" onPress={onUpload} />
                    <PlanButton title="Later, I’ll add bills myself" onPress={onLater} variant="quiet" />
                </View>
            )}
        >
            <View style={s.tile}>
                <FileUp size={30} color={accent.light} strokeWidth={1.8} />
            </View>
            <View style={p.stack10}>
                <Text ref={headingRef} accessibilityRole="header" style={vnextStyles.title} maxFontSizeMultiplier={1.8}>Got a bank statement?</Text>
                <Lead>Upload one and we’ll find your rent, bills and subscriptions. You check them before anything counts.</Lead>
            </View>
            <View style={p.stack12}>
                {POINTS.map((point) => (
                    <View key={point} style={[s.point, isRtl && s.pointRtl]}>
                        <Check size={18} color={accent.light} strokeWidth={2.6} />
                        <Text style={s.pointText} maxFontSizeMultiplier={1.6}>{point}</Text>
                    </View>
                ))}
            </View>
            {message ? (
                <Text style={s.message} translate={false} accessibilityLiveRegion="polite" testID="vnext-statement-message">{message}</Text>
            ) : null}
        </VFrame>
    );
}

const s = StyleSheet.create({
    footer: { gap: 4 },
    tile: {
        width: 64,
        height: 64,
        borderRadius: 18,
        backgroundColor: accent.wash,
        alignItems: 'center',
        justifyContent: 'center',
    },
    point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    pointRtl: { flexDirection: 'row-reverse' },
    pointText: { flex: 1, fontSize: 15, lineHeight: 22, color: textToken.secondary },
    message: { fontSize: 15, lineHeight: 22, color: AMBER_TEXT },
});
