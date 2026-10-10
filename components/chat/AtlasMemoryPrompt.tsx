/**
 * components/chat/AtlasMemoryPrompt.tsx
 *
 * The one-time "Want Atlas to remember?" popup, shown on the Atlas chat to
 * someone who has not yet chosen whether Atlas may remember things. One
 * sentence on what memory is, one on where to review it, one green button.
 * "Not now" is a quiet link, and it is final: the same dismissed-offer flag the
 * in-chat card uses, so nobody is asked twice.
 *
 * Presentational only (like ScanGiftPopup): hooks/useAtlasMemoryPrompt owns
 * when it appears and what the buttons do. Rendered through ScreenOverlay,
 * never a native Modal, because it is auto-presented: see components/ScreenOverlay.tsx.
 *
 * The backdrop is deliberately inert. "Not now" is permanent, so a stray tap
 * outside the card must not decide it, and neither does Android Back or
 * VoiceOver escape: those only close it (`onClose`) and write nothing.
 *
 * The card scrolls. At large Dynamic Type or in a long translation on a small
 * phone it can be taller than the screen, and a blocking overlay whose buttons
 * are off-screen would trap the user (iOS has no Back).
 */

import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Brain } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from '../ScreenOverlay';
import { Text } from '../Text';
import { C, RADIUS } from './chatTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { MemoryPromptStatus } from '../../hooks/useAtlasMemoryPrompt';

interface Props {
    visible: boolean;
    status: MemoryPromptStatus;
    /** "Turn on memory". */
    onTurnOn: () => void;
    /** "Not now": the explicit, permanent answer. */
    onNotNow: () => void;
    /** Android Back or VoiceOver escape: close, record nothing. */
    onClose: () => void;
}

/** Centres the card, and scrolls when it is taller than the screen. Must render inside the ScreenOverlay. */
function PromptScroll({ children }: { children: ReactNode }) {
    const insets = useScreenOverlaySafeInsets();
    return (
        <ScrollView
            style={styles.scroll}
            // flexGrow, never flex: 1, on a ScrollView content container (it kills scrolling).
            contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
            bounces={false}
            showsVerticalScrollIndicator={false}
            testID="atlas-memory-prompt-scroll"
        >
            {children}
        </ScrollView>
    );
}

export function AtlasMemoryPrompt({ visible, status, onTurnOn, onNotNow, onClose }: Props) {
    const working = status === 'working';
    return (
        // In-tree overlay, not a native Modal: see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay
            visible={visible}
            animationType="fade"
            onRequestClose={onClose}
            accessibilityLabel={translateUiString('Want Atlas to remember?')}
            testID="atlas-memory-prompt"
        >
            <View style={styles.backdrop} />
            <PromptScroll>
                <View style={styles.card}>
                    <View style={styles.badge} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                        <Brain size={28} color={C.mint} strokeWidth={2} />
                    </View>
                    <Text style={styles.title} accessibilityRole="header">Want Atlas to remember?</Text>
                    <Text style={styles.body}>Atlas automatically keeps useful things you tell it: plans you're considering, bills coming up, and preferences or habits you mention. You never have to repeat yourself.</Text>
                    {/* The path joins on non-breaking spaces (U+00A0), in every translation too, so it wraps as one unit, never "Profile →" / "Atlas memory". Keep them. */}
                    <Text style={styles.footnote}>You can see and delete everything in Profile → Atlas memory.</Text>
                    {status === 'failed' ? (
                        <Text style={styles.errorText} accessibilityLiveRegion="polite">{translateUiString("Couldn't turn on memory. Try again.")}</Text>
                    ) : null}
                    <Pressable
                        ph-label="atlas-memory-prompt.turn-on"
                        style={[styles.primary, working && styles.primaryBusy]}
                        onPress={onTurnOn}
                        disabled={working}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Turn on memory')}
                        accessibilityState={{ busy: working, disabled: working }}
                        testID="atlas-memory-prompt-turn-on"
                    >
                        {working
                            ? <ActivityIndicator size="small" color="#0B1220" />
                            : <Text style={styles.primaryText}>Turn on memory</Text>}
                    </Pressable>
                    {/* Hidden, not removed, while working: the card keeps its height instead of jumping. */}
                    <Pressable
                        ph-label="atlas-memory-prompt.not-now"
                        style={[styles.link, working && styles.linkHidden]}
                        onPress={onNotNow}
                        disabled={working}
                        accessibilityElementsHidden={working}
                        importantForAccessibility={working ? 'no-hide-descendants' : 'auto'}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Not now')}
                        accessibilityState={{ disabled: working }}
                        testID="atlas-memory-prompt-not-now"
                    >
                        <Text style={styles.linkText}>Not now</Text>
                    </Pressable>
                </View>
            </PromptScroll>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.72)',
    },
    scroll: { flex: 1 },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    card: {
        width: '100%',
        maxWidth: 360,
        backgroundColor: C.surface1,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: C.hairline,
        paddingTop: 28,
        paddingHorizontal: 24,
        paddingBottom: 12,
        alignItems: 'center',
    },
    badge: {
        width: 64,
        height: 64,
        borderRadius: 20,
        backgroundColor: 'rgba(78,222,163,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    title: {
        color: C.onSurface,
        fontSize: 22,
        lineHeight: 28,
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: 10,
    },
    body: {
        color: C.onSurface,
        fontSize: 15,
        lineHeight: 22,
        textAlign: 'center',
        marginBottom: 10,
    },
    footnote: {
        color: C.muted,
        fontSize: 13,
        lineHeight: 19,
        textAlign: 'center',
        marginBottom: 20,
    },
    errorText: {
        color: C.danger,
        fontSize: 13,
        textAlign: 'center',
        marginBottom: 10,
    },
    // minHeight + padding, not a fixed height: a long translation grows the button.
    primary: {
        alignSelf: 'stretch',
        minHeight: 52,
        borderRadius: RADIUS.pill,
        backgroundColor: C.mint,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
    },
    primaryBusy: { opacity: 0.7 },
    primaryText: { color: '#0B1220', fontSize: 16, fontWeight: '700', textAlign: 'center' },
    link: {
        alignSelf: 'stretch',
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    linkHidden: { opacity: 0 },
    linkText: { color: C.muted, fontSize: 15, fontWeight: '600' },
});
