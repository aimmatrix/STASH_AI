// components/onboarding/UsernameStep.tsx
//
// An OPTIONAL username step, right after a NEW account's plan saves and before
// the Pro offer. A username is PUBLIC: it is how friends find and add you
// (shown as @name), and is different from what Stash calls you. So the field
// starts empty and is never prefilled from an email, a nickname or a full name:
// a private name must not leak into a public handle. Suggestions appear only
// after "taken", and are built from what the user typed.
//
// The step finishes at once, without rendering, when there is nothing to ask:
// the account was already onboarded (planSaved false, same rule as OfferStep and
// ReminderStep) or it already has a username. The legacy username gate
// (UsernameGateHost, D17) is untouched: new accounts are after its cutoff.
//
// Availability is a debounced hint only (the server's set_username is
// authoritative: its unique index answers 'taken' even in a race). A result is
// applied only if it is still for the text in the field. The typed text is never
// cleared by any response. "Not now" always works, except while a save is in
// flight.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { text as textToken } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    checkUsernameAvailable,
    getCachedAvailability,
    isReservedUsername,
    setUsername as saveUsername,
    suggestUsernames,
    validateUsernameFormat,
} from '../../lib/username';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { FOOTER_BOTTOM, PlanButton } from './plan/ui/PlanFooter';
import { planStyles as p } from './plan/ui/planStyles';
import { useKeyboardUp } from './plan/ui/useKeyboardUp';

/** How long the field must rest before availability is asked. */
export const USERNAME_CHECK_DEBOUNCE_MS = 400;

export interface UsernameStepProps {
    /** savePlan's answer: false = the account was already onboarded. */
    planSaved: boolean;
    onFinish(): void;
    /** botOnboarding: Stash Bot and its line, above the heading. Undefined = no bot. */
    host?: React.ReactNode;
}

type Status =
    | { kind: 'idle' }
    | { kind: 'checking' }
    | { kind: 'available' }
    | { kind: 'taken' }
    | { kind: 'reserved' }
    | { kind: 'invalid' }
    | { kind: 'offline' };

const MSG_TAKEN = 'That one’s taken. Try another.';
const MSG_RESERVED = 'That name is reserved. Try another.';
const MSG_INVALID = 'Use 3–20 letters, numbers, underscores or full stops.';
const MSG_OFFLINE = 'Can’t check right now. You can still save, or add one later.';
const MSG_SAVE_FAILED = 'Couldn’t save. Check your connection and try again.';
const MSG_FREE = 'That one’s free.';
const MSG_HAS_ONE = 'You already have a username. You can change it later in Profile.';

function markStep(step: 'username' | 'username_skipped') {
    try { Analytics.onboardingStepCompleted(step); } catch { /* analytics never blocks sign-up */ }
}

function announce(message: string) {
    try { AccessibilityInfo.announceForAccessibility(translateUiString(message)); } catch { /* best-effort */ }
}

/** The same key the availability cache uses, so "latest" compares like with like. */
const keyOf = (input: string) => input.trim().toLowerCase();

