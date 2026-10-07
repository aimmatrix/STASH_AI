// components/ScanGiftPopup.tsx
//
// The one-time "you've got 1 free scan" gift, shown on Home to a free account
// that still has its lifetime scan (lib/scanGiftPopup.ts decides who). One
// message, one button: "Use my free scan" opens the scanner, "Maybe later" (or
// the X, or a tap outside) closes it for good.
//
// Presentational only, like RoastMeModal: the dashboard owns the scheduling,
// the seen-key and the navigation, so the sequencing stays in one place.
// Rendered through ScreenOverlay (never a native Modal) because it is
// auto-presented — see components/ScreenOverlay.tsx.

import { Gift, ScanLine, X } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    /** "Use my free scan": the dashboard opens the scanner. */
    onUse: () => void;
    /** Backdrop, X, or "Maybe later". */
    onDismiss: () => void;
}

const GREEN = '#10B981';
const BEAM_TRAVEL = 74;

/** A receipt-shaped page with a scan beam sweeping down it. Decorative. */
function ScanArt({ visible }: { visible: boolean }) {
    const beam = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!visible) return;
        let alive = true;
        let loop: Animated.CompositeAnimation | null = null;
        // Reduced motion: park the beam mid-page instead of sweeping.
        AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
            if (!alive) return;
            if (reduce) {
                beam.setValue(0.5);
                return;
            }
            loop = Animated.loop(Animated.sequence([
                Animated.timing(beam, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
                Animated.timing(beam, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            ]));
            loop.start();
        }).catch(() => {});
        return () => {
            alive = false;
            loop?.stop();
        };
    }, [visible, beam]);

    const row = (left: number, right: number, key: string) => (
        <View key={key} style={styles.paperRow}>
            <View style={[styles.paperLine, { width: left }]} />
            <View style={[styles.paperLine, { width: right }]} />
        </View>
    );

    return (
        <View style={styles.art} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <View style={styles.glow} />
            <View style={styles.paper}>
                <View style={styles.paperTitle} />
                {row(26, 12, 'a')}
                {row(20, 12, 'b')}
                {row(28, 12, 'c')}
                <View style={styles.paperRule} />
                <View style={styles.paperRow}>
                    <View style={[styles.paperTitle, { width: 18 }]} />
                    <View style={[styles.paperTitle, { width: 16 }]} />
                </View>
                <Animated.View
                    style={[styles.beam, { transform: [{ translateY: beam.interpolate({ inputRange: [0, 1], outputRange: [0, BEAM_TRAVEL] }) }] }]}
                />
            </View>
            <View style={[styles.corner, { left: 26, top: 8, borderLeftWidth: 3, borderTopWidth: 3 }]} />
            <View style={[styles.corner, { left: 110, top: 8, borderRightWidth: 3, borderTopWidth: 3 }]} />
            <View style={[styles.corner, { left: 26, top: 102, borderLeftWidth: 3, borderBottomWidth: 3 }]} />
            <View style={[styles.corner, { left: 110, top: 102, borderRightWidth: 3, borderBottomWidth: 3 }]} />
            <View style={styles.giftBadge}>
                <Gift size={22} color="#000000" strokeWidth={2.2} />
            </View>
        </View>
    );
}

export function ScanGiftPopup({ visible, onUse, onDismiss }: Props) {
    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss}>
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Maybe later"
            />
            <View style={styles.wrap} pointerEvents="box-none">
                <View style={styles.card}>
                    <Pressable
                        style={styles.close}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                    >
                        <X size={18} color="#8A8A8A" strokeWidth={2} />
                    </Pressable>

                    <ScanArt visible={visible} />

                    <Text style={styles.eyebrow}>A gift from Stash</Text>
                    <Text style={styles.title} accessibilityRole="header">You've got 1 free scan</Text>
                    <Text style={styles.body}>Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.</Text>

                    <Pressable
                        ph-label="scan-gift.use"
                        style={styles.primaryBtn}
                        onPress={onUse}
                        accessibilityRole="button"
                        accessibilityLabel="Use my free scan"
                    >
                        <ScanLine size={20} color="#000000" strokeWidth={2.2} />
                        <Text style={styles.primaryBtnText}>Use my free scan</Text>
                    </Pressable>
                    <Pressable
                        ph-label="scan-gift.later"
                        style={styles.laterBtn}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel="Maybe later"
                    >
                        <Text style={styles.laterText}>Maybe later</Text>
                    </Pressable>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.78)',
    },
    wrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    card: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: '#0A0A0A',
        borderRadius: 28,
        borderWidth: 1,
        borderColor: '#1F1F1F',
        paddingTop: 28,
        paddingHorizontal: 24,
        paddingBottom: 20,
        alignItems: 'center',
    },
    close: {
        position: 'absolute',
        top: 10,
        end: 10,
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1,
    },
    art: {
        width: 148,
        height: 132,
        marginBottom: 20,
    },
    glow: {
        position: 'absolute',
        top: 6,
        bottom: 6,
        left: 14,
        right: 14,
        borderRadius: 30,
        backgroundColor: `${GREEN}22`,
    },
    paper: {
        position: 'absolute',
        left: 39,
        top: 8,
        width: 70,
        height: 100,
        backgroundColor: '#F5F5F4',
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
        borderBottomLeftRadius: 2,
        borderBottomRightRadius: 2,
        paddingVertical: 12,
        paddingHorizontal: 10,
        gap: 7,
        transform: [{ rotate: '-4deg' }],
    },
    paperRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    paperLine: {
        height: 4,
        borderRadius: 2,
        backgroundColor: '#B5B5B0',
    },
    paperTitle: {
        height: 5,
        width: 32,
        borderRadius: 3,
        backgroundColor: '#1C1C1C',
    },
    paperRule: {
        height: 1,
        backgroundColor: '#D6D6D2',
        marginTop: 2,
    },
    beam: {
        position: 'absolute',
        left: -6,
        right: -6,
        top: 6,
        height: 3,
        borderRadius: 2,
        backgroundColor: GREEN,
        shadowColor: GREEN,
        shadowOpacity: 0.9,
        shadowRadius: 7,
        shadowOffset: { width: 0, height: 0 },
    },
    corner: {
        position: 'absolute',
        width: 12,
        height: 10,
        borderColor: GREEN,
        borderRadius: 2,
    },
    giftBadge: {
        position: 'absolute',
        right: 2,
        bottom: 0,
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: GREEN,
        borderWidth: 3,
        borderColor: '#0A0A0A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    eyebrow: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13,
        color: GREEN,
        marginBottom: 8,
    },
    title: {
        fontFamily: 'Inter_800ExtraBold',
        fontSize: 26,
        lineHeight: 32,
        color: '#FFFFFF',
        textAlign: 'center',
        marginBottom: 10,
    },
    body: {
        fontFamily: 'Inter_400Regular',
        fontSize: 15,
        lineHeight: 22,
        color: '#A3A3A3',
        textAlign: 'center',
        maxWidth: 290,
        marginBottom: 24,
    },
    primaryBtn: {
        width: '100%',
        height: 54,
        borderRadius: 16,
        backgroundColor: GREEN,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    primaryBtnText: {
        fontFamily: 'Inter_700Bold',
        fontSize: 16,
        color: '#000000',
    },
    laterBtn: {
        marginTop: 6,
        height: 44,
        alignSelf: 'stretch',
        alignItems: 'center',
        justifyContent: 'center',
    },
    laterText: {
        fontFamily: 'Inter_500Medium',
        fontSize: 15,
        color: '#A3A3A3',
    },
});
