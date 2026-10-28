// components/TermsUpdatedNotice.tsx
//
// "We've updated our Terms": a bottom sheet with the three things that changed, one
// button and a link. "Got it" (or the backdrop, or Android Back) closes it for good;
// "Read the Terms" opens the Terms page. lib/termsNotice.ts decides who sees it; the
// dashboard owns the scheduling and stamp. Rendered through ScreenOverlay (never a
// native Modal) because it is auto-presented; see components/ScreenOverlay.tsx.

import { Gift, Plus, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

interface Row {
    Icon: LucideIcon;
    highlight: boolean;
    title: string;
    detail: string;
}

const ROWS: Row[] = [
    { Icon: Gift, highlight: true, title: '14 days of Stash Pro, free', detail: 'No card. Nothing to pay.' },
    { Icon: Plus, highlight: false, title: 'Then, adding new things needs Pro', detail: 'New expenses, scans, plans, bills and goals.' },
    { Icon: ShieldCheck, highlight: false, title: 'Your records stay yours', detail: 'See, edit and export them any time.' },
];

export function TermsUpdatedNotice({ visible, onReadTerms, onDismiss }: Props) {
    const insets = useSafeAreaInsets();
    return (
        // In-tree overlay, not a native Modal: see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="slide" onRequestClose={onDismiss} testID="terms-updated-notice">
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Got it"
            />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 18 }]}>
                <View style={styles.handle} />
                <Text style={styles.title} accessibilityRole="header">We've updated our Terms</Text>
                <Text style={styles.subtitle}>Here's what changed for you.</Text>

                <View style={styles.rows}>
                    {ROWS.map(({ Icon, highlight, title, detail }) => (
                        <View key={title} style={styles.row}>
                            <View style={[styles.iconBox, highlight && styles.iconBoxHighlight]}>
                                <Icon size={22} color={highlight ? '#34D399' : '#D4D4D4'} strokeWidth={2} />
                            </View>
                            <View style={styles.rowText}>
                                <Text style={styles.rowTitle}>{title}</Text>
                                <Text style={styles.rowDetail}>{detail}</Text>
                            </View>
                        </View>
                    ))}
                </View>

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
                    style={styles.linkBtn}
                    onPress={onReadTerms}
                    accessibilityRole="link"
                    accessibilityLabel="Read the Terms"
                >
                    <Text style={styles.linkText}>Read the Terms</Text>
                </Pressable>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
    },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#0A0A0A',
        borderTopWidth: 1,
        borderColor: '#1F1F1F',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 12,
        paddingHorizontal: 24,
    },
    handle: {
        alignSelf: 'center',
        width: 40,
        height: 5,
        borderRadius: 3,
        backgroundColor: '#2A2A2A',
        marginBottom: 22,
    },
    title: {
        fontSize: 24,
        lineHeight: 30,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    subtitle: {
        marginTop: 6,
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
    },
    rows: {
        marginTop: 20,
        gap: 14,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#1A1A1A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconBoxHighlight: {
        backgroundColor: '#0F2A21',
    },
    rowText: {
        flex: 1,
        gap: 2,
    },
    rowTitle: {
        fontSize: 16,
        lineHeight: 22,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
    },
    rowDetail: {
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
    },
    primaryBtn: {
        width: '100%',
        minHeight: 52,
        marginTop: 28,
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
    linkBtn: {
        alignSelf: 'center',
        minHeight: 44,
        marginTop: 6,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    linkText: {
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        color: '#A3A3A3',
        textDecorationLine: 'underline',
    },
});
