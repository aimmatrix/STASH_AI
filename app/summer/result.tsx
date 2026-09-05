// app/summer/result.tsx
//
// "Checking your shot" → confidence reveal, per the approved design. This
// screen owns the upload + verification round-trip: the scan beam sweeps
// while the photo uploads to summer-proofs and summer-submit verdicts it,
// then the score reveals with the four checks that make the AI's verdict
// legible. Under the confidence floor the claim button is replaced by a
// forced redo; hard-gate flags explain themselves and offer no redo path
// (those go to human review).
//
// Points are awarded SERVER-side at verification — the "Claim" button is an
// acknowledgement, not a write.

import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { ScanOverlay } from '../../components/summer/ScanOverlay';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';
import {
    CARD_EXPORT_HEIGHT,
    CARD_EXPORT_WIDTH,
    SummerPhotocard,
} from '../../components/summer/SummerPhotocard';
import { useCountUp } from '../../components/summer/SummerPointsRing';
import { accent, border, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { track } from '../../lib/analytics';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import {
    deleteSummerProof,
    submitSummerProof,
    uploadSummerProof,
    type SummerSubmitResponse,
} from '../../lib/summerChallenge';

const t = translateUiString;

interface ResultParams {
    taskId: string;
    title: string;
    kind: string;
    maxPoints: string;
    attempt: string;
    redosLeft: string;
    uri: string;
    lat: string;
    lng: string;
    capturedAt: string;
    [key: string]: string;
}

type Phase =
    | { name: 'checking' }
    | { name: 'verdict'; verdict: SummerSubmitResponse }
    | { name: 'share'; verdict: SummerSubmitResponse }
    | { name: 'error'; message: string };

function SummerResultScreenInner() {
    const router = useRouter();
    const params = useLocalSearchParams<ResultParams>();
    const [phase, setPhase] = useState<Phase>({ name: 'checking' });
    const ran = useRef(false);

    const run = useCallback(async () => {
        setPhase({ name: 'checking' });
        let uploadedPath: string | null = null;
        try {
            const attempt = Number(params.attempt) || 1;
            const { path } = await uploadSummerProof(params.taskId, params.uri, attempt);
            uploadedPath = path;
            const verdict = await submitSummerProof({
                taskId: params.taskId,
                photoPath: path,
                lat: Number(params.lat),
                lng: Number(params.lng),
                capturedAt: params.capturedAt,
            });
            setPhase({ name: 'verdict', verdict });
        } catch (e) {
            // The photo never became a recorded attempt — don't leave an orphan.
            if (uploadedPath) void deleteSummerProof(uploadedPath);
            setPhase({ name: 'error', message: e instanceof Error ? e.message : String(e) });
        }
    }, [params]);

    useEffect(() => {
        if (ran.current || !params.taskId || !params.uri) return;
        ran.current = true;
        void run();
    }, [run, params.taskId, params.uri]);

    if (!isSummerChallengeEnabled() || !params.taskId || !params.uri) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header onBack={() => safeGoBack('/summer')} title={t('Summer Challenge')} />
                <View style={styles.centerFill}>
                    <Text style={styles.subText}>{t('Nothing to check — open a challenge first.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    const maxPoints = Number(params.maxPoints) || 0;

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <Header
                onBack={() => safeGoBack('/summer')}
                title={
                    phase.name === 'checking'
                        ? t('Checking your shot')
                        : phase.name === 'share'
                            ? t('Nice one 🎉')
                            : t('Your score')
                }
            />

            {phase.name !== 'share' ? (
                <View style={styles.photoWrap}>
                    <Image source={{ uri: params.uri }} style={styles.photo} resizeMode="cover" />
                    {phase.name === 'checking' ? <ScanOverlay height={PHOTO_HEIGHT} /> : null}
                </View>
            ) : null}

            {phase.name === 'checking' ? (
                <ScanCaption kind={params.kind} />
            ) : phase.name === 'error' ? (
                <ErrorPane message={phase.message} onRetry={run} onClose={() => safeGoBack('/summer')} />
            ) : phase.name === 'share' ? (
                <SharePane
                    verdict={phase.verdict}
                    photoUri={params.uri}
                    title={params.title}
                    onDone={() => safeGoBack('/summer')}
                />
            ) : (
                <VerdictPane
                    verdict={phase.verdict}
                    maxPoints={maxPoints}
                    kind={params.kind}
                    onDone={() => safeGoBack('/summer')}
                    onClaim={() => setPhase({ name: 'share', verdict: phase.verdict })}
                    onRetake={() =>
                        router.replace({
                            pathname: '/summer/camera',
                            params: {
                                taskId: params.taskId,
                                title: params.title,
                                kind: params.kind,
                                maxPoints: params.maxPoints,
                                attempt: String((Number(params.attempt) || 1) + 1),
                                redosLeft: String(phase.verdict.redos_left ?? 0),
                            },
                        })
                    }
                />
            )}
        </SafeAreaView>
    );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

function Header({ onBack, title }: { onBack: () => void; title: string }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle}>{title}</Text>
            <View style={{ width: 34 }} />
        </View>
    );
}

const PHOTO_HEIGHT = 200;

/**
 * Cycles through the checks the server is running while the scan sweeps.
 * Reuses the already-translated check labels — the ellipsis is appended
 * outside t() so no new strings enter the i18n catalogue.
 */
function ScanCaption({ kind }: { kind: string }) {
    const reduceMotion = useReducedMotion();
    const labels = useMemo(() => {
        const base = [t('Scene match'), t('Location'), t('Original photo')];
        if (kind === 'selfie' || kind === 'squad_special') base.splice(1, 0, t('Live selfie'));
        return base;
    }, [kind]);
    const [index, setIndex] = useState(0);
    const fade = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        if (reduceMotion) return;
        const id = setInterval(() => {
            Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
                setIndex((v) => (v + 1) % labels.length);
                Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
            });
        }, 1300);
        return () => clearInterval(id);
    }, [labels.length, fade, reduceMotion]);

    if (reduceMotion) {
        return <Text style={styles.checkingMeta}>{t('Scene · selfie · location · originality')}</Text>;
    }
    return (
        <Animated.View style={{ opacity: fade }}>
            <Text style={styles.checkingMeta}>{labels[index]}…</Text>
        </Animated.View>
    );
}

