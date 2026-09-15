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
 * iOS only (the lookup lib/appUpdate.ts uses has no Android equivalent) and
 * silently renders nothing when there is nothing to show — never an empty
 * spacer — so mounting it unconditionally on the dashboard is safe.
 *
 * Styling mirrors components/PromoBanner.tsx (same card idiom, mint accent
 * used elsewhere for neutral/informational dashboard banners) rather than
 * inventing a new look.
 */

import { ArrowUpCircle, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { dismissUpdateBanner, getUpdateAvailability, APP_STORE_URL } from '../lib/appUpdate';
import { translateUiString } from '../lib/i18n/translationStore';

const MINT = '#10B981';

export const UpdateAvailableBanner = React.memo(function UpdateAvailableBanner() {
    const [storeVersion, setStoreVersion] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { visible, storeVersion: version } = await getUpdateAvailability();
                if (cancelled || !visible) return;
                setStoreVersion(version);
            } catch {
                // Fail closed — never surface an error state for this banner.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleUpdate = useCallback(() => {
        Linking.openURL(APP_STORE_URL).catch(() => {});
    }, []);

    const handleDismiss = useCallback(() => {
        if (!storeVersion) return;
        const version = storeVersion;
        setStoreVersion(null);
        dismissUpdateBanner(version).catch(() => {});
    }, [storeVersion]);

    if (!storeVersion) return null;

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
    banner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginHorizontal: 16,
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
