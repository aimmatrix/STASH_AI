// components/StashCamera.tsx
//
// The in-app camera. One full-bleed viewfinder behind every place the app
// takes a picture — receipts, bank statements, chore proofs — so capture never
// hands the user to the OS camera sheet and back.
//
// Before this, four surfaces did four different things: split-bill and Atlas
// launched ImagePicker.launchCameraAsync (system sheet, one shot, no framing
// help), chore proofs were library-only with no camera at all, and
// app/summer/camera.tsx had the only real in-app camera. Summer keeps its own
// screen — its GPS lock and no-gallery rule are anti-cheat, not chrome.
//
// expo-camera is a native module, so it is require()d lazily behind the same
// guard summer/camera.tsx uses: a dev client built before the module landed
// shows a card instead of crashing on import.
//
// Framing brackets here are STATIC guides. Edge detection and auto-capture
// need native vision work (expo-camera exposes no rectangle detection), so the
// shutter is manual and nothing pretends the frame is locked.

import { LinearGradient } from 'expo-linear-gradient';
import {
    Camera as CameraIcon,
    CameraOff,
    Check,
    Image as ImageIcon,
    Plus,
    RotateCcw,
    X,
    Zap,
    ZapOff,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from './Pressable';
import { Text } from './Text';
import { accent, border, surface, text } from '../constants/designTokens';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { deletePickerCacheCopies } from '../lib/pickerCache';

const t = translateUiString;

// ─── Public API ──────────────────────────────────────────────────────────────

export interface CapturedShot {
    uri: string;
    width?: number;
    height?: number;
}

export type StashCameraMode = 'receipt' | 'statement' | 'proof';

export interface StashCameraRequest {
    mode: StashCameraMode;
    /** Text in the top chip — "Receipt", "Statement", or the chore's title. */
    subject: string;
    /** Coach line inside the frame. Falls back to a per-mode default. */
    hint?: string;
    /** Cap on shots. 1 means single-shot, which adds the confirm step. */
    maxShots?: number;
    /** Offer the photo library from inside the camera. */
    allowLibrary?: boolean;
    /** Which camera opens first. */
    facing?: 'back' | 'front';
    /** Heading on the confirm step. Falls back to a per-mode default. */
    confirmTitle?: string;
    /** Line under the confirm step's heading (single-shot only). */
    confirmNote?: string;
    /** Footnote under the shutter row. */
    footnote?: string;
}

export interface StashCameraProps extends StashCameraRequest {
    onDone: (shots: CapturedShot[]) => void;
    onCancel: () => void;
}

const DEFAULT_HINT: Record<StashCameraMode, string> = {
    receipt: 'Fit the whole receipt in the frame',
    statement: 'Fit the transaction list in the frame',
    proof: 'Show the finished job — one photo is enough',
};

// A proof is going to someone for a decision; a receipt is going to the
// scanner. Asking "Send this for approval?" about a receipt reads as nonsense,
// so the confirm step says what actually happens next in each mode.
const DEFAULT_CONFIRM_TITLE: Record<StashCameraMode, string> = {
    receipt: 'Use this photo?',
    statement: 'Use this photo?',
    proof: 'Send this for approval?',
};

const CONFIRM_ACTION: Record<StashCameraMode, string> = {
    receipt: 'Use this photo',
    statement: 'Use this photo',
    proof: 'Send photo',
};

// Why the camera matters differs by mode, and so does the way out of a refusal:
// a receipt can come from the library, a proof cannot — it has to be shot now,
// or it is not proof of anything.
const NO_ACCESS_BODY: Record<StashCameraMode, string> = {
    receipt: 'Stash reads receipts on the spot so you never have to leave the app. Turn the camera on in Settings, or pick a photo you already have.',
    statement: 'Stash reads statements on the spot so you never have to leave the app. Turn the camera on in Settings, or pick a photo you already have.',
    proof: 'Proof has to be taken here and now, so the photo shows the job you just finished. Turn the camera on in Settings to send it.',
};

// ─── Lazy native-module loaders ──────────────────────────────────────────────

type CameraModule = typeof import('expo-camera');
function loadCamera(): CameraModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-camera') as CameraModule;
    } catch {
        return null;
    }
}