function VerdictPane({
    verdict, maxPoints, kind, onDone, onClaim, onRetake,
}: {
    verdict: SummerSubmitResponse;
    maxPoints: number;
    kind: string;
    onDone: () => void;
    onClaim: () => void;
    onRetake: () => void;
}) {
    const c = verdict.checks;
    const flagged = verdict.status === 'flagged';
    const redosLeft = verdict.redos_left ?? 0;
    const canRetake = !flagged && verdict.status !== 'approved' && redosLeft > 0;
    const improveRetake = verdict.status === 'approved' && redosLeft > 0;

    const reduceMotion = useReducedMotion();
    // The allocation reveal: confidence lands first, then — once the check
    // rows have staggered in — the points it buys count up under them.
    const confidence = useCountUp(verdict.confidence, 700);
    const points = useCountUp(verdict.points, 900);

    // Calc line waits for the check rows; its points pop as they finish.
    const calc = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
    useEffect(() => {
        if (reduceMotion) return;
        const anim = Animated.timing(calc, {
            toValue: 1,
            duration: 420,
            delay: 560,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [calc, reduceMotion]);

    useEffect(() => {
        if (verdict.status === 'approved') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
    }, [verdict.status]);

    return (
        <View style={styles.fill}>
            <View style={styles.confRow}>
                <Text style={styles.confBig}>{confidence}%</Text>
                <Text style={styles.confLabel}>{t('confidence')}</Text>
            </View>

            <View style={styles.card}>
                <CheckRow ok={c.scene_match >= 50} label={t('Scene match')} detail={`${c.scene_match}%`} first index={0} />
                {kind === 'selfie' || kind === 'squad_special' ? (
                    <CheckRow ok={c.selfie_present && c.people_count >= 1} label={t('Live selfie')} detail={c.selfie_present ? t('person in frame') : t('no person found')} index={1} />
                ) : null}
                <CheckRow
                    ok={c.gps === 'ok' || c.gps === 'no_target'}
                    label={t('Location')}
                    detail={c.gps === 'no_target' ? t('recorded at capture') : c.gps === 'ok' ? t('inside radius') : c.gps === 'missing' ? t('missing') : t('outside radius')}
                    index={2}
                />
                <CheckRow ok={!c.screen_recapture} label={t('Original photo')} detail={c.screen_recapture ? t('screen re-capture suspected') : t('no screen re-capture')} index={3} />
            </View>

            {verdict.status === 'approved' ? (
                <Animated.View
                    style={{
                        opacity: calc,
                        transform: [{ scale: calc.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.92, 1.06, 1] }) }],
                    }}
                >
                    <Text style={styles.calcLine}>
                        {verdict.confidence}% × {maxPoints} pts → <Text style={styles.calcPts}>{points} pts</Text>
                        {verdict.points_awarded < verdict.points ? `  (${t('counted')}: ${verdict.points_awarded})` : ''}
                    </Text>
                </Animated.View>
            ) : flagged ? (
                <Text style={styles.flaggedLine}>
                    {t('This shot needs a human look — points are on hold while we review it.')}
                </Text>
            ) : (
                <Text style={styles.flaggedLine}>
                    {t('Below the confidence floor — this one needs a redo.')}
                </Text>
            )}

            <View style={styles.flexSpacer} />

            {verdict.status === 'approved' ? (
                <Pressable onPress={onClaim} style={styles.btnFill}>
                    <Text style={styles.btnFillLabel}>{t('Claim')} {verdict.points_awarded} pts</Text>
                </Pressable>
            ) : (
                <Pressable onPress={canRetake ? onRetake : onDone} style={styles.btnFill}>
                    <Text style={styles.btnFillLabel}>
                        {canRetake ? t('Retake now') : t('Back to today')}
                    </Text>
                </Pressable>
            )}
            {(canRetake || improveRetake) ? (
                <Pressable onPress={canRetake ? onDone : onRetake} style={styles.btnGhost}>
                    <Text style={styles.btnGhostLabel}>
                        {canRetake
                            ? t('Later')
                            : `${t('Retake')} · ${redosLeft} ${t('of 3 daily redos left')}`}
                    </Text>
                </Pressable>
            ) : null}
        </View>
    );
}

