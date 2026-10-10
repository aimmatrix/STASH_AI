// components/SoftUpdatePrompt.tsx
//
// "A new version of Stash is ready": one message, one button. "Update now" opens the
// App Store / Google Play listing, "Not now" (or the backdrop, or Android Back) closes it
// until the next store release. lib/softUpdatePrompt.ts decides who sees it and when.
//
// Presentational only, like ScanGiftPopup: the dashboard owns the scheduling, the
// once-per-version stamp and the link, so the sequencing stays in one place.
// Rendered through ScreenOverlay (never a native Modal) because it is auto-presented;
// see components/ScreenOverlay.tsx.

import { ArrowUpCircle } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    /** "Update now": the dashboard opens the store listing. */
    onUpdate: () => void;
    /** Backdrop, Android Back, or "Not now". */
    onDismiss: () => void;
}

const GREEN = '#10B981';

export function SoftUpdatePrompt({ visible, onUpdate, onDismiss }: Props) {
    return (
        // In-tree overlay, not a native Modal: see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss} testID="soft-update-prompt">
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Not now"
            />
            <View style={styles.wrap} pointerEvents="box-none">
                <View style={styles.card}>
                    <View style={styles.badge}>
                        <ArrowUpCircle size={26} color="#000000" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.title} accessibilityRole="header">A new version of Stash is ready</Text>
                    <Text style={styles.body}>Updating takes about a minute and your data stays as it is.</Text>

                    <Pressable
                        ph-label="soft-update.update"
                        style={styles.primaryBtn}
                        onPress={onUpdate}
                        accessibilityRole="button"
                        accessibilityLabel="Update now"
                    >
                        <Text style={styles.primaryBtnText}>Update now</Text>
                    </Pressable>
                    <Pressable
                        ph-label="soft-update.later"
                        style={styles.laterBtn}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel="Not now"
                    >
                        <Text style={styles.laterText}>Not now</Text>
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
    badge: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: GREEN,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 18,
    },
    title: {
        fontSize: 22,
        lineHeight: 28,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    body: {
        marginTop: 8,
        marginBottom: 22,
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
        textAlign: 'center',
    },
    primaryBtn: {
        width: '100%',
        minHeight: 52,
        borderRadius: 14,
        backgroundColor: GREEN,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryBtnText: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        color: '#000000',
    },
    laterBtn: {
        minHeight: 44,
        marginTop: 6,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    laterText: {
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        color: '#8A8A8A',
    },
});
