// app/summer/camera.tsx
//
// In-app challenge camera — the whole anti-cheat story in one frame: the
// task pinned top, GPS locked before the shutter enables, front camera
// enforced for selfie tasks, and NO gallery affordance anywhere. The flip
// control only swaps between live cameras.
//
// expo-camera is a NATIVE module added in this change, so it is require()d
// lazily (same guard as choreProofs' image picker): a dev client built before
// the module landed shows a "needs the latest build" card instead of
// crashing on import. GPS comes from expo-location (already shipped) with a
// single getCurrentPositionAsync at shutter — no tracking between shots.

import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, border, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';

const t = translateUiString;

type CameraModule = typeof import('expo-camera');
function loadCamera(): CameraModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-camera') as CameraModule;
    } catch {
        return null;
    }
}

interface CamParams {
    taskId: string;
    title: string;
    kind: string;
    maxPoints: string;
    attempt: string;
    redosLeft: string;
    [key: string]: string;
}

function SummerCameraScreenInner() {
    const params = useLocalSearchParams<CamParams>();
    const cameraModule = loadCamera();

    if (!isSummerChallengeEnabled()) {
        return (
            <Shell onBack={() => safeGoBack('/summer')}>
                <Text style={styles.noteText}>{t('Coming soon.')}</Text>
            </Shell>
        );
    }
    if (!params.taskId) {
        return (
            <Shell onBack={() => safeGoBack('/summer')}>
                <Text style={styles.noteText}>{t('Open a challenge from the Today list first.')}</Text>
            </Shell>
        );
    }
    if (!cameraModule) {
        return (
            <Shell onBack={() => safeGoBack('/summer')}>
                <Text style={styles.noteEmoji}>📷</Text>
                <Text style={styles.noteTitle}>{t('Camera needs the latest app build')}</Text>
                <Text style={styles.noteText}>
                    {t('This version of the app was installed before the challenge camera was added. Update the app to submit photo challenges.')}
                </Text>
            </Shell>
        );
    }
    return <LiveCamera module={cameraModule} params={params} />;
}

// ── Live camera (only mounted when the native module exists) ────────────────