// ── Photocard share (design screen 9: "Nice one 🎉") ────────────────────────
//
// Shown after every approved claim. The card is what gets captured — the
// wrapper View is the captureRef node (collapsable={false} keeps it a real
// native view). Gold edition is the weekly-winner flow, not this screen.

function SharePane({
    verdict, photoUri, title, onDone,
}: {
    verdict: SummerSubmitResponse;
    photoUri: string;
    title: string;
    onDone: () => void;
}) {
    const cardRef = useRef<View | null>(null);
    // Synchronous latch alongside state (ShareProfileSheet idiom): state
    // commits after the frame, so two quick taps would both pass a state guard.
    const shareBusy = useRef(false);
    const [capturing, setCapturing] = useState(false);
    const points = verdict.points_awarded > 0 ? verdict.points_awarded : verdict.points;

    const onShare = useCallback(async () => {
        if (shareBusy.current || !cardRef.current) return;
        shareBusy.current = true;
        setCapturing(true);
        try {
            const uri = await captureRef(cardRef.current, {
                format: 'png',
                quality: 1,
                width: CARD_EXPORT_WIDTH,
                height: CARD_EXPORT_HEIGHT,
                result: 'tmpfile',
            });
            const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
            await Sharing.shareAsync(fileUri, { mimeType: 'image/png', UTI: 'public.png' });
            track('summer_photocard_shared', { points, confidence: verdict.confidence });
        } catch {
            // A dismissed share sheet rejects here too — indistinguishable from
            // a genuine failure, so stay silent (same call as ShareProfileSheet).
        } finally {
            shareBusy.current = false;
            setCapturing(false);
        }
    }, [points, verdict.confidence]);

    return (
        <View style={styles.fill}>
            <View style={styles.cardCenter}>
                <View ref={cardRef} collapsable={false}>
                    <SummerPhotocard
                        photoUri={photoUri}
                        points={points}
                        confidence={verdict.confidence}
                        title={title}
                    />
                </View>
            </View>
            <Text style={styles.shareMeta}>
                {t('Cards are generated for every approved challenge — weekly winners get a gold edition.')}
            </Text>
            <View style={styles.flexSpacer} />
            <Pressable onPress={() => void onShare()} disabled={capturing} style={[styles.btnFill, capturing && { opacity: 0.6 }]}>
                <Text style={styles.btnFillLabel}>{capturing ? t('Preparing…') : t('Share card')}</Text>
            </Pressable>
            <Pressable onPress={onDone} style={styles.btnGhost}>
                <Text style={styles.btnGhostLabel}>{t('Back to today')}</Text>
            </Pressable>
        </View>
    );
}

