/**
 * UpdateAvailableBanner — dashboard banner telling a stranded user that a
 * newer STASH AI build is on the App Store.
 *
 * WHY: runtimeVersion policy is `appVersion`, so OTA updates only reach a
 * device already on the exact native version they were published for. Once
 * the store has moved on, an older install gets no OTA at all — this banner
 * is the only surface that can still reach that user. See lib/appUpdate.ts
 * for the full comparison/caching/dismissal logic; this component only
 * renders what that module decides.
 *
 * The dismissable card is iOS only (the lookup lib/appUpdate.ts uses has no
 * Android equivalent); the wall works on both. It silently renders nothing
 * when there is nothing to show — never an empty spacer — so mounting it
 * unconditionally on the dashboard is safe.
 *
 * Styling mirrors components/PromoBanner.tsx (same card idiom, mint accent
 * used elsewhere for neutral/informational dashboard banners) rather than
 * inventing a new look.
 *
 * BLOCKING MODE: when the installed native build is below the server-set
 * minimum (`app_config.min_supported_ios_build` on iOS,
 * `app_config.min_supported_android_version_code` on Android), the same
 * component renders a full-screen wall instead — one sentence and one button, no dismiss — because
 * such a build can never receive a JS fix. The Modal is deliberately opaque
 * (`presentationStyle="fullScreen"`, never `transparent`): transparent modals
 * are a known freeze class in this app, and an opaque one is the correct idiom
 * for something intentionally non-dismissable anyway.
 */

import { ArrowUpCircle, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Image, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { dismissUpdateBanner, getUpdateAvailability, openStoreListing } from '../lib/appUpdate';
import { translateUiString } from '../lib/i18n/translationStore';

const MINT = '#10B981';
/** Matches the root layout's navy so the wall reads as the app, not a crash. */
const NAVY = '#111827';

export interface UpdateAvailableBannerProps {
    /**
     * 'card' (default, dashboard): the dismissable "update available" card.
     * Renders nothing while a wall is due — the wall mounted in the root
     * layout covers the screen, so a card underneath it would be noise.
     * 'wall' (root layout): ONLY the non-dismissable full-screen wall, shown
     * when the native build is below the server minimum; nothing otherwise.
     */
    mode?: 'card' | 'wall';
}

export const UpdateAvailableBanner = React.memo(function UpdateAvailableBanner({ mode = 'card' }: UpdateAvailableBannerProps) {
    const [storeVersion, setStoreVersion] = useState<string | null>(null);
    const [blocking, setBlocking] = useState(false);
    // Android draws edge-to-edge (app.json edgeToEdgeEnabled), so a full-screen
    // Modal runs under the status and navigation bars; keep the button clear of both.
    const insets = useSafeAreaInsets();

    useEffect(() => {
        let cancelled = false;
        const check = async () => {
            try {
                const { visible, blocking: mustUpdate, storeVersion: version } = await getUpdateAvailability();
                if (cancelled) return;
                // The wall follows the server floor in BOTH directions: lowering
                // the floor (the runbook's rollback) must release a walled device
                // on its next foreground, not only on its next cold start.
                setBlocking(mustUpdate);
                if (mustUpdate) return;
                if (!visible) return;
                setStoreVersion(version);
            } catch {
                // Fail closed — never surface an error state for this banner.
            }
        };
        void check();
        // The root-mounted wall lives for the whole app session, so re-check the
        // floor whenever the app comes back to the foreground (the cached value
        // is at most an hour old, so this is one cheap read per foreground).
        const sub = mode === 'wall'
            ? AppState.addEventListener('change', (state) => { if (state === 'active') void check(); })
            : null;
        return () => {
            cancelled = true;
            sub?.remove();
        };
    }, [mode]);

    const handleUpdate = useCallback(() => {
        // App Store on iOS; Play Store app (web listing as fallback) on Android.
        void openStoreListing();
    }, []);

    const handleDismiss = useCallback(() => {
        if (!storeVersion) return;
        const version = storeVersion;
        setStoreVersion(null);
        dismissUpdateBanner(version).catch(() => {});
    }, [storeVersion]);

    if (mode === 'wall') {
        if (!blocking) return null;
        return (
            <Modal
                visible
                animationType="fade"
                presentationStyle="fullScreen"
                onRequestClose={() => {}}
            >
                <View
                    style={[
                        styles.wall,
                        { paddingTop: Math.max(24, insets.top + 12), paddingBottom: Math.max(32, insets.bottom + 12) },
                    ]}
                    testID="update-required-wall"
                >
                    <View style={styles.wallCentre}>
                        <Image
                            source={require('../assets/images/icon.png')}
                            style={styles.wallIcon}
                            resizeMode="contain"
                        />
                        <Text style={styles.wallTitle}>
                            {translateUiString('Update Stash to keep going')}
                        </Text>
                        <Text style={styles.wallBody}>
                            {translateUiString("This version can't receive fixes any more. The update takes about a minute.")}
                        </Text>
                    </View>
                    <Pressable
                        onPress={handleUpdate}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Update Stash')}
                        style={styles.wallCta}
                        testID="update-required-wall-cta"
                    >
                        <Text style={styles.wallCtaText}>{translateUiString('Update Stash')}</Text>
                    </Pressable>
                </View>
            </Modal>
        );
    }

    if (blocking || !storeVersion) return null;

    return (
        <View style={styles.banner} testID="update-available-banner" accessibilityRole="summary">
            <ArrowUpCircle size={18} color={MINT} />
            <View style={styles.textWrap}>
                <Text style={[styles.title, { color: MINT }]}>{translateUiString('Update available')}</Text>
                <Text style={[styles.body, { color: MINT }]}>
                    {translateUiString('A new version of Stash AI is ready in the App Store.')}
                </Text>
                <View style={styles.ctaRow}>
                    <Pressable
                        onPress={handleUpdate}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Update now')}
                        style={[styles.cta, { backgroundColor: MINT }]}
                        testID="update-available-banner-cta"
                    >
                        <Text style={styles.ctaText}>{translateUiString('Update now')}</Text>
                    </Pressable>
                </View>
            </View>
            <Pressable
                onPress={handleDismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Dismiss update reminder')}
                testID="update-available-banner-dismiss"
            >
                <X size={16} color={MINT} />
            </Pressable>
        </View>
    );
});

const styles = StyleSheet.create({
    wall: {
        flex: 1,
        backgroundColor: NAVY,
        paddingHorizontal: 24,
        paddingTop: 24,
        // Safe-area bottom padding: the wall owns the whole screen, so nothing
        // else is there to keep the button clear of the home indicator.
        paddingBottom: 32,
    },
    wallCentre: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
    },
    wallIcon: {
        width: 72,
        height: 72,
        borderRadius: 18,
    },
    wallTitle: {
        fontSize: 22,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    wallBody: {
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
        textAlign: 'center',
    },
    wallCta: {
        marginTop: 'auto',
        backgroundColor: MINT,
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
    },
    wallCtaText: {
        fontSize: 16,
        color: '#0B0F14',
        fontFamily: 'Inter_700Bold',
    },
    banner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        // No side margin: it sits at the top of the dashboard's scroll content,
        // which already pads by 20, like the PromoBanner under it.
        marginBottom: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: 'rgba(16, 185, 129, 0.25)',
    },
    textWrap: {
        flex: 1,
        gap: 4,
    },
    title: {
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 12,
        opacity: 0.85,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    ctaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 6,
    },
    cta: {
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    ctaText: {
        fontSize: 13,
        color: '#0B0F14',
        fontFamily: 'Inter_700Bold',
    },
});

export default UpdateAvailableBanner;
