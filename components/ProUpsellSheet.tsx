// components/ProUpsellSheet.tsx
//
// The sheet a free user sees when they tap a Pro action (a receipt scan, the
// bank app scan once the free one is spent, the statement check, the split
// bill scan, Atlas nearby, voice). Copy lives in lib/proUpsell.ts.
//
//   const proSheet = useProUpsellSheet();
//   proSheet.open('splitReceipt', { onFallback: () => router.push(...) });
//   …
//   return (<View style={{ flex: 1 }}>…{proSheet.element}</View>);
//
// Rendered IN the screen's tree through ScreenOverlay (never a root overlay or
// `<Modal transparent>`): a root overlay sits under natively presented screens
// and inside other ScreenOverlays, and a transparent Modal can orphan. Put
// `proSheet.element` as a direct child of the screen root, after the content.
//
// The button closes the sheet and opens the shared paywall with the feature's
// trigger. A screen that sits inside a native modal (or keeps its own paywall
// whose onSubscribe updates the screen) passes `onUpgrade` and opens its own:
// UIKit will not present the root paywall over an already-presented sheet.
// The quiet link closes the sheet and runs `onFallback` (the free way to
// finish the job) when there is one.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { FileText, MapPin, Mic, Receipt, Smartphone, Users } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { ProUpsellPanel } from './ProUpsellPanel';
import { useProStatus } from '../context/ProStatusContext';
import { PRO_UPSELL_SHEETS, type ProUpsellIcon, type ProUpsellSheetKey } from '../lib/proUpsell';
import { translateUiString } from '../lib/i18n/translationStore';
import { Analytics } from '../lib/analytics';
import { accent, border, surface } from '../constants/designTokens';

const ICONS: Record<ProUpsellIcon, typeof Receipt> = {
    receipt: Receipt,
    phone: Smartphone,
    statement: FileText,
    split: Users,
    mapPin: MapPin,
    mic: Mic,
};

interface OpenOptions {
    /** The free way to finish the job. Without it the link just closes the sheet. */
    onFallback?: () => void;
}

interface SheetState {
    key: ProUpsellSheetKey;
    onFallback?: () => void;
}

function SheetBody({ state, onClose, onUpgrade }: { state: SheetState; onClose: () => void; onUpgrade: () => void }) {
    const insets = useScreenOverlaySafeInsets();
    const copy = PRO_UPSELL_SHEETS[state.key];
    const Icon = ICONS[copy.icon];
    const onFallbackRef = useRef(state.onFallback);
    onFallbackRef.current = state.onFallback;
    return (
        <>
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
                testID="pro-upsell-sheet-backdrop"
            />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 14 }]}>
                <View style={styles.handle} />
                <ProUpsellPanel
                    icon={<Icon size={24} color={accent.light} strokeWidth={2} />}
                    title={translateUiString(copy.title)}
                    body={translateUiString(copy.body)}
                    onUpgrade={onUpgrade}
                    fallbackLabel={translateUiString(copy.fallbackLabel)}
                    onFallback={() => {
                        const fallback = onFallbackRef.current;
                        onClose();
                        fallback?.();
                    }}
                    style={styles.panel}
                    testID="pro-upsell-sheet"
                />
            </View>
        </>
    );
}

export function useProUpsellSheet({ onUpgrade }: {
    /** Open this screen's own paywall instead of the shared root one. */
    onUpgrade?: (trigger: string) => void;
} = {}): {
    open: (key: ProUpsellSheetKey, options?: OpenOptions) => void;
    close: () => void;
    visible: boolean;
    element: React.ReactElement;
} {
    const { openPaywall } = useProStatus();
    const onUpgradeRef = useRef(onUpgrade);
    onUpgradeRef.current = onUpgrade;
    const [state, setState] = useState<SheetState | null>(null);

    const close = useCallback(() => setState(null), []);
    const open = useCallback((key: ProUpsellSheetKey, options?: OpenOptions) => {
        // The sheet sits at the bottom of the screen; a keyboard left up from
        // a focused field would cover its button.
        Keyboard.dismiss();
        setState({ key, onFallback: options?.onFallback });
    }, []);

    const shownKey = state?.key ?? null;
    useEffect(() => {
        if (!shownKey) return;
        Analytics.proGateViewed({ gated_feature: PRO_UPSELL_SHEETS[shownKey].trigger });
    }, [shownKey]);

    const upgrade = useCallback(() => {
        if (!state) return;
        const trigger = PRO_UPSELL_SHEETS[state.key].trigger;
        setState(null);
        if (onUpgradeRef.current) onUpgradeRef.current(trigger);
        else openPaywall(trigger);
    }, [openPaywall, state]);

    const element = useMemo(() => (
        <ScreenOverlay
            visible={state !== null}
            onRequestClose={close}
            animationType="slide"
            testID="pro-upsell-sheet-overlay"
        >
            {state ? <SheetBody state={state} onClose={close} onUpgrade={upgrade} /> : null}
        </ScreenOverlay>
    ), [close, state, upgrade]);

    return { open, close, visible: state !== null, element };
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(2,6,16,0.66)',
    },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: surface.card,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderTopWidth: 1,
        borderColor: border.hairline,
        paddingTop: 10,
        paddingHorizontal: 20,
    },
    handle: {
        alignSelf: 'center',
        width: 40,
        height: 5,
        borderRadius: 3,
        backgroundColor: 'rgba(148,163,184,0.30)',
        marginBottom: 18,
    },
    panel: {
        gap: 14,
    },
});