function CheckRow({
    ok, label, detail, first, index,
}: {
    ok: boolean; label: string; detail: string; first?: boolean; index: number;
}) {
    const reduceMotion = useReducedMotion();
    const enter = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

    useEffect(() => {
        if (reduceMotion) return;
        const anim = Animated.timing(enter, {
            toValue: 1,
            duration: 380,
            delay: 140 + index * 110,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [enter, reduceMotion, index]);

    // The tick overshoots slightly past full size before settling — the "stamp".
    const dotScale = enter.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.2, 1.15, 1] });

    return (
        <Animated.View
            style={[
                styles.checkRow,
                !first && styles.checkRowBorder,
                { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
            ]}
        >
            <Animated.View style={[styles.checkDot, !ok && styles.checkDotBad, { transform: [{ scale: dotScale }] }]}>
                <Text style={[styles.checkDotGlyph, !ok && styles.checkDotGlyphBad]}>{ok ? '✓' : '✕'}</Text>
            </Animated.View>
            <Text style={styles.checkLabel}>{label}</Text>
            <Text style={styles.checkDetail} numberOfLines={1}>{detail}</Text>
        </Animated.View>
    );
}

function ErrorPane({ message, onRetry, onClose }: { message: string; onRetry: () => void; onClose: () => void }) {
    return (
        <View style={styles.fill}>
            <View style={styles.errorBox}>
                <Text style={styles.errorText}>{message}</Text>
            </View>
            <View style={styles.flexSpacer} />
            <Pressable onPress={onRetry} style={styles.btnFill}>
                <Text style={styles.btnFillLabel}>{t('Try again')}</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.btnGhost}>
                <Text style={styles.btnGhostLabel}>{t('Back to today')}</Text>
            </Pressable>
        </View>
    );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen, paddingHorizontal: 18 },
    fill: { flex: 1 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    subText: { color: text.secondary, fontSize: 13 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },

    photoWrap: {
        height: PHOTO_HEIGHT, borderRadius: radius.control + 2, overflow: 'hidden',
        borderWidth: 1, borderColor: border.hairline, backgroundColor: '#0c1526',
    },
    photo: { width: '100%', height: '100%' },
    checkingMeta: { color: text.muted, fontSize: 11, textAlign: 'center', marginTop: 14 },

    confRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8, marginTop: 14 },
    confBig: { color: accent.light, fontFamily: moneyFont, fontSize: 42 },
    confLabel: { color: text.secondary, fontSize: 11, fontWeight: '600' },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingHorizontal: 12, paddingVertical: 4, marginTop: 10,
    },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
    checkRowBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    checkDot: {
        width: 16, height: 16, borderRadius: 8, backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    checkDotBad: { backgroundColor: 'rgba(239,68,68,0.15)' },
    checkDotGlyph: { color: accent.light, fontSize: 9, fontWeight: '700' },
    checkDotGlyphBad: { color: '#ef4444' },
    checkLabel: { color: text.primary, fontSize: 12, fontWeight: '600' },
    checkDetail: { color: text.secondary, fontSize: 11, marginLeft: 'auto', maxWidth: '50%' },

    cardCenter: { alignItems: 'center', marginTop: 4 },
    shareMeta: { color: text.muted, fontSize: 10.5, textAlign: 'center', marginTop: 12, lineHeight: 15 },

    calcLine: { color: text.secondary, fontFamily: moneyFont, fontSize: 12, textAlign: 'center', marginTop: 12 },
    calcPts: { color: accent.light, fontFamily: moneyFont, fontSize: 12 },
    flaggedLine: { color: text.secondary, fontSize: 12, textAlign: 'center', marginTop: 12, lineHeight: 17 },

    flexSpacer: { flex: 1, minHeight: 16 },
    btnFill: {
        height: 48, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    btnFillLabel: { color: accent.onAccent, fontSize: 15, fontWeight: '600' },
    btnGhost: {
        height: 44, borderRadius: radius.control, borderWidth: 1, borderColor: border.hairline,
        alignItems: 'center', justifyContent: 'center', marginTop: 9, marginBottom: 6,
    },
    btnGhostLabel: { color: text.secondary, fontSize: 13, fontWeight: '600' },

    errorBox: {
        marginTop: 14, borderRadius: radius.control, padding: 12,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
    },
    errorText: { color: '#ef4444', fontSize: 12, lineHeight: 17 },
});


export default function SummerResultScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerResultScreenInner />;
}