function LiveCamera({ module: cam, params }: { module: CameraModule; params: CamParams }) {
    const router = useRouter();
    const { CameraView, useCameraPermissions } = cam;
    const [permission, requestPermission] = useCameraPermissions();
    const cameraRef = useRef<InstanceType<typeof CameraView> | null>(null);

    const isSelfie = params.kind === 'selfie' || params.kind === 'squad_special';
    const [facing, setFacing] = useState<'front' | 'back'>(isSelfie ? 'front' : 'back');
    const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
    const [gpsDenied, setGpsDenied] = useState(false);
    const [capturing, setCapturing] = useState(false);

    useEffect(() => {
        if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
    }, [permission, requestPermission]);

    // Pre-warm a fix so the "GPS locked" chip is honest by shutter time; the
    // authoritative coordinates are still read AT the shutter.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const perm = await Location.requestForegroundPermissionsAsync();
                if (!perm.granted) {
                    if (!cancelled) setGpsDenied(true);
                    return;
                }
                const pos = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                });
                if (!cancelled) setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            } catch {
                if (!cancelled) setGpsDenied(true);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const onShutter = useCallback(async () => {
        if (!cameraRef.current || capturing) return;
        setCapturing(true);
        try {
            // Fresh fix at the shutter — fall back to the pre-warmed one if the
            // radio is slow, so the moment isn't lost to a spinner.
            let coords = gps;
            try {
                const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
                coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            } catch {
                // keep pre-warmed fix
            }
            if (!coords) {
                setGpsDenied(true);
                setCapturing(false);
                return;
            }
            const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
            if (!photo?.uri) throw new Error('Capture failed');
            router.replace({
                pathname: '/summer/result',
                params: {
                    taskId: params.taskId,
                    title: params.title,
                    maxPoints: params.maxPoints,
                    attempt: params.attempt,
                    redosLeft: params.redosLeft,
                    kind: params.kind,
                    uri: photo.uri,
                    lat: String(coords.lat),
                    lng: String(coords.lng),
                    capturedAt: new Date().toISOString(),
                },
            });
        } catch {
            setCapturing(false);
        }
    }, [capturing, gps, params, router]);

    if (permission && !permission.granted) {
        return (
            <Shell onBack={() => safeGoBack('/summer')}>
                <Text style={styles.noteEmoji}>📷</Text>
                <Text style={styles.noteTitle}>{t('Camera access needed')}</Text>
                <Text style={styles.noteText}>
                    {t('Challenge proofs can only be taken live, in the app. Allow camera access in Settings to play.')}
                </Text>
            </Shell>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <View style={styles.viewfinderWrap}>
                <CameraView ref={cameraRef} style={styles.viewfinder} facing={facing} />
                <View style={styles.vfOverlay} pointerEvents="box-none">
                    <View style={styles.vfTop}>
                        <View style={styles.taskChip}>
                            <Text style={styles.taskChipText} numberOfLines={1}>
                                {params.kind === 'selfie' ? '🤳 ' : '📸 '}{params.title} · {params.maxPoints} pts
                            </Text>
                        </View>
                    </View>
                    <View style={styles.vfBottom}>
                        <View style={[styles.stateChip, gps ? styles.stateChipOk : null]}>
                            <Text style={gps ? styles.stateChipOkText : styles.stateChipText}>
                                {gps ? t('📍 GPS locked') : gpsDenied ? t('📍 Location needed — enable in Settings') : t('📍 Locking GPS…')}
                            </Text>
                        </View>
                        {isSelfie ? (
                            <View style={styles.stateChip}>
                                <Text style={styles.stateChipText}>{t('Front camera required')}</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
            </View>

            <View style={styles.camRow}>
                <Pressable onPress={() => safeGoBack('/summer')} style={styles.camSide} accessibilityLabel={t('Cancel')}>
                    <Text style={styles.camSideGlyph}>✕</Text>
                </Pressable>
                <Pressable
                    onPress={onShutter}
                    disabled={!gps || capturing}
                    style={[styles.shutter, (!gps || capturing) && styles.shutterDisabled]}
                    accessibilityLabel={t('Take photo')}
                >
                    <View style={styles.shutterInner} />
                </Pressable>
                {isSelfie ? (
                    <View style={[styles.camSide, styles.camSideDisabled]}>
                        <Text style={styles.camSideGlyph}>⟳</Text>
                    </View>
                ) : (
                    <Pressable
                        onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
                        style={styles.camSide}
                        accessibilityLabel={t('Flip camera')}
                    >
                        <Text style={styles.camSideGlyph}>⟳</Text>
                    </Pressable>
                )}
            </View>
            <Text style={styles.galleryMeta}>{t('Gallery uploads are disabled during challenges')}</Text>
        </SafeAreaView>
    );
}

// ── Fallback shell ──────────────────────────────────────────────────────────

function Shell({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <View style={styles.headerRow}>
                <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                    <Text style={styles.backGlyph}>‹</Text>
                </Pressable>
                <View style={{ width: 34 }} />
            </View>
            <View style={styles.noteWrap}>{children}</View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen, paddingHorizontal: 14 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    noteWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 8 },
    noteEmoji: { fontSize: 36 },
    noteTitle: { color: text.primary, fontSize: 16, fontWeight: '700', textAlign: 'center' },
    noteText: { color: text.secondary, fontSize: 13, lineHeight: 19, textAlign: 'center' },

    viewfinderWrap: {
        flex: 1, marginTop: 10, borderRadius: 18, overflow: 'hidden',
        borderWidth: 1, borderColor: border.hairline, backgroundColor: '#0d1626',
    },
    viewfinder: { flex: 1 },
    vfOverlay: { ...StyleSheet.absoluteFillObject, padding: 12, justifyContent: 'space-between' },
    vfTop: { flexDirection: 'row' },
    vfBottom: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    taskChip: {
        backgroundColor: 'rgba(7,13,24,0.72)', borderRadius: 999, paddingHorizontal: 10,
        paddingVertical: 5, borderWidth: 1, borderColor: border.hairline, maxWidth: '100%',
    },
    taskChipText: { color: text.primary, fontSize: 11, fontWeight: '600' },
    stateChip: {
        backgroundColor: 'rgba(7,13,24,0.72)', borderRadius: 999, paddingHorizontal: 10,
        paddingVertical: 5, borderWidth: 1, borderColor: border.hairline,
    },
    stateChipOk: { backgroundColor: 'rgba(7,20,16,0.8)', borderColor: border.accentStrong },
    stateChipText: { color: text.secondary, fontSize: 10.5, fontWeight: '600' },
    stateChipOkText: { color: accent.light, fontSize: 10.5, fontWeight: '600' },

    camRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26, marginTop: 14 },
    camSide: {
        width: 40, height: 40, borderRadius: 20, backgroundColor: surface.subtle,
        borderWidth: 1, borderColor: border.hairline, alignItems: 'center', justifyContent: 'center',
    },
    camSideDisabled: { opacity: 0.35 },
    camSideGlyph: { color: text.secondary, fontSize: 16 },
    shutter: {
        width: 62, height: 62, borderRadius: 31, borderWidth: 4, borderColor: 'rgba(242,240,234,0.9)',
        backgroundColor: 'rgba(242,240,234,0.14)', alignItems: 'center', justifyContent: 'center',
    },
    shutterDisabled: { opacity: 0.4 },
    shutterInner: { width: 44, height: 44, borderRadius: 22, backgroundColor: text.primary },
    galleryMeta: { color: text.weekday, fontSize: 10, textAlign: 'center', marginTop: 10, marginBottom: 6 },
});


export default function SummerCameraScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerCameraScreenInner />;
}
