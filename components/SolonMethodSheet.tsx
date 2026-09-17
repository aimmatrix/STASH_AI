// components/SolonMethodSheet.tsx
//
// "Call or text?" — shown when the user taps a Solon-flagged spending item on
// the dashboard and hasn't picked a preferred contact method yet. Two big
// choices (voice call vs Atlas text chat) plus an "Always use my choice"
// toggle that persists the answer via lib/solonContactPreference.ts so the
// sheet never shows again.
//
// Backdrop Pressable over a bottom-anchored card. Callers mount it
// conditionally so every open gets a fresh instance (the remember toggle
// resets per open by design), and Pressable comes from
// components/Pressable.tsx (iOS Fabric borders).
//
// It presents through components/ScreenOverlay, never a transparent native RN
// modal. It was converted on 2026-09-17, copying RoastHeatSheet: it opens off a
// tap on the dashboard, the screen whose freeze class ScreenOverlay.tsx was
// written for, and a transparent native modal there can be orphaned as an
// invisible window that keeps swallowing taps after its children stop painting.
// In-tree there is no native window to orphan.
//
// Deltas from the native presentation, and why:
//
//  • The dim no longer reaches the status bar or the tab bar. There is no
//    `statusBarTranslucent` equivalent, because ScreenOverlay fills the host
//    screen's CONTENT BOX and the dashboard is a tab screen with both chrome
//    edges: app/(tabs)/_layout.tsx:29-30 draws a navigator header for every tab
//    (`header: renderHeader, headerShown: true`) and :31 a tab bar. So the
//    backdrop now stops at those two edges, and — unlike the old native window
//    — it no longer blocks taps on the header icons or on the tab bar while the
//    sheet is up. Accepted: the sheet is a two-choice question the user can
//    also answer by walking away, and VoiceOver is still contained by
//    ScreenOverlay's `accessibilityViewIsModal`.
//
//  • Safe-area padding reads `useScreenOverlaySafeInsets()` from a `SheetWrap`
//    child rather than the raw window insets in the body. The tab bar has
//    already eaten the home-indicator inset, so window insets would pad the
//    card a second time; and the overlay-space hook only sees the frame from
//    INSIDE the overlay, hence the extra child rather than a call up here.
//
//    Cost of that hook: it returns the RAW window insets while the frame is
//    still unmeasured (ScreenOverlay.tsx:95), and the frame lands via an async
//    measureInWindow fired from onLayout. So the card's first frame is padded
//    with the window's bottom inset and settles down by the tab bar's share
//    (~34pt) once the measure arrives — one frame into a 180ms fade, so it
//    reads as part of the entry rather than a jump. Every ScreenOverlay sheet
//    that pads from this hook behaves this way; it is not specific to here.
//
//  • No exit animation, by ScreenOverlay's design. Nothing is actually lost:
//    the dashboard unmounts this sheet the moment its payload clears
//    (app/(tabs)/index.tsx:3867), so the old fade-out never had a chance to run
//    either. The entry fade is 180ms Easing.out(cubic) on an in-tree opacity
//    instead of the native cross-dissolve — slightly shorter, reads the same.

import { Flag, MessageCircle, Phone } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import type { SolonContactMethod } from '../lib/solonContactPreference';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';

export interface SolonMethodSheetProps {
    visible: boolean;
    /** Flagged amount, already absolute. */
    amount: number;
    /** Merchant name; falls back to category upstream, may still be ''. */
    merchant: string;
    currencySymbol: string;
    /** User picked a method. `remember` mirrors the "Always use my choice" toggle. */
    onChoose: (method: SolonContactMethod, remember: boolean) => void;
    /** Backdrop, "Not now", or hardware back. */
    onDismiss: () => void;
}

/**
 * The bottom-anchored wrap, as its own child so it can read the overlay-space
 * insets. `useScreenOverlaySafeInsets` only reports the overlay's frame from
 * INSIDE it; called up in the sheet body it silently falls back to raw window
 * insets and pads over the tab bar's share a second time.
 */