type ImagePickerModule = typeof import('expo-image-picker');
function loadImagePicker(): ImagePickerModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-image-picker') as ImagePickerModule;
    } catch {
        return null;
    }
}

/**
 * The library escape hatch, shared by the live camera and the two dead-end
 * notices (no permission, module missing) so none of them strands the user.
 * Returns [] on cancel, denial, or a picker this build doesn't have.
 */
async function pickFromLibrary(limit: number): Promise<CapturedShot[]> {
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) return [];
    try {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return [];
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.7,
            allowsMultipleSelection: limit > 1,
            selectionLimit: limit,
        });
        if (result.canceled || !result.assets?.length) return [];
        // Copies past the limit are never used: delete them now.
        void deletePickerCacheCopies(result.assets.slice(limit).map((a) => a.uri));
        return result.assets
            .slice(0, limit)
            .map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
    } catch {
        return [];
    }
}

// ─── Entry point ─────────────────────────────────────────────────────────────

export function StashCamera(props: StashCameraProps) {
    // Resolved once per mount: the module either exists in this build or it
    // doesn't, and re-requiring on every render buys nothing.
    const cameraModule = useMemo(() => loadCamera(), []);

    return (
        <Modal
            visible
            animationType="slide"
            presentationStyle="fullScreen"
            statusBarTranslucent
            onRequestClose={props.onCancel}
        >
            {cameraModule ? (
                <LiveCamera module={cameraModule} {...props} />
            ) : (
                <MissingModuleNotice
                    allowLibrary={props.allowLibrary ?? true}
                    maxShots={props.maxShots ?? 1}
                    onDone={props.onDone}
                    onCancel={props.onCancel}
                />
            )}
        </Modal>
    );
}

// ─── Live camera ─────────────────────────────────────────────────────────────