export function UsernameStep({ planSaved, onFinish, host }: UsernameStepProps) {
    const { username, refreshProfile, user } = useAuth();
    const insets = useSafeAreaInsets();
    // Stash Bot steps aside while the keyboard is up, so the field and the line under it
    // stay above the buttons (sim check, 27 Oct 2026).
    const keyboardUp = useKeyboardUp();
    const userId = user?.id ?? 'anon';

    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;
    const finished = useRef(false);
    const finish = useCallback(() => {
        if (finished.current) return;
        finished.current = true;
        onFinishRef.current();
    }, []);

    const shouldAsk = planSaved && !username;
    // Nothing to ask: an existing account, or one that already has a username.
    // (After our own save refreshProfile sets username; `finished` already holds.)
    useEffect(() => {
        if (!shouldAsk) finish();
    }, [shouldAsk, finish]);

    const [value, setValue] = useState('');
    const [status, setStatus] = useState<Status>({ kind: 'idle' });
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    // State lags a same-frame double tap; the ref does not.
    const saving = useRef(false);
    // The value an availability answer must match to be applied.
    const latest = useRef('');

    const onChange = useCallback((next: string) => {
        setValue(next);
        setSaveError(null);
        setSuggestions([]);
    }, []);

    // Debounced availability hint. Never touches `value`.
    useEffect(() => {
        const trimmed = value.trim();
        latest.current = keyOf(trimmed);
        if (!trimmed) { setStatus({ kind: 'idle' }); return; }
        const format = validateUsernameFormat(trimmed);
        if (!format.ok) {
            // Too short is just "not finished typing"; anything else is wrong.
            setStatus(format.reason === 'too_short' ? { kind: 'idle' } : { kind: 'invalid' });
            return;
        }
        if (isReservedUsername(trimmed)) { setStatus({ kind: 'reserved' }); return; }
        const cached = getCachedAvailability(trimmed);
        if (cached) {
            setStatus(cached.available ? { kind: 'available' }
                : cached.reason === 'taken' ? { kind: 'taken' }
                : cached.reason === 'reserved' ? { kind: 'reserved' }
                : cached.reason === 'invalid' ? { kind: 'invalid' }
                : { kind: 'offline' });
            return;
        }
        setStatus({ kind: 'checking' });
        const candidate = trimmed;
        const timer = setTimeout(() => {
            checkUsernameAvailable(candidate).then((res) => {
                // Stale: the field moved on while this was in flight.
                if (latest.current !== keyOf(candidate)) return;
                if (res.available) setStatus({ kind: 'available' });
                else if (res.reason === 'taken') {
                    setStatus({ kind: 'taken' });
                    setSuggestions(suggestUsernames(candidate, userId));
                } else if (res.reason === 'reserved') setStatus({ kind: 'reserved' });
                else if (res.reason === 'invalid') setStatus({ kind: 'invalid' });
                else setStatus({ kind: 'offline' });
            }).catch(() => {
                if (latest.current === keyOf(candidate)) setStatus({ kind: 'offline' });
            });
        }, USERNAME_CHECK_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [value, userId]);

    const statusMessage: string | null = saveError
        ?? (status.kind === 'taken' ? MSG_TAKEN
            : status.kind === 'reserved' ? MSG_RESERVED
            : status.kind === 'invalid' ? MSG_INVALID
            : status.kind === 'offline' ? MSG_OFFLINE
            : status.kind === 'available' ? MSG_FREE
            : null);
    const isError = !!saveError || status.kind === 'taken' || status.kind === 'reserved' || status.kind === 'invalid';

    // Announce each new status line to a screen reader (also covers iOS, which
    // ignores accessibilityLiveRegion).
    const lastAnnounced = useRef<string | null>(null);
    useEffect(() => {
        if (statusMessage && statusMessage !== lastAnnounced.current) announce(statusMessage);
        lastAnnounced.current = statusMessage;
    }, [statusMessage]);

    const trimmed = value.trim();
    const formatOk = validateUsernameFormat(trimmed).ok;
    const canSave = formatOk && !isReservedUsername(trimmed)
        && status.kind !== 'taken' && status.kind !== 'reserved' && status.kind !== 'invalid';

    const onSave = useCallback(async () => {
        if (saving.current) return;
        const format = validateUsernameFormat(value);
        if (!format.ok) { if (value.trim()) setStatus({ kind: 'invalid' }); return; }
        if (isReservedUsername(format.value)) { setStatus({ kind: 'reserved' }); return; }
        if (status.kind === 'taken') return;
        saving.current = true;
        setBusy(true);
        setSaveError(null);
        let done = false;
        try {
            const res = await saveUsername(format.value);
            if (res.ok) {
                done = true;
            } else if (res.code === 'taken') {
                setStatus({ kind: 'taken' });
                setSuggestions(suggestUsernames(format.value, userId));
            } else if (res.code === 'reserved') {
                setStatus({ kind: 'reserved' });
            } else if (res.code === 'invalid') {
                setStatus({ kind: 'invalid' });
            } else if (res.code === 'cooldown') {
                // Should not happen for a first username. Treat as already set.
                done = true;
                announce(MSG_HAS_ONE);
            } else {
                setSaveError(MSG_SAVE_FAILED);
            }
        } catch {
            setSaveError(MSG_SAVE_FAILED);
        } finally {
            saving.current = false;
            setBusy(false);
        }
        if (done) {
            try { await refreshProfile(); } catch { /* the profile re-reads on its own */ }
            markStep('username');
            finish();
        }
    }, [value, status.kind, userId, refreshProfile, finish]);

    const onNotNow = useCallback(() => {
        if (saving.current) return;
        markStep('username_skipped');
        finish();
    }, [finish]);

    if (!shouldAsk) return null;

    return (
        <KeyboardAvoidingView
            style={p.screen}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                style={p.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {keyboardUp ? null : host}
                <View style={p.stack10}>
                    <Text style={p.h1}>Pick a username</Text>
                    <Text style={p.body16}>Friends find and add you with it. Everyone can see it.</Text>
                </View>

                <View style={[p.field, p.fieldTall, status.kind === 'taken' || status.kind === 'reserved' || status.kind === 'invalid' || saveError ? p.fieldError : null]}>
                    <Text style={p.bodyStrong} translate={false}>@</Text>
                    <TextInput
                        style={[p.fieldInput, p.fieldText]}
                        value={value}
                        onChangeText={onChange}
                        editable={!busy}
                        autoCapitalize="none"
                        autoCorrect={false}
                        spellCheck={false}
                        textContentType="username"
                        autoComplete="off"
                        returnKeyType="done"
                        maxLength={30}
                        placeholderTextColor={textToken.muted}
                        onSubmitEditing={() => { if (canSave) void onSave(); }}
                        accessibilityLabel={translateUiString('Username')}
                    />
                </View>

                <View accessibilityLiveRegion="polite" style={styles.statusBox}>
                    {status.kind === 'checking' && !saveError ? (
                        <Text style={p.label}>Checking…</Text>
                    ) : statusMessage ? (
                        <Text style={isError ? p.labelDanger : status.kind === 'available' ? p.labelAccent : p.label}>
                            {statusMessage}
                        </Text>
                    ) : null}
                </View>

                {suggestions.length > 0 && status.kind === 'taken' ? (
                    <View style={p.stack10}>
                        <Text style={p.label}>Try one of these</Text>
                        <View style={styles.chips}>
                            {suggestions.map((s) => (
                                <Pressable
                                    key={s}
                                    style={styles.chip}
                                    onPress={() => onChange(s)}
                                    accessibilityRole="button"
                                    accessibilityLabel={s}
                                >
                                    <Text style={p.labelAccent} translate={false}>{`@${s}`}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>
                ) : null}
            </ScrollView>

            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, FOOTER_BOTTOM) }]}>
                <PlanButton
                    title={busy ? 'Saving…' : 'Save username'}
                    onPress={() => { void onSave(); }}
                    off={!canSave || busy}
                    accessibilityLabel={translateUiString(busy ? 'Saving…' : 'Save username')}
                />
                {busy ? null : (
                    <>
                        <PlanButton title="Not now" variant="quiet" onPress={onNotNow} />
                        <Text style={[p.meta, p.center]}>You can add one later in Profile.</Text>
                    </>
                )}
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    // flexGrow, never flex:1: a flex:1 contentContainer kills scrolling.
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 20,
        paddingBottom: 16,
        gap: 16,
    },
    statusBox: { minHeight: 20 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        minHeight: 44,
        paddingHorizontal: 14,
        justifyContent: 'center',
        borderRadius: 22,
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    footer: { flexDirection: 'column', gap: 6, paddingTop: 12, paddingHorizontal: 24 },
});

export default UsernameStep;
