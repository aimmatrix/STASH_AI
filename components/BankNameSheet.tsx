// components/BankNameSheet.tsx
//
// One-time "Name your main account" bottom sheet. The manual balance was
// a hardcoded "Wallet"; this lets the user name the bank it actually tracks
// (quick-pick chips or free text) and the name replaces "Wallet" across the
// UI via lib/walletName.ts + useWalletDisplayName().
//
// Auto-presented once from the dashboard (app/(tabs)/index.tsx) behind the same
// deferSecondaryPrompts() gate as the feature tour — never stacked over another
// PROMPT. That gate only ORs the prompt-chain flags
// (components/dashboard/dashboardModalSequence.ts), so it does not know about
// the dashboard's own native modals (the import modal among them). While this
// was a native Modal that did not matter — two native windows stack. Now it
// does: if one of those is open when this auto-presents, the in-tree sheet
// renders behind it. Dismissible: closing without saving keeps the translated "Wallet"
// default forever (the seen-flag is stamped by the caller).
//
// That auto-present is why it goes through components/ScreenOverlay rather than
// a transparent native RN sheet. It opens with no user tap, on a dashboard that
// may still be behind the launch splash or the Face ID gate, and it can be torn
// down across a backgrounding — the window in which a transparent native sheet
// is orphaned as an invisible native window whose children stop painting while
// it keeps swallowing every tap, so the dashboard underneath looks normal and is
// frozen (the class documented in ScreenOverlay.tsx). In-tree there is no native
// window to orphan and the sheet dies with its screen.
//
// An in-tree overlay can never rise above a native sheet or a modal route, so
// that had to be checked before converting — it is what ruled the same
// conversion out for ProPaywallModal. It holds HERE because every trigger is
// inline body content (MainAccountCard's pencil / "Choose your bank",
// StatementAccountPicker's "Name your main account", the dashboard's one-time
// prompt), so nothing native is ever already on screen when the sheet opens.
//
// It is NOT because modal routes are rare: there are four —
// solon-call (app/_layout.tsx:1014), goals/new and goals/new-event
// (app/(tabs)/goals/_layout.tsx:15, :21) and challenges/new
// (app/challenges/_layout.tsx:20). None of this sheet's three hosts is one of
// them. Mount it from a screen that IS one, or from inside a native modal
// window, and it will render behind that presentation at any zIndex.
// (Spelled out rather than written as a tag: the guard in
// __tests__/screenOverlay.test.tsx greps this whole file, comments included.)
//
// Deltas from the native presentation it replaced, and why each is acceptable:
//
//  • No exit animation. ScreenOverlay has none by design — an overlay that
//    lingers while it animates out IS the tap-eating window. The fade-out is
//    gone and the sheet now leaves in one frame. Entry reads the same but is
//    180ms Easing.out(cubic) on an in-tree opacity rather than the native
//    cross-dissolve.
//
//  • At the DASHBOARD mount the content box is not the window. ScreenOverlay
//    fills the screen's content area and has no statusBarTranslucent
//    equivalent; that mount sits under the tabs navigator's header and above
//    the tab bar (app/(tabs)/_layout.tsx), so the 70% scrim now stops at both:
//    they stay lit, and a tap on the tab bar no longer lands on the backdrop
//    and dismisses the sheet — it switches tab instead, which unmounts the
//    sheet with the screen. The sheet itself is unaffected: it was already
//    bottom-anchored and its 32pt bottom padding is a fixed number, not a
//    safe-area inset, so sitting above the tab bar does not double-pad it.
//
//  • Because the overlay fills its PARENT, the mount has to be a direct child
//    of the screen root, after the scroll content. Two hosts used to render it
//    nested — MainAccountCard inside its own card (itself a FlatList header)
//    and StatementAccountPicker inside the per-file picker wrapper. Both now
//    raise the request instead (onRequestName / onRequestNameMainAccount) and
//    the screen owns one sheet: app/connected-accounts.tsx after its FlatList,
//    components/BankImportScreen.tsx after its ScrollView. Keep it that way —
//    nested, the sheet would be boxed into a card and taps outside that box
//    would never reach the backdrop.
//
//  • The free-text field keeps a keyboard avoider, but the overlay's own
//    (OverlayKeyboardAvoidingView): RN's measures itself against its parent,
//    and inside an overlay that parent is offset from the window by whatever
//    chrome surrounds the screen. No host wraps this sheet in a keyboard
//    avoider of its own, so it is never measured against a shrunken box.
//
//  • Hardware Back is unchanged — ScreenOverlay owns it while visible and
//    consumes it, exactly as onRequestClose did before.
//
// This sheet must never push a route — it only saves and closes.

import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { useAuth } from '../context/AuthContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { normalizeWalletName, saveWalletName, useWalletDisplayName, WALLET_NAME_MAX_LENGTH } from '../lib/walletName';

// Quick-pick banks — proper nouns, never translated.
const BANK_OPTIONS = ['Monzo', 'Barclays', 'Revolut', 'Lloyds', 'GTBank', 'Starling'] as const;