function LiveCamera({ module: cam, ...props }: StashCameraProps & { module: CameraModule }) {
    const {
        mode,
        subject,
        hint,
        maxShots = 1,
        allowLibrary = true,
        facing: initialFacing = 'back',
        confirmTitle,
        confirmNote,
        footnote,
        onDone,
        onCancel,
    } = props;

    const { CameraView, useCameraPermissions } = cam;
    const [permission, requestPermission] = useCameraPermissions();
    const cameraRef = useRef<InstanceType<typeof CameraView> | null>(null);
    const insets = useSafeAreaInsets();

    const [facing, setFacing] = useState<'back' | 'front'>(initialFacing);
    const [flashOn, setFlashOn] = useState(false);
    const [shots, setShots] = useState<CapturedShot[]>([]);
    const [capturing, setCapturing] = useState(false);
    // Single-shot modes review the picture before it leaves the camera.
    const [confirming, setConfirming] = useState<CapturedShot | null>(null);

    const singleShot = maxShots <= 1;
    const atLimit = shots.length >= maxShots;

    // Every photo and library copy this camera holds that the caller has not
    // been handed. They sit in the app's cache, and the scan screens promise a
    // photo is never kept, so one that is removed, retaken, cancelled or
    // dropped past the page limit is deleted here. What the caller receives
    // is the caller's to delete.
    const held = useRef<Set<string>>(new Set());
    const delivered = useRef(false);
    const hold = useCallback((list: readonly CapturedShot[]) => {
        for (const shot of list) held.current.add(shot.uri);
    }, []);
    const discard = useCallback((list: readonly CapturedShot[]) => {
        const uris = list.map((shot) => shot.uri);
        for (const uri of uris) held.current.delete(uri);
        void deletePickerCacheCopies(uris);
    }, []);
    const deliver = useCallback((list: CapturedShot[]) => {
        delivered.current = true;
        const kept = new Set(list.map((shot) => shot.uri));
        void deletePickerCacheCopies([...held.current].filter((uri) => !kept.has(uri)));
        held.current.clear();
        onDone(list);
    }, [onDone]);
    const cancel = useCallback(() => {
        const uris = [...held.current];
        held.current.clear();
        void deletePickerCacheCopies(uris);
        onCancel();
    }, [onCancel]);
    // Closed any other way (the modal's back gesture, the screen unmounting).
    useEffect(() => () => {
        if (!delivered.current) void deletePickerCacheCopies([...held.current]);
    }, []);

    useEffect(() => {
        if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
    }, [permission, requestPermission]);

    const handleShutter = useCallback(async () => {
        if (!cameraRef.current || capturing || atLimit) return;
        setCapturing(true);
        try {
            const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
            if (!photo?.uri) return;
            const shot: CapturedShot = { uri: photo.uri, width: photo.width, height: photo.height };
            hold([shot]);
            if (singleShot) {
                setConfirming(shot);
            } else {
                setShots((prev) => [...prev, shot]);
            }
        } catch {
            // A failed frame is not worth an alert — the viewfinder is still
            // live and the next tap usually works.
        } finally {
            setCapturing(false);
        }
    }, [atLimit, capturing, hold, singleShot]);

    const handleLibrary = useCallback(async () => {
        const remaining = Math.max(1, maxShots - shots.length);
        const picked = await pickFromLibrary(remaining);
        if (!picked.length) return;
        hold(picked);
        if (singleShot) {
            if (confirming) discard([confirming]);
            setConfirming(picked[0]);
            discard(picked.slice(1));
        } else {
            const next = [...shots, ...picked];
            setShots(next.slice(0, maxShots));
            discard(next.slice(maxShots));
        }
    }, [confirming, discard, hold, maxShots, shots, singleShot]);

    const removeShot = useCallback((index: number) => {
        const removed = shots[index];
        if (removed) discard([removed]);
        setShots((prev) => prev.filter((_, i) => i !== index));
    }, [discard, shots]);

    // ── No camera permission ─────────────────────────────────────────────────
    // Covers the not-yet-asked case too: the effect above puts the OS dialog up
    // over this notice and a grant re-renders straight into the viewfinder,
    // which beats staring at a black frame while the dialog is open.
    //
    // The library here resolves the caller directly rather than going through
    // handleLibrary — that one feeds the framing UI, which isn't on screen.
    if (permission && !permission.granted) {
        return (
            <NoAccessNotice
                mode={mode}
                allowLibrary={allowLibrary}
                onLibrary={async () => {
                    const picked = await pickFromLibrary(Math.max(1, maxShots));
                    if (picked.length) deliver(picked);
                }}
                onCancel={cancel}
                footnote={footnote}
            />
        );
    }

    // ── Confirm step (single-shot) ───────────────────────────────────────────
    if (confirming) {
        return (
            <View style={styles.screen} testID="stash-camera-confirm">
                <Image source={{ uri: confirming.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={styles.confirmScrim} />
                <TopBar
                    insetTop={insets.top}
                    label={subject}
                    onCancel={cancel}
                    flashOn={flashOn}
                    onToggleFlash={null}
                />
                <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 18) }]}>
                    <View style={styles.panel}>
                        <Text style={styles.panelTitle}>
                            {confirmTitle ?? t(DEFAULT_CONFIRM_TITLE[mode])}
                        </Text>
                        {confirmNote ? <Text style={styles.panelBody}>{confirmNote}</Text> : null}
                        <Pressable
                            style={styles.btnPrimary}
                            onPress={() => deliver([confirming])}
                            accessibilityRole="button"
                            accessibilityLabel={t(CONFIRM_ACTION[mode])}
                            testID="stash-camera-use"
                        >
                            <Check size={18} color={accent.onAccent} strokeWidth={2.4} />
                            <Text style={styles.btnPrimaryText}>{t(CONFIRM_ACTION[mode])}</Text>
                        </Pressable>
                        <Pressable
                            style={styles.btnGhost}
                            onPress={() => {
                                discard([confirming]);
                                setConfirming(null);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={t('Retake')}
                            testID="stash-camera-retake"
                        >
                            <RotateCcw size={17} color="#e7eaf0" />
                            <Text style={styles.btnGhostText}>{t('Retake')}</Text>
                        </Pressable>
                    </View>
                    {footnote ? <Text style={styles.meta}>{footnote}</Text> : null}
                </View>
            </View>
        );
    }

    // ── Framing ──────────────────────────────────────────────────────────────
    // One template, not a translated fragment glued between two values — "page"
    // does not sit in the same place in every language.
    const chipLabel = singleShot
        ? subject
        : fillTokens(t('{subject} · page {n}'), {
            '{subject}': subject,
            '{n}': String(shots.length + 1),
        });

    return (
        <View style={styles.screen} testID="stash-camera">
            <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                facing={facing}
                flash={flashOn ? 'on' : 'off'}
            />

            <LinearGradient
                colors={['rgba(4,8,14,0.72)', 'rgba(4,8,14,0)']}
                style={[styles.scrimTop, { height: insets.top + 120 }]}
                pointerEvents="none"
            />
            <LinearGradient
                colors={['rgba(4,8,14,0)', 'rgba(4,8,14,0.44)', 'rgba(4,8,14,0.88)']}
                style={styles.scrimBottom}
                pointerEvents="none"
            />

            <FramingBrackets top={insets.top + 56} bottom={singleShot ? 236 : 268} />

            <TopBar
                insetTop={insets.top}
                label={chipLabel}
                onCancel={cancel}
                flashOn={flashOn}
                onToggleFlash={() => setFlashOn((f) => !f)}
            />

            <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 18) }]}>
                <View style={styles.coachRow}>
                    <View style={styles.coach}>
                        <Text style={styles.coachText}>{hint ?? t(DEFAULT_HINT[mode])}</Text>
                    </View>
                </View>

                {!singleShot && shots.length > 0 ? (
                    <PageStrip shots={shots} onRemove={removeShot} atLimit={atLimit} />
                ) : null}

                <View style={styles.camRow}>
                    {allowLibrary ? (
                        <Pressable
                            // At the page limit this is inert rather than gone:
                            // in a multi-page run it is also the page counter,
                            // and a pick here would be silently trimmed away.
                            style={[styles.sideBtn, atLimit && styles.sideBtnOff]}
                            onPress={atLimit ? undefined : handleLibrary}
                            disabled={atLimit}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={t('Choose from library')}
                            testID="stash-camera-library"
                        >
                            {shots.length > 0 ? (
                                <>
                                    <Image source={{ uri: shots[shots.length - 1].uri }} style={styles.sideThumb} />
                                    <View style={styles.countBadge}>
                                        <Text style={styles.countBadgeText}>{String(shots.length)}</Text>
                                    </View>
                                </>
                            ) : (
                                <ImageIcon size={19} color="#e7eaf0" />
                            )}
                        </Pressable>
                    ) : (
                        <View style={styles.sideSpacer} />
                    )}

                    <Pressable
                        onPress={handleShutter}
                        disabled={capturing || atLimit}
                        style={[styles.shutter, (capturing || atLimit) && styles.shutterOff]}
                        accessibilityRole="button"
                        accessibilityLabel={t('Take photo')}
                        testID="stash-camera-shutter"
                    >
                        {capturing ? (
                            <ActivityIndicator size="small" color={text.primary} />
                        ) : (
                            <View style={styles.shutterInner} />
                        )}
                    </Pressable>

                    {!singleShot && shots.length > 0 ? (
                        <Pressable
                            style={styles.doneBtn}
                            onPress={() => deliver(shots)}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={t('Done')}
                            testID="stash-camera-done"
                        >
                            <Check size={24} color={accent.onAccent} strokeWidth={2.6} />
                        </Pressable>
                    ) : (
                        <Pressable
                            style={styles.sideBtn}
                            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={t('Flip camera')}
                            testID="stash-camera-flip"
                        >
                            <RotateCcw size={18} color="#e7eaf0" />
                        </Pressable>
                    )}
                </View>

                <Text style={styles.meta}>
                    {footnote
                        ? footnote
                        : atLimit
                            ? t('That is the most pages one scan can take')
                            : singleShot
                                ? ''
                                : t('Keep shooting — every page lands in one scan')}
                </Text>
            </View>
        </View>
    );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

