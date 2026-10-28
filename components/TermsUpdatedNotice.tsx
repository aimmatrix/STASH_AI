// components/TermsUpdatedNotice.tsx
//
// "We've updated our Terms": one message, one button. "Got it" (or the backdrop, or
// Android Back) closes it for good; "Read the Terms" opens the Terms page.
// lib/termsNotice.ts decides who sees it; the dashboard owns the scheduling and stamp.
// Rendered through ScreenOverlay (never a native Modal) because it is auto-presented;
// see components/ScreenOverlay.tsx.

import { FileText } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    /** "Read the Terms": the dashboard opens the Terms page. */
    onReadTerms: () => void;
    /** Backdrop, Android Back, or "Got it". */
    onDismiss: () => void;
}

const GREEN = '#10B981';

export function TermsUpdatedNotice({ visible, onReadTerms, onDismiss }: Props) {
    return (
        // In-tree overlay, not a native Modal: see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss} testID="terms-updated-notice">
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Got it"
            />
            <View style={styles.wrap} pointerEvents="box-none">
                <View style={styles.card}>
                    <View style={styles.badge}>
                        <FileText size={26} color="#000000" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.title} accessibilityRole="header">We've updated our Terms</Text>
                    <Text style={styles.body}>
                        Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.
                    </Text>
                    <Text style={styles.body}>
                        Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.
                    </Text>

                    <Pressable
                        ph-label="terms-notice.ok"
                        style={styles.primaryBtn}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel="Got it"
                    >
                        <Text style={styles.primaryBtnText}>Got it</Text>
                    </Pressable>
                    <Pressable
                        ph-label="terms-notice.read"
                        style={styles.laterBtn}
                        onPress={onReadTerms}
                        accessibilityRole="link"
                        accessibilityLabel="Read the Terms"
                    >
                        <Text style={styles.laterText}>Read the Terms</Text>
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
        marginBottom: 4,
    },
    body: {
        marginTop: 8,
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
        textAlign: 'center',
    },
    primaryBtn: {
        width: '100%',
        minHeight: 52,
        marginTop: 22,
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
        textDecorationLine: 'underline',
    },
});