const COLORS = {
    panel: '#101b2a',
    border: 'rgba(16,185,129,0.22)',
    chipBg: '#1F2937',
    chipBorder: '#374151',
    chipSelectedBg: 'rgba(16,185,129,0.12)',
    chipSelectedBorder: 'rgba(16,185,129,0.35)',
    chipSelectedText: '#34d399',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10b981',
};

interface BankNameSheetProps {
    visible: boolean;
    /** Dismiss without saving (backdrop tap / "Not now"). */
    onClose: () => void;
    /** Called after a successful save with the saved name. */
    onSaved?: (name: string) => void;
}

export function BankNameSheet({ visible, onClose, onSaved }: BankNameSheetProps) {
    const { user } = useAuth();
    const savedName = useWalletDisplayName(user?.id);
    const [selectedBank, setSelectedBank] = useState<string | null>(null);
    const [customName, setCustomName] = useState('');
    const [saving, setSaving] = useState(false);

    // Re-seed on every open so a dismissed draft never leaks into the next one.
    useEffect(() => {
        if (visible) {
            setSelectedBank(null);
            setCustomName(savedName ?? '');
            setSaving(false);
        }
    // Only seed when opening, so a late name fetch cannot overwrite typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Free text wins over a chip; typing clears the chip so the active choice
    // is always the visible one.
    const chosenName = normalizeWalletName(customName) ?? selectedBank;
    const canSave = !saving && !!user?.id && !!chosenName;

    const handlePickBank = (bank: string) => {
        setSelectedBank(bank);
        setCustomName('');
    };

    const handleSave = async () => {
        if (!user?.id || !chosenName || saving) return;
        setSaving(true);
        try {
            // saveWalletName degrades internally (AsyncStorage fallback when the
            // profiles column isn't writable yet) — it never throws for that.
            const { name } = await saveWalletName(user.id, chosenName);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
            if (name) onSaved?.(name);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onClose}
            animationType="fade"
            testID="bank-name-sheet"
        >
            <Pressable
                style={styles.overlay}
                onPress={onClose}
                testID="bank-name-backdrop"
                accessibilityLabel={translateUiString('Close')}
            >
                <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    {/* Swallow taps inside the sheet so they don't dismiss it. */}
                    <Pressable style={styles.sheet} onPress={() => { }}>
                        <Text style={styles.title}>Name your main account</Text>
                        <Text style={styles.hint}>
                            Choose your bank or enter a name. Your balance and spending stay together in this account.
                        </Text>

                        <View style={styles.chipGrid}>
                            {BANK_OPTIONS.map((bank) => {
                                const selected = selectedBank === bank && !normalizeWalletName(customName);
                                return (
                                    <Pressable
                                        key={bank}
                                        onPress={() => handlePickBank(bank)}
                                        style={[styles.chip, selected && styles.chipSelected]}
                                        accessibilityRole="button"
                                        accessibilityLabel={bank}
                                        accessibilityState={{ selected }}
                                    >
                                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                            {bank}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <TextInput
                            value={customName}
                            onChangeText={setCustomName}
                            placeholder={translateUiString('Somewhere else…')}
                            placeholderTextColor="#666666"
                            style={styles.input}
                            maxLength={WALLET_NAME_MAX_LENGTH}
                            autoCapitalize="words"
                            autoCorrect={false}
                            returnKeyType="done"
                            onSubmitEditing={handleSave}
                        />

                        <Pressable
                            onPress={handleSave}
                            disabled={!canSave}
                            style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
                            testID="bank-name-save"
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Save account name')}
                        >
                            {saving
                                ? <ActivityIndicator color="#000000" />
                                : <Text style={styles.saveText}>Save account name</Text>}
                        </Pressable>

                        <Pressable onPress={onClose} style={styles.dismissBtn} testID="bank-name-dismiss" accessibilityRole="button">
                            <Text style={styles.dismissText}>Not now</Text>
                        </Pressable>

                        <Text style={styles.footerNote}>
                            You update this balance yourself. Add another account only when you need one.
                        </Text>
                    </Pressable>
                </OverlayKeyboardAvoidingView>
            </Pressable>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: COLORS.panel,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 20,
        paddingBottom: 32,
    },
    title: {
        color: COLORS.text,
        fontSize: 20,
        fontFamily: 'Inter_700Bold',
    },
    hint: {
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
    chipGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 18,
    },
    chip: {
        // Two per row: 10px gap between columns inside the 20px-padded sheet.
        width: '48%',
        flexGrow: 1,
        height: 48,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.chipBorder,
        backgroundColor: COLORS.chipBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipSelected: {
        backgroundColor: COLORS.chipSelectedBg,
        borderColor: COLORS.chipSelectedBorder,
    },
    chipText: {
        color: '#D1D5DB',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    chipTextSelected: {
        color: COLORS.chipSelectedText,
    },
    input: {
        marginTop: 14,
        backgroundColor: COLORS.chipBg,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.chipBorder,
        paddingHorizontal: 14,
        paddingVertical: 14,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
    },
    saveBtn: {
        marginTop: 18,
        backgroundColor: COLORS.emerald,
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveBtnDisabled: {
        opacity: 0.45,
    },
    saveText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    dismissBtn: {
        marginTop: 10,
        paddingVertical: 10,
        alignItems: 'center',
    },
    dismissText: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    footerNote: {
        marginTop: 8,
        color: '#6B7280',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});