function TopBar({
    insetTop,
    label,
    onCancel,
    flashOn,
    onToggleFlash,
}: {
    insetTop: number;
    label: string;
    onCancel: () => void;
    flashOn: boolean;
    onToggleFlash: (() => void) | null;
}) {
    return (
        <View style={[styles.topBar, { top: Math.max(insetTop, 20) + 6 }]}>
            <Pressable
                style={styles.glassBtn}
                onPress={onCancel}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('Close camera')}
                testID="stash-camera-close"
            >
                <X size={17} color={text.primary} strokeWidth={2.2} />
            </Pressable>

            <View style={styles.chip}>
                <Text style={styles.chipText} numberOfLines={1}>{label}</Text>
            </View>

            {onToggleFlash ? (
                <Pressable
                    style={styles.glassBtn}
                    onPress={onToggleFlash}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={flashOn ? t('Turn flash off') : t('Turn flash on')}
                    testID="stash-camera-flash"
                >
                    {flashOn ? <Zap size={17} color={accent.light} /> : <ZapOff size={17} color={text.primary} />}
                </Pressable>
            ) : (
                <View style={styles.glassSpacer} />
            )}
        </View>
    );
}

function FramingBrackets({ top, bottom }: { top: number; bottom: number }) {
    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={[styles.bk, styles.bkTL, { top }]} />
            <View style={[styles.bk, styles.bkTR, { top }]} />
            <View style={[styles.bk, styles.bkBL, { bottom }]} />
            <View style={[styles.bk, styles.bkBR, { bottom }]} />
        </View>
    );
}