function SheetWrap({ children }: { children: React.ReactNode }): React.JSX.Element {
    const insets = useScreenOverlaySafeInsets();
    return (
        <View style={[styles.wrap, { paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
            {children}
        </View>
    );
}

/**
 * Title segments for "£X at MERCHANT", built from a translatable template so
 * word order survives translation ("{amount} at {merchant}" can reorder) while
 * the amount keeps its own mono style. Template literals never translate
 * (source-keyed tables), hence the split-on-token dance.
 */
function titleSegments(amountStr: string, merchant: string): { text: string; mono: boolean }[] {
    const tpl = translateUiString('{amount} at {merchant}');
    return tpl
        .split(/(\{amount\}|\{merchant\})/)
        .filter(Boolean)
        .map((part) =>
            part === '{amount}'
                ? { text: amountStr, mono: true }
                : { text: fillTokens(part, { '{merchant}': merchant }), mono: false },
        );
}

export function SolonMethodSheet({
    visible,
    amount,
    merchant,
    currencySymbol,
    onChoose,
    onDismiss,
}: SolonMethodSheetProps): React.JSX.Element {
    const [remember, setRemember] = useState(false);

    const amountStr = `${currencySymbol}${amount.toFixed(2)}`;
    const segments = useMemo(
        () => titleSegments(amountStr, merchant),
        [amountStr, merchant],
    );

    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onDismiss}
            animationType="fade"
            testID="solon-method-sheet"
        >
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
                testID="solon-method-backdrop"
            />

            <SheetWrap>
                <View style={styles.card}>
                    <View style={styles.grabber} />

                    <View style={styles.headerRow}>
                        <View style={styles.flagTile}>
                            <Flag size={19} color="#F59E0B" />
                        </View>
                        <View style={styles.headerText}>
                            <Text style={styles.title} numberOfLines={1}>
                                {segments.map((seg, i) => (
                                    <Text key={i} style={[styles.title, seg.mono && styles.titleAmount]}>
                                        {seg.text}
                                    </Text>
                                ))}
                            </Text>
                            <Text style={styles.subline}>Solon flagged it</Text>
                        </View>
                    </View>

                    <View style={styles.choiceRow}>
                        <Pressable
                            style={[styles.choiceBtn, styles.callBtn]}
                            onPress={() => onChoose('call', remember)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Call Solon')}
                            testID="solon-method-call"
                        >
                            <Phone size={22} color="#04140e" />
                            <Text style={styles.callText}>Call Solon</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.choiceBtn, styles.textBtn]}
                            onPress={() => onChoose('text', remember)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Text instead')}
                            testID="solon-method-text"
                        >
                            <MessageCircle size={22} color="#E5E7EB" />
                            <Text style={styles.textText}>Text instead</Text>
                        </Pressable>
                    </View>

                    <View style={styles.rememberRow}>
                        <Text style={styles.rememberLabel}>Always use my choice</Text>
                        <Switch
                            value={remember}
                            onValueChange={setRemember}
                            trackColor={{ false: '#1F2937', true: '#10B981' }}
                            thumbColor="#F9FAFB"
                            // RN Switch is a raw native prop — not the auto-
                            // translating Text — so wrap explicitly.
                            accessibilityLabel={translateUiString('Always use my choice')}
                            testID="solon-method-remember"
                        />
                    </View>

                    <Pressable
                        style={styles.dismissBtn}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Not now')}
                        testID="solon-method-dismiss"
                    >
                        <Text style={styles.dismissText}>Not now</Text>
                    </Pressable>
                </View>
            </SheetWrap>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
    },
    wrap: {
        flex: 1,
        justifyContent: 'flex-end',
        paddingHorizontal: 16,
    },
    card: {
        backgroundColor: '#101b2a',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
        paddingHorizontal: 18,
        paddingBottom: 8,
        shadowColor: '#000',
        shadowOpacity: 0.5,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 18 },
        elevation: 20,
    },
    grabber: {
        alignSelf: 'center',
        width: 38,
        height: 4,
        borderRadius: 2,
        marginTop: 10,
        marginBottom: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 18,
    },
    flagTile: {
        width: 42,
        height: 42,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(245,158,11,0.12)',
    },
    headerText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    title: {
        fontSize: 17,
        lineHeight: 22,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    titleAmount: {
        fontFamily: 'JetBrainsMono_700Bold',
    },
    subline: {
        fontSize: 13,
        lineHeight: 17,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    choiceRow: {
        flexDirection: 'row',
        gap: 10,
    },
    choiceBtn: {
        flex: 1,
        height: 88,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    callBtn: {
        backgroundColor: '#10b981',
    },
    callText: {
        color: '#04140e',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    textBtn: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    textText: {
        color: '#E5E7EB',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    rememberRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        marginTop: 6,
    },
    rememberLabel: {
        fontSize: 14,
        color: '#D1D5DB',
        fontFamily: 'Inter_600SemiBold',
    },
    dismissBtn: {
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        marginBottom: 4,
    },
    dismissText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
});
