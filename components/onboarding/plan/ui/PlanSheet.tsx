// components/onboarding/plan/ui/PlanSheet.tsx
//
// The bottom sheet every plan sheet is presented in.
//
// Built on components/ScreenOverlay, never `<Modal transparent>`: a transparent
// Modal torn down across backgrounding can be orphaned as an invisible native
// window that keeps eating taps, which is the dashboard-freeze class of bug in
// this app. The overlay lives in the screen's own tree, so there is nothing to
// orphan.
//
// Insets come from `useScreenOverlaySafeInsets()` — the overlay is offset from
// the window by whatever chrome surrounds the screen, so plain
// `useSafeAreaInsets()` would double-pad the bottom.

import React from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { border, surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import {
    ScreenOverlay,
    useScreenOverlayFrame,
    useScreenOverlaySafeInsets,
} from '../../../ScreenOverlay';
import { Text } from '../../../Text';
import { KeyboardDone } from './KeyboardDone';
import { FOOTER_BOTTOM } from './PlanFooter';

export interface PlanSheetProps {
    visible: boolean;
    onClose: () => void;
    /** Sheet heading. Passed through the translation path like any other label. */
    title?: string;
    children: React.ReactNode;
}

export function PlanSheet({ visible, onClose, title, children }: PlanSheetProps) {
    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onClose}
            animationType="fade"
            accessibilityLabel={title}
        >
            <PlanSheetBody onClose={onClose} title={title}>{children}</PlanSheetBody>
        </ScreenOverlay>
    );
}

function PlanSheetBody({ onClose, title, children }: Omit<PlanSheetProps, 'visible'>) {
    const insets = useScreenOverlaySafeInsets();
    const frame = useScreenOverlayFrame();
    return (
        <View style={styles.root}>
            {/* Backdrop. Tapping it dismisses; every sheet also has an explicit
                Cancel / Done, so this is never the only way out. */}
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
            />
            <KeyboardAvoidingView
                // 'padding' on both platforms: the sheet is bottom-anchored and
                // auto-height, so bottom padding lifts it clear of the keyboard.
                // 'height' would shrink the sheet itself instead of moving it.
                behavior="padding"
                keyboardVerticalOffset={frame.y}
                style={styles.avoider}
                pointerEvents="box-none"
            >
                <View
                    style={[
                        styles.sheet,
                        { paddingBottom: Math.max(insets.bottom, FOOTER_BOTTOM) },
                    ]}
                >
                    <View style={styles.grabber} />
                    <ScrollView
                        contentContainerStyle={styles.content}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {title ? <Text style={styles.title}>{title}</Text> : null}
                        {children}
                    </ScrollView>
                    <KeyboardDone />
                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,8,16,0.62)' },
    avoider: { justifyContent: 'flex-end' },
    sheet: {
        maxHeight: '92%',
        backgroundColor: surface.panel,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: border.hairline,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingTop: 10,
    },
    grabber: {
        width: 36,
        height: 4,
        borderRadius: 2,
        alignSelf: 'center',
        backgroundColor: 'rgba(148,163,184,0.25)',
    },
    content: {
        paddingHorizontal: 24,
        paddingTop: 16,
        flexDirection: 'column',
        gap: 16,
    },
    title: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: textToken.primary },
});

export default PlanSheet;