function PageStrip({
    shots,
    onRemove,
    atLimit,
}: {
    shots: CapturedShot[];
    onRemove: (index: number) => void;
    atLimit: boolean;
}) {
    return (
        <View style={styles.strip}>
            {shots.map((shot, i) => (
                <View key={`${shot.uri}-${i}`} style={styles.pageThumb}>
                    <Image source={{ uri: shot.uri }} style={styles.pageThumbImg} />
                    <Pressable
                        style={styles.pageX}
                        onPress={() => onRemove(i)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={t('Remove this page')}
                        testID={`stash-camera-remove-${i}`}
                    >
                        <X size={11} color={text.secondary} strokeWidth={2.8} />
                    </Pressable>
                </View>
            ))}
            {!atLimit ? (
                <View style={styles.pageAdd}>
                    <Plus size={17} color="#a8b4c6" />
                </View>
            ) : null}
        </View>
    );
}

function NoAccessNotice({
    mode,
    allowLibrary,
    onLibrary,
    onCancel,
    footnote,
}: {
    mode: StashCameraMode;
    allowLibrary: boolean;
    onLibrary: () => void;
    onCancel: () => void;
    footnote?: string;
}) {
    const insets = useSafeAreaInsets();
    return (
        <View style={[styles.screen, styles.noticeScreen]} testID="stash-camera-no-access">
            <TopBar
                insetTop={insets.top}
                label={t('Camera off')}
                onCancel={onCancel}
                flashOn={false}
                onToggleFlash={null}
            />
            <View style={styles.noticeWrap}>
                <View style={styles.heroRing}>
                    <CameraOff size={34} color={accent.light} strokeWidth={1.7} />
                </View>
                <Text style={styles.noticeTitle}>{t('Camera access needed')}</Text>
                <Text style={styles.noticeBody}>{t(NO_ACCESS_BODY[mode])}</Text>
            </View>
            <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 18) }]}>
                <Pressable
                    style={styles.btnPrimary}
                    onPress={() => void Linking.openSettings()}
                    accessibilityRole="button"
                    accessibilityLabel={t('Open Settings')}
                >
                    <Text style={styles.btnPrimaryText}>{t('Open Settings')}</Text>
                </Pressable>
                {allowLibrary ? (
                    <Pressable
                        style={styles.btnGhost}
                        onPress={onLibrary}
                        accessibilityRole="button"
                        accessibilityLabel={t('Choose from library')}
                    >
                        <ImageIcon size={17} color="#e7eaf0" />
                        <Text style={styles.btnGhostText}>{t('Choose from library')}</Text>
                    </Pressable>
                ) : null}
                {footnote || !allowLibrary ? (
                    <Text style={styles.meta}>
                        {footnote ?? t('Proofs stay camera-only')}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

function MissingModuleNotice({
    allowLibrary,
    maxShots,
    onDone,
    onCancel,
}: {
    allowLibrary: boolean;
    maxShots: number;
    onDone: (shots: CapturedShot[]) => void;
    onCancel: () => void;
}) {
    const insets = useSafeAreaInsets();
    const handleLibrary = useCallback(async () => {
        const picked = await pickFromLibrary(Math.max(1, maxShots));
        if (picked.length) onDone(picked);
    }, [maxShots, onDone]);

    return (
        <View style={[styles.screen, styles.noticeScreen]} testID="stash-camera-missing-module">
            <TopBar
                insetTop={insets.top}
                label={t('Camera')}
                onCancel={onCancel}
                flashOn={false}
                onToggleFlash={null}
            />
            <View style={styles.noticeWrap}>
                <View style={styles.heroRing}>
                    <CameraIcon size={34} color={accent.light} strokeWidth={1.7} />
                </View>
                <Text style={styles.noticeTitle}>{t('Camera needs the latest app build')}</Text>
                <Text style={styles.noticeBody}>
                    {t('This version of the app was installed before the in-app camera was added. Update the app to take photos here.')}
                </Text>
            </View>
            <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 18) }]}>
                {allowLibrary ? (
                    <Pressable
                        style={styles.btnPrimary}
                        onPress={handleLibrary}
                        accessibilityRole="button"
                        accessibilityLabel={t('Choose from library')}
                    >
                        <ImageIcon size={18} color={accent.onAccent} />
                        <Text style={styles.btnPrimaryText}>{t('Choose from library')}</Text>
                    </Pressable>
                ) : null}
                <Pressable style={styles.btnGhost} onPress={onCancel} accessibilityRole="button">
                    <Text style={styles.btnGhostText}>{t('Close')}</Text>
                </Pressable>
            </View>
        </View>
    );
}

// ─── Imperative wrapper ──────────────────────────────────────────────────────

/**
 * Turns the camera into a one-liner at the call site:
 *
 *   const { open, cameraElement } = useStashCamera();
 *   const shots = await open({ mode: 'receipt', subject: 'Receipt', maxShots: 6 });
 *
 * Resolves [] when the user backs out, so callers keep the same
 * "empty means cancelled" contract the old ImagePicker helpers had.
 * `cameraElement` must be rendered somewhere in the screen's tree.
 */
export function useStashCamera() {
    const [request, setRequest] = useState<StashCameraRequest | null>(null);
    const resolverRef = useRef<((shots: CapturedShot[]) => void) | null>(null);

    const finish = useCallback((shots: CapturedShot[]) => {
        setRequest(null);
        const resolve = resolverRef.current;
        resolverRef.current = null;
        resolve?.(shots);
    }, []);

    const open = useCallback((req: StashCameraRequest): Promise<CapturedShot[]> => {
        // An open() while one is already up would strand the first promise
        // forever; resolve it as a cancel rather than leaking the await.
        resolverRef.current?.([]);
        resolverRef.current = null;
        return new Promise<CapturedShot[]>((resolve) => {
            resolverRef.current = resolve;
            setRequest(req);
        });
    }, []);

    // Unmounting mid-capture (sign-out, deep link) must not strand the caller.
    useEffect(() => () => {
        resolverRef.current?.([]);
        resolverRef.current = null;
    }, []);

    const cameraElement = request ? (
        <StashCamera {...request} onDone={finish} onCancel={() => finish([])} />
    ) : null;

    return { open, cameraElement };
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const GLASS_BG = 'rgba(7,13,24,0.55)';
const GLASS_BORDER = 'rgba(255,255,255,0.12)';

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#060a11' },
    noticeScreen: { backgroundColor: '#0a1018' },
    confirmScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(7,12,20,0.46)' },

    scrimTop: { position: 'absolute', top: 0, left: 0, right: 0 },
    scrimBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 300 },

    // ── Top bar ──────────────────────────────────────────────────────────────
    topBar: {
        position: 'absolute', left: 14, right: 14,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    },
    glassBtn: {
        width: 36, height: 36, borderRadius: 18, backgroundColor: GLASS_BG,
        borderWidth: 1, borderColor: GLASS_BORDER, alignItems: 'center', justifyContent: 'center',
    },
    glassSpacer: { width: 36, height: 36 },
    chip: {
        flexShrink: 1, backgroundColor: 'rgba(7,13,24,0.72)', borderWidth: 1,
        borderColor: border.hairline, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
    },
    chipText: { color: text.primary, fontSize: 11, lineHeight: 16, fontWeight: '600' },

    // ── Framing brackets ─────────────────────────────────────────────────────
    bk: { position: 'absolute', width: 26, height: 26, borderColor: 'rgba(242,240,234,0.55)' },
    bkTL: { left: 14, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 9 },
    bkTR: { right: 14, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 9 },
    bkBL: { left: 14, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 9 },
    bkBR: { right: 14, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 9 },

    // ── Bottom chrome ────────────────────────────────────────────────────────
    bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 22, gap: 12 },
    coachRow: { flexDirection: 'row', justifyContent: 'center' },
    coach: {
        backgroundColor: 'rgba(7,13,24,0.72)', borderWidth: 1, borderColor: border.hairline,
        borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7,
    },
    coachText: { color: text.primary, fontSize: 12, lineHeight: 16, fontWeight: '600' },

    strip: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pageThumb: {
        width: 52, height: 66, borderRadius: 8, overflow: 'visible',
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(7,13,24,0.5)',
    },
    pageThumbImg: { width: '100%', height: '100%', borderRadius: 7 },
    pageX: {
        position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10,
        backgroundColor: surface.card, borderWidth: 1, borderColor: 'rgba(148,163,184,0.16)',
        alignItems: 'center', justifyContent: 'center',
    },
    pageAdd: {
        width: 52, height: 66, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed',
        borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center',
    },

    camRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sideBtn: {
        width: 44, height: 44, borderRadius: 12, backgroundColor: GLASS_BG,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center', justifyContent: 'center',
    },
    sideBtnOff: { opacity: 0.4 },
    sideSpacer: { width: 44, height: 44 },
    sideThumb: { width: '100%', height: '100%', borderRadius: 11 },
    countBadge: {
        position: 'absolute', top: -5, right: -5, minWidth: 19, height: 19, borderRadius: 10,
        paddingHorizontal: 5, backgroundColor: accent.base, alignItems: 'center', justifyContent: 'center',
    },
    countBadgeText: { color: accent.onAccent, fontSize: 11, fontWeight: '800' },

    shutter: {
        width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: 'rgba(242,240,234,0.9)',
        backgroundColor: 'rgba(242,240,234,0.14)', alignItems: 'center', justifyContent: 'center',
    },
    shutterOff: { opacity: 0.4 },
    shutterInner: { width: 48, height: 48, borderRadius: 24, backgroundColor: text.primary },
    doneBtn: {
        width: 52, height: 52, borderRadius: 26, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },

    meta: { textAlign: 'center', color: '#8b98ab', fontSize: 11, lineHeight: 16, fontWeight: '500' },

    // ── Panels and notices ───────────────────────────────────────────────────
    panel: {
        backgroundColor: 'rgba(7,13,24,0.66)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
        borderRadius: 20, padding: 16, gap: 12,
    },
    panelTitle: { color: text.primary, fontSize: 19, lineHeight: 25, fontWeight: '700' },
    panelBody: { color: '#a8b4c6', fontSize: 13, lineHeight: 19 },

    btnPrimary: {
        height: 52, borderRadius: 14, backgroundColor: accent.base, flexDirection: 'row',
        alignItems: 'center', justifyContent: 'center', gap: 8,
    },
    btnPrimaryText: { color: accent.onAccent, fontSize: 16, fontWeight: '700' },
    btnGhost: {
        height: 48, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1,
        borderColor: GLASS_BORDER, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    },
    btnGhostText: { color: '#e7eaf0', fontSize: 15, fontWeight: '600' },

    noticeWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34, gap: 12 },
    heroRing: {
        width: 84, height: 84, borderRadius: 42, backgroundColor: accent.washStrong,
        borderWidth: 1, borderColor: border.accentStrong, alignItems: 'center', justifyContent: 'center',
        marginBottom: 6,
    },
    noticeTitle: { color: text.primary, fontSize: 22, lineHeight: 28, fontWeight: '700', textAlign: 'center' },
    noticeBody: { color: text.secondary, fontSize: 14, lineHeight: 21, textAlign: 'center' },
});

export default StashCamera;
