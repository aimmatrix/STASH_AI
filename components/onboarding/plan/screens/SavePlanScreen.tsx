// components/onboarding/plan/screens/SavePlanScreen.tsx
//
// The account step — deliberately the LAST thing, after the student has already
// seen their number. The plan is on the device from Q1, so nothing here can
// lose it: sign-in, email confirmation and the server save are three separate
// steps with three separate failure states, and the summary card keeps saying
// "not saved yet" until the server has actually confirmed.
//
// Eligibility used to be a segmented 13+ question plus a separate consent
// checkbox, both of which had to be answered before the sign-in buttons came
// alive. That is two forms in front of a decision the student already made on
// the previous screen. It is now ONE sentence stating what continuing means,
// sitting directly under the buttons (above the optional source chips and code) and ending in an "Under 13?" way out — so
// the affirmation is still explicit and still refusable, without gating.
// "Under 13?" shows the ineligible card and leaves the estimate one screen back.
//
// Codes: ONE field, labelled "Have a code?", collapsed until tapped. There were
// two asks here — a five-part creator panel and a separate invite-code link —
// for two strings that behave identically while signed out: neither can be
// verified without an account, so both are just held with the plan. See
// captureCode for how the typed string is routed once there is one.
//
// Layout (2026-09-24): every field and button here shares one outer edge and
// one inner grid (planStyles.field: icon 16px in, text 48px in). The closed
// "Have a code?" row and the open code field are the same box, so opening it
// moves nothing; there are no labels above fields to start at a third offset.
// Apple, Google and "Continue with email" are three equal 52px buttons at the
// bottom of the scroll content, not in the footer, so the keyboard never
// squeezes the code field between them. The footer holds only the one primary
// action a state has (Create account, Save my plan, a retry) and the log-in
// line.
//
// One subtlety: the statement scan may have established an ANONYMOUS Supabase
// session before we got here. Signing up on top of it would attach the plan to
// the wrong identity, so `onBeforeAuth` signs it out first. The draft lives on
// the device, so nothing is lost by doing so.

import { Check, ChevronDown, ChevronUp, Gift, Lock, Mail, Sparkles, User } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, border, surface, text as textToken, type as typeToken } from '../../../../constants/designTokens';
import { LEGAL_URLS } from '../../../../constants/Legal';
import { useAuth } from '../../../../context/AuthContext';
import { Analytics, markSignUpOnce } from '../../../../lib/analytics';
import { safeEmit } from '../../../../lib/analyticsPolicy';
import { describePassword, friendlySignUpError, isValidEmail, isValidPassword } from '../../../../lib/authValidation';
import { clampCodeInput } from '../../../../lib/plan/planDraft';
import { recordAccountStepSource, type AcquisitionSource } from '../../../../lib/plan/firstUseSource';
import { checkPreferredName } from '../../../../lib/preferredName';
import { supabase } from '../../../../lib/supabase';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import type { TextInput } from '../../../TextInput';
import {
    AuthError,
    AuthInlineLink,
    AuthSocialButtons,
} from '../../../auth/AuthUI';
import { AlertText, alertTextStyles, AMBER_TEXT, Alert as PlanAlert } from '../ui/Alert';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { SourceChips } from '../ui/SourceChips';
import { PlanField } from '../ui/PlanField';
import { StepHeader } from '../ui/StepHeader';
import { t, tf } from '../ui/format';
import { FIELD_ICON, SAVE_COMPACT_HEIGHT, planStyles as p } from '../ui/planStyles';
import { useIsRtl } from '../ui/useIsRtl';
import { useKeyboardUp } from '../ui/useKeyboardUp';
import { useWideLayout } from '../../../../hooks/useWideLayout';

import { capturePendingReferralCode, getPendingReferralCode } from '../../../../lib/referral';
import { isWebAuditCode, setPendingWebAuditCode } from '../../../../lib/webAudit';

/** Same cap as the vNext screens' captions (VNextScreens.tsx): readable, but never crowding out the buttons. */
const CAPTION_MAX_FONT_MULTIPLIER = 1.4;

/** Long enough for the keyboard's frame change to resize the body first. */
const KEYBOARD_SETTLE_MS = Platform.OS === 'ios' ? 280 : 120;

/**
 * Window heights under this are compact: the iPhone SE and 8 (667pt) and any
 * Android phone that short. Taller phones (iPhone 12 mini's 812 upward) keep the
 * roomy layout. See `contentVNextCompact` for what compact trades away and why.
 * Defined in planStyles so the plan screens share it without the auth stack.
 */
export { SAVE_COMPACT_HEIGHT };
/** The compact "Have a code?" link is 32pt tall; this slop restores its 44pt touch target. */
export const SAVE_CODE_LINK_SLOP = { top: 6, bottom: 6 } as const;

export interface SavePlanScreenProps {
    /** "£12.50" a day, or the shortfall — already formatted and bidi-isolated. */
    dailyLabel: string;
    shortfall?: boolean;
    /** Rent and bills were skipped: the number is before them, and the summary says so. */
    beforeBills?: boolean;
    /** "5 October". */
    endShort: string;
    /** A real (non-anonymous) session already exists. */
    signedIn: boolean;
    /** Email of that session, for the signed-in copy. */
    signedInEmail: string | null;
    /** Email sign-up is out and we are waiting on the confirmation link. */
    awaitingConfirm: boolean;
    onAwaitingConfirmChange: (awaiting: boolean) => void;
    /** Address a pending confirmation was sent to; seeds the field after an app kill. */
    signupEmail: string;
    onSignupEmailChange: (email: string) => void;
    /** The flow is calling savePlan right now. */
    saving: boolean;
    /** The one code field's value — a creator code OR an invite code. */
    code?: string;
    onChangeCode?: (value: string) => void;
    /**
     * The optional "What should we call you?" value, held in the plan draft.
     * Never prefilled; written to the profile only after a new account's plan
     * has saved (lib/preferredNameSync).
     */
    preferredName?: string;
    onChangePreferredName?: (value: string) => void;
    /** The signed-in creator card. Only rendered once there is an account. */
    creatorOffer?: React.ReactNode;
    creatorOfferNeedsAction?: boolean;
    /** A save was asked for and the creator gate refused it — say so, don't just sit there. */
    creatorOfferBlockedSave?: boolean;
    /** savePlan failed after the account landed — the draft is retained. */
    saveFailed: boolean;
    onRetrySave: () => void;
    /** Signed-in path: save straight away, no auth needed. */
    onSaveDirect: () => void;
    /**
     * Called immediately before any sign-up call. Drops an anonymous session
     * left behind by the statement scan, and persists the draft once. `creatorCode`
     * is what the code field holds AFTER sign-up captured it ('' when it was
     * claimed as a website or referral code): handed over, not read back from
     * the flow's state, which has not re-rendered with it yet.
     */
    onBeforeAuth: (outcome: { creatorCode: string }) => Promise<void>;
    onBack: () => void;
    onViewPlan: () => void;
    onLogIn: () => void;
    /** vNext: the heading ("Keep your plan."); absent = "Save your plan." */
    title?: string;
    /** vNext: the summary card's body (amount or state, unit, date, qualifier); absent = the daily line. */
    summary?: React.ReactNode;
    /**
     * After a failed save: whether the draft was confirmed written to this
     * device. true/false pick truthful copy; undefined keeps the old copy.
     */
    draftKept?: boolean;
    /** No connection: said once above the sign-in choices, which would fail. */
    offline?: boolean;
    /** vNext passes false: the optional name waits for later, so signing in is the only task. */
    askName?: boolean;
    /** Free-access pilot: days of Pro a new account gets, when the server says it is open (null = say nothing). */
    signupAccessDays?: number | null;
    /**
     * The vNext layout: the flow's own navy, one raised summary card, the
     * Free-Pro perk as a single panel above the sign-in choices, "Have a code?"
     * as a quiet link below them, and a 44pt "Log in". The swipe and Questions
     * flows keep the layout they were approved with.
     */
    vnext?: boolean;
}

export function SavePlanScreen({
    dailyLabel,
    shortfall = false,
    beforeBills = false,
    endShort,
    signedIn,
    signedInEmail,
    awaitingConfirm,
    onAwaitingConfirmChange,
    signupEmail,
    onSignupEmailChange,
    saving,
    code = '',
    onChangeCode,
    preferredName = '',
    onChangePreferredName,
    creatorOffer,
    creatorOfferNeedsAction = false,
    creatorOfferBlockedSave = false,
    saveFailed,
    onRetrySave,
    onSaveDirect,
    onBeforeAuth,
    onBack,
    onViewPlan,
    onLogIn,
    title,
    summary,
    draftKept,
    offline = false,
    askName = true,
    signupAccessDays = null,
    vnext = false,
}: SavePlanScreenProps) {
    const insets = useSafeAreaInsets();
    const isRtl = useIsRtl();
    const keyboardUp = useKeyboardUp();
    const { signUp, signInWithApple, signInWithGoogle } = useAuth();
    // vNext on a short screen: the legal line must be on screen with the sign-in choices (see styles).
    const windowHeight = useWindowDimensions().height;
    const compact = vnext && windowHeight < SAVE_COMPACT_HEIGHT;
    const wideScreen = useWideLayout();
    const wide = vnext && wideScreen;

    const [showCode, setShowCode] = useState(false);
    const [codeError, setCodeError] = useState<string | null>(null);
    const [nameError, setNameError] = useState<string | null>(null);
    // Set only by the "Under 13?" escape — continuing IS the affirmation.
    const [underAge, setUnderAge] = useState(false);
    const [showEmailForm, setShowEmailForm] = useState(false);
    // "How did you hear about Stash?" (optional): recorded when a sign-up button is pressed.
    const [source, setSource] = useState<AcquisitionSource | null>(null);
    // Seeded from the draft: the confirm card and Resend must still work after
    // the app was killed while waiting for the email link.
    const [email, setEmail] = useState(signupEmail);
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState<null | 'email' | 'apple' | 'google'>(null);
    const [error, setError] = useState<string | null>(null);
    const [authFailed, setAuthFailed] = useState(false);
    const [failedProvider, setFailedProvider] = useState<'apple' | 'google'>('apple');
    const [resending, setResending] = useState(false);
    const [resent, setResent] = useState(false);

    const gateOk = !underAge;
    const canSubmitEmail = gateOk && isValidEmail(email) && isValidPassword(password);
    const passwordHint = describePassword(password);

    // The field being typed in (or refused) moves to the top of what the
    // keyboard leaves visible, once the keyboard has resized the body.
    // Offsets are measured on direct children of the scroll content.
    const scrollRef = useRef<ScrollView>(null);
    const passwordRef = useRef<TextInput>(null);
    const fieldsY = useRef(0);
    const codeY = useRef(0);
    const offerY = useRef(0);
    const nameY = useRef(0);
    const reveal = (y: React.MutableRefObject<number>) => () => {
        const go = () => scrollRef.current?.scrollTo({ y: Math.max(0, y.current - 12), animated: true });
        requestAnimationFrame(go);
        setTimeout(go, KEYBOARD_SETTLE_MS);
    };
    // A keyboard that arrives late (or changes height for a password suggestion) shrinks the body after
    // those timers: bring the email form back up so the password field is not left behind the button.
    const emailFormOpen = useRef(false);
    React.useEffect(() => {
        const sub = Keyboard.addListener('keyboardDidShow', () => {
            if (emailFormOpen.current) scrollRef.current?.scrollTo({ y: Math.max(0, fieldsY.current - 12), animated: true });
        });
        return () => sub.remove();
    }, []);

    /**
     * One field, three kinds of code. None can be checked while signed out, so
     * the typed string is sorted by shape and held until there is an account:
     *
     *  · A website money-check code (10 characters from the audit alphabet,
     *    lib/webAudit.ts) is tested FIRST. The referral pattern below accepts
     *    6-16 characters of the very same alphabet, so it would swallow one;
     *    this shape is what tells them apart (referral codes are 8 long, and
     *    creator codes are never issued as exactly 10 of these characters). It
     *    becomes the pending audit, the field is cleared, and it never reaches
     *    the referral or creator paths. After sign-up the dashboard opens the
     *    audit in Money Scan.
     *
     * Everything else is tried BOTH ways and whichever one claims it wins:
     *
     *  · capturePendingReferralCode stores it only if it matches the invite
     *    alphabet (6-16 chars, no 0/1/I/L/O). Anything else is a silent no-op.
     *    It is redeemed for the new account the moment they are signed in
     *    (app-root flush) and again at onboarding completion.
     *  · whatever is left in `code` reaches the creator card after sign-in,
     *    where the store is the only thing that can actually verify it.
     *
     * A code the referral side claims is CLEARED from `code`, so someone who
     * typed a friend's invite never meets a creator offer gate they did not ask
     * for. The two alphabets overlap in principle; in practice creator codes
     * are short or carry 0/1, so they fall through to the creator side.
     *
     * Returns what the code field holds once the code has been sorted (the
     * caller passes it on to onBeforeAuth), or null when the code was refused.
     */
    const captureCode = async (): Promise<{ creatorCode: string } | null> => {
        const typed = code.trim().toUpperCase();
        if (!typed) return { creatorCode: code };
        if (isWebAuditCode(typed)) {
            setCodeError(null);
            // A storage failure must not stop sign-up; the audit can be re-entered.
            if (await setPendingWebAuditCode(typed)) {
                try { Analytics.webAudit({ stage: 'captured', via: 'typed' }); } catch { /* best-effort */ }
            }
            onChangeCode?.('');
            return { creatorCode: '' };
        }
        if (typed.length < 4) {
            // The error lives inside the drawer, so a refusal has to open it
            // and bring it into view — otherwise sign-up just silently does
            // nothing, or says why somewhere under the keyboard.
            setShowCode(true);
            setCodeError('Codes are at least 4 characters. Check it, or leave it blank to continue.');
            reveal(codeY)();
            return null;
        }
        setCodeError(null);
        // A typed code always wins over an earlier deep link: the user just
        // told us explicitly whose invite this is.
        await capturePendingReferralCode(typed, 'typed'); // records referral_code_entered
        if (await getPendingReferralCode() === typed) {
            onChangeCode?.('');
            return { creatorCode: '' };
        }
        return { creatorCode: code };
    };

    /**
     * The name is optional: blank is always fine. A value that is there but
     * unusable is named and fixed (or cleared) before sign-up opens — never
     * silently dropped after the account exists.
     */
    const checkName = (): boolean => {
        if (!askName) return true; // No field on screen: nothing to fix, nothing to refuse.
        const result = checkPreferredName(preferredName);
        if (result.ok) { setNameError(null); return true; }
        setNameError(result.reason === 'too_short'
            ? 'Use at least 2 characters, or leave it blank.'
            : 'Use 30 characters or fewer.');
        return false;
    };

    const handleSocial = async (provider: 'apple' | 'google') => {
        if (!gateOk || busy) return;
        if (!checkName()) { reveal(nameY)(); return; }
        setError(null);
        setAuthFailed(false);
        setBusy(provider);
        setFailedProvider(provider);
        try {
            const captured = await captureCode();
            if (!captured) return;
            try { Analytics.signupMethodSelected({ method: provider }); } catch { /* best-effort */ }
            if (source) safeEmit(() => { void recordAccountStepSource(source); });
            await onBeforeAuth(captured);
            const { error: socialError, cancelled } = provider === 'apple'
                ? await signInWithApple()
                : await signInWithGoogle();
            const outcome = socialError ? 'error' : cancelled ? 'cancel' : 'ok';
            try { Analytics.signupMethodResult({ method: provider, outcome }); } catch { /* best-effort */ }
            // A failure or a cancel shows the one translated "Sign-in didn't
            // complete… your answers are still here" line and the retry buttons. A
            // cancel used to show nothing, which read as "did that work?". The
            // provider's own message is untranslated system text, so it is not repeated.
            if (outcome !== 'ok') setAuthFailed(true);
            // Success: the session lands via onAuthStateChange and the flow saves.
        } catch {
            try { Analytics.signupMethodResult({ method: provider, outcome: 'error' }); } catch { /* best-effort */ }
            setAuthFailed(true);
        } finally {
            setBusy(null);
        }
    };

    const handleEmail = async () => {
        if (!canSubmitEmail || busy) return;
        if (!checkName()) { reveal(nameY)(); return; }
        setError(null);
        setBusy('email');
        try {
            const captured = await captureCode();
            if (!captured) return;
            try { Analytics.signupMethodSelected({ method: 'email' }); } catch { /* best-effort */ }
            if (source) safeEmit(() => { void recordAccountStepSource(source); });
            await onBeforeAuth(captured);
            const { error: signUpError } = await signUp(email.trim(), password);
            if (signUpError) {
                setError(friendlySignUpError(signUpError.message || ''));
                return;
            }
            // Supabase "Confirm email" is ON in production: signUp creates the
            // user but returns NO session until the link is tapped. Show the
            // confirm card and let the deep link bring them back.
            onSignupEmailChange(email.trim());
            onAwaitingConfirmChange(true);
            // sign_up at submit time, the same email semantics as
            // app/(auth)/signup.tsx (once per install; never awaited).
            safeEmit(() => { void markSignUpOnce('email'); });
        } catch {
            setError('Could not create your account. Please try again.');
        } finally {
            setBusy(null);
        }
    };

    const handleResend = async () => {
        if (resent || resending) return;
        setResending(true);
        setError(null);
        try {
            const { error: resendError } = await supabase.auth.resend({
                type: 'signup',
                email: email.trim(),
                options: { emailRedirectTo: 'stashai://confirm-email' },
            });
            if (resendError) throw resendError;
            setResent(true);
            setTimeout(() => setResent(false), 8000);
        } catch {
            setError('Could not resend the confirmation email. Please try again.');
        } finally {
            setResending(false);
        }
    };

    const busyOrSaving = busy !== null || saving;
    // Signed out and not waiting on an email link: the sign-in choices show.
    const choosing = !signedIn && !awaitingConfirm && !underAge;
    const emailForm = choosing && showEmailForm;
    emailFormOpen.current = emailForm;

    // AuthError renders untranslated; the known messages are translated here
    // and a raw provider message passes through unchanged.
    const errorNode = error ? <AuthError message={t(error)} /> : null;

    // vNext: the code field is a quiet link under the sign-in choices (a rarely used field
    // must not lead the primary choice) and, once a code is typed, the perk below it steps aside.
    const hasCode = code.trim() !== '';
    const showPerk = vnext && !!signupAccessDays && !hasCode;

    const codeBlock = (
        <View
            style={[p.stack8, !emailForm && !vnext && styles.pushDown]}
            onLayout={(e) => { codeY.current = e.nativeEvent.layout.y; }}
        >
            {showCode ? (
                <PlanField
                    icon={Gift}
                    active
                    error={!!codeError}
                    value={code}
                    onChangeText={(value: string) => {
                        onChangeCode?.(clampCodeInput(value));
                        setCodeError(null);
                    }}
                    placeholder="Friend or creator code"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={32}
                    editable={!busyOrSaving}
                    returnKeyType="done"
                    onFocus={reveal(codeY)}
                    trailing={(
                        <Pressable
                            onPress={() => setShowCode(false)}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityState={{ expanded: true }}
                            accessibilityLabel="Hide code"
                        >
                            <ChevronUp size={FIELD_ICON} color={accent.light} />
                        </Pressable>
                    )}
                />
            ) : vnext ? (
                <Pressable
                    style={[styles.codeLink, compact && styles.codeLinkCompact]}
                    hitSlop={compact ? SAVE_CODE_LINK_SLOP : undefined}
                    onPress={() => setShowCode(true)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: false }}
                    accessibilityLabel="Have a code?"
                >
                    {hasCode ? (
                        <Text style={p.quietLink} translate={false} numberOfLines={1}>{code}</Text>
                    ) : (
                        <Text style={p.quietLink}>Have a code?</Text>
                    )}
                </Pressable>
            ) : (
                <Pressable
                    style={p.field}
                    onPress={() => setShowCode(true)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: false }}
                    accessibilityLabel="Have a code?"
                >
                    <Gift size={FIELD_ICON} color={textToken.secondary} strokeWidth={1.75} />
                    {code ? (
                        <Text style={[p.rowFill, styles.fieldLabel]} translate={false} numberOfLines={1}>{code}</Text>
                    ) : (
                        <Text style={[p.rowFill, styles.fieldLabel]}>Have a code?</Text>
                    )}
                    <ChevronDown size={FIELD_ICON} color={textToken.secondary} />
                </Pressable>
            )}
            {showCode ? (
                <Text style={p.label}>From a friend, a creator, or your stashai.co.uk money check.</Text>
            ) : null}
            {codeError ? <AuthError message={t(codeError)} /> : null}
        </View>
    );

    const consentLine = (
        <Text style={[p.meta, p.center, styles.consentLine, vnext && styles.consentLineVNext]}>
            By continuing you confirm you&apos;re 13 or over and agree to the{' '}
            <AuthInlineLink onPress={() => void Linking.openURL(LEGAL_URLS.terms)}>
                Terms of Service
            </AuthInlineLink>
            {' '}and{' '}
            <AuthInlineLink onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}>
                Privacy Policy
            </AuthInlineLink>.{' '}
            <AuthInlineLink
                onPress={() => {
                    if (busyOrSaving) return;
                    // A failed sign-in's alert and retry button mean nothing once under 13.
                    setUnderAge(true);
                    setAuthFailed(false);
                    setError(null);
                }}
            >
                Under 13?
            </AuthInlineLink>
        </Text>
    );

    // Optional, under the ways in: never in front of the primary choice.
    const sourceBlock = <SourceChips value={source} onChange={setSource} />;

    // Apple, Google, then email: three equal 52px buttons.
    const signInChoices = (
        <>
            <AuthSocialButtons
                ph-label="onboarding.save-social-auth"
                tall
                // vNext: Google and email sit on the flow's raised card colour with a hairline
                // (Apple keeps its white platform button).
                googleStyle={vnext ? styles.flowButton : undefined}
                onApple={() => void handleSocial('apple')}
                onGoogle={() => void handleSocial('google')}
                disabled={busyOrSaving}
            />
            <PlanButton
                ph-label="onboarding.save-email"
                title="Continue with email"
                icon={<Mail size={18} color={textToken.primary} />}
                onPress={() => { setShowEmailForm(true); setAuthFailed(false); setError(null); }}
                variant="grey"
                style={vnext ? styles.flowButton : undefined}
                disabled={busyOrSaving}
            />
        </>
    );

    const summaryCard = (
        <View style={[vnext ? p.flowCard : p.panel, styles.summary, vnext && styles.summaryVNext, compact && styles.summaryVNextCompact]} testID="save-summary-card">
            {/* Captions cap at 1.4×: at the largest sizes the card and footer otherwise push the sign-in buttons off screen. */}
            {vnext ? (
                // vNext: the plan is named, and its unsaved state is a badge rather than a grey caption.
                <View style={[styles.summaryHead, isRtl && styles.perkRtl, compact && styles.summaryHeadCompact]}>
                    <Text style={styles.summaryName} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Your plan</Text>
                    <View style={[styles.unsavedPill, compact && styles.unsavedPillCompact]} testID="save-unsaved-pill">
                        <View style={styles.unsavedDot} />
                        <Text style={styles.unsavedText} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Not saved yet</Text>
                    </View>
                </View>
            ) : (
                <Text style={p.label} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Not saved yet</Text>
            )}
            {summary ?? (
                <>
                    <View style={p.rowBaseline}>
                        <Text style={p.moneyMedium} translate={false}>{dailyLabel}</Text>
                        <Text style={[p.label, styles.summaryUnit]} translate={false}>
                            {shortfall ? tf('short by {date}', { '{date}': endShort }) : tf('a day until {date}', { '{date}': endShort })}
                        </Text>
                    </View>
                    {beforeBills ? <Text style={p.labelAmber}>Before rent and bills</Text> : null}
                </>
            )}
        </View>
    );
    const scroller = (
    <ScrollView
        ref={scrollRef}
        style={p.scroll}
        contentContainerStyle={[p.scrollContent, styles.content, vnext && styles.contentVNext, compact && styles.contentVNextCompact]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
    >
        {/* Summary — stays "not saved yet" until the server confirms. */}
        {wide ? null : summaryCard}

        <View style={p.stack10}>
            {title ? <Text style={p.h1} accessibilityRole="header" maxFontSizeMultiplier={1.8}>{title}</Text> : <Text style={p.h1}>Save your plan.</Text>}
            {signedIn ? (
                <Text style={p.body16} translate={false}>
                    {tf(
                        "You're signed in as {email}. Save this plan to your account and update it as you go.",
                        { '{email}': signedInEmail ?? '' },
                    )}
                </Text>
            ) : vnext ? null : (
                // vNext says it once, in the title; the sub-line only repeated it.
                <Text style={p.body16}>Create an account to keep your plan.</Text>
            )}
            {/* vNext, email form open: the panel is gone (it would push the fields down exactly when
                the person decides), so the same promise stays as one quiet line under the title. */}
            {emailForm && showPerk ? (
                <View style={[styles.perkLine, isRtl && styles.perkRtl]} testID="save-signup-access-line">
                    <View style={styles.perkLineIcon}>
                        <Sparkles size={14} color={accent.base} strokeWidth={2.4} />
                    </View>
                    <Text style={styles.perkLineText} translate={false} maxFontSizeMultiplier={1.5}>
                        {tf('New accounts get {days} days of Stash Pro, free. No card needed.', { '{days}': String(signupAccessDays) })}
                    </Text>
                </View>
            ) : null}
        </View>

        {choosing && askName ? (
            <View style={p.stack8} onLayout={(e) => { nameY.current = e.nativeEvent.layout.y; }}>
                <PlanField
                    icon={User}
                    error={!!nameError}
                    value={preferredName}
                    onChangeText={(value: string) => { onChangePreferredName?.(value); setNameError(null); }}
                    onBlur={() => { checkName(); }}
                    placeholder="What should we call you?"
                    textContentType="nickname"
                    autoComplete="name-given"
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={60}
                    editable={!busyOrSaving}
                    returnKeyType="done"
                    onFocus={reveal(nameY)}
                />
                {nameError ? <AuthError message={t(nameError)} /> : (
                    <Text style={p.label}>Optional. Friends see this name too.</Text>
                )}
            </View>
        ) : null}

        {signedIn && creatorOffer ? (
            <View onLayout={(e) => { offerY.current = e.nativeEvent.layout.y; }}>
                {creatorOffer}
            </View>
        ) : null}

        {creatorOfferBlockedSave && creatorOfferNeedsAction ? (
            <AlertText tone="amber">
                Your plan isn&apos;t saved yet. Finish your creator code above, or choose &quot;Continue without this offer&quot;.
            </AlertText>
        ) : null}

        {saveFailed ? (
            <PlanAlert tone="red">
                <Text style={alertTextStyles.strong}>
                    Account created · plan not saved yet
                </Text>
                {draftKept === true ? (
                    <Text style={alertTextStyles.redAction}>
                        We couldn&apos;t save your plan just now. Your plan is still on this device. Try again in a moment.
                    </Text>
                ) : draftKept === false ? (
                    <Text style={alertTextStyles.redAction}>
                        We couldn&apos;t save your plan just now. Keep this screen open and try again in a moment.
                    </Text>
                ) : (
                    <Text style={alertTextStyles.redAction}>
                        We couldn&apos;t save your plan just now. It&apos;s still on this screen —
                        try again in a moment.
                    </Text>
                )}
            </PlanAlert>
        ) : null}

        {offline && !signedIn ? (
            <AlertText tone="amber">
                You&apos;re offline. Your plan stays on this phone. Connect to the internet to create your account.
            </AlertText>
        ) : null}

        {!signedIn && authFailed && !awaitingConfirm ? (
            <AlertText tone="red">
                Sign-in didn&apos;t complete. Your answers are still here; try again or use another method.
            </AlertText>
        ) : null}

        {!signedIn && awaitingConfirm ? (
            <View style={[vnext ? p.flowCard : p.card, styles.confirmCard]}>
                <Text style={styles.confirmTitle}>Check your email</Text>
                <Text style={p.label} translate={false}>
                    {tf(
                        'We sent a confirmation link to {email}. Open it, then come back — your plan will be here waiting.',
                        { '{email}': email.trim() },
                    )}
                </Text>
                {resent ? (
                    <AlertText tone="amber">
                        Sent again. Check your spam folder if it hasn&apos;t arrived.
                    </AlertText>
                ) : null}
                <PlanButton
                    title={resending ? "Sending…" : "Resend email"}
                    disabled={resending || resent}
                    onPress={() => void handleResend()}
                    variant="grey"
                    style={styles.confirmAction}
                />
                <PlanButton
                    title="Wrong address? Change it"
                    onPress={() => {
                        onAwaitingConfirmChange(false);
                        setShowEmailForm(true);
                        setResent(false);
                    }}
                    variant="quiet"
                    style={styles.confirmQuiet}
                />
            </View>
        ) : null}

        {!signedIn && !awaitingConfirm && underAge ? (
            <View style={[vnext ? p.flowCard : p.card, styles.ineligibleCard]}>
                <Text style={p.bodyStrong}>
                    Stash is for people aged 13 and over.
                </Text>
                {vnext ? (
                    // The vNext draft lives on the phone, not just while the app is open.
                    <Text style={p.label}>You can&apos;t create an account yet. Your plan stays on this phone.</Text>
                ) : (
                    <Text style={p.label}>
                        You can&apos;t create an account yet. Your daily number stays on
                        the previous screen for as long as you keep the app open.
                    </Text>
                )}
                <PlanButton
                    title="Back to my number"
                    onPress={() => { if (!busyOrSaving) onViewPlan(); }}
                    variant="quiet"
                    style={styles.confirmQuiet}
                />
                <PlanButton
                    title="I'm 13 or over after all"
                    onPress={() => setUnderAge(false)}
                    variant="quiet"
                    style={styles.confirmQuiet}
                />
            </View>
        ) : null}

        {emailForm ? (
            <View
                style={p.stack12}
                onLayout={(e) => { fieldsY.current = e.nativeEvent.layout.y; }}
            >
                <PlanField
                    icon={Mail}
                    value={email}
                    onChangeText={(v: string) => { setEmail(v); onSignupEmailChange(v); setError(null); }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    placeholder="Email"
                    returnKeyType="next"
                    // Keep the keyboard up on the way to the password, as login/signup do.
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    onFocus={reveal(fieldsY)}
                    trailing={isValidEmail(email) ? <Check size={FIELD_ICON} color={accent.light} /> : null}
                />
                <PlanField
                    ref={passwordRef}
                    icon={Lock}
                    secure
                    value={password}
                    onChangeText={(v: string) => { setPassword(v); setError(null); }}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    placeholder="Password"
                    returnKeyType="go"
                    onSubmitEditing={() => void handleEmail()}
                    onFocus={reveal(fieldsY)}
                />
                {/* While typing, the one rule still unmet (length, capital, number, symbol). */}
                {password.length > 0 && !passwordHint.satisfied ? (
                    <Text style={p.label}>{passwordHint.message}</Text>
                ) : null}
                {errorNode}
            </View>
        ) : null}

        {/* vNext: perk right under the title, then (pinned low, with the free space above them) the
            three ways in, then the quiet code link, then the legal line.
            Every other flow keeps its approved order (code field above the buttons). */}
        {vnext && choosing && !emailForm ? (
            <>
                {showPerk ? (
                    <View style={[p.flowPanel, styles.perk, isRtl && styles.perkRtl, styles.perkUnderTitle, compact && styles.perkCompact]} testID="save-signup-access">
                        <View style={styles.perkIcon}>
                            <Sparkles size={16} color={accent.base} strokeWidth={2.4} />
                        </View>
                        <View style={p.rowFill}>
                            <Text style={styles.perkTitle} translate={false} maxFontSizeMultiplier={1.6}>
                                {tf('New accounts get {days} days of Stash Pro, free. No card needed.', { '{days}': String(signupAccessDays) })}
                            </Text>
                            {/* Taller screens keep the quiet second line; a short one drops it so the legal line fits above the fold. */}
                            {compact ? null : (
                                <Text style={styles.perkQuiet} maxFontSizeMultiplier={1.5}>After that, everything you added stays yours to see and export.</Text>
                            )}
                        </View>
                    </View>
                ) : null}
                {/* The ways in follow the title directly, and the legal line follows them: what tapping
                    Apple, Google or email agrees to is read with the buttons. Then "Have a code?" (one
                    short link, so it lands above the fold whole instead of half under the footer), and
                    last the optional "How did you hear" chips, which can run on below the fold. */}
                <View style={p.stack12}>
                    {signInChoices}
                    {errorNode}
                    {consentLine}
                </View>
                {codeBlock}
                {sourceBlock}
            </>
        ) : (
            <>
                {choosing ? codeBlock : null}
                {choosing && !emailForm ? (
                    <View style={p.stack12}>
                        {signInChoices}
                        {errorNode}
                        {consentLine}
                        {sourceBlock}
                    </View>
                ) : null}
            </>
        )}

        {emailForm ? (
            <View style={[p.stack8, styles.pushDown]}>
                {vnext ? (
                    // Tappable, so it looks tappable: the flow's quiet link (green, 44pt), not grey body text.
                    <Pressable
                        ph-label="onboarding.save-social"
                        style={[styles.switchLink, busyOrSaving && styles.switchLinkOff]}
                        onPress={() => { setShowEmailForm(false); setError(null); }}
                        disabled={busyOrSaving}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busyOrSaving }}
                        accessibilityLabel="Use Apple or Google instead"
                        testID="save-use-social"
                    >
                        <Text style={styles.switchLinkText} maxFontSizeMultiplier={1.5}>Use Apple or Google instead</Text>
                    </Pressable>
                ) : (
                    <PlanButton
                        ph-label="onboarding.save-social"
                        title="Use Apple or Google instead"
                        onPress={() => { setShowEmailForm(false); setError(null); }}
                        variant="quiet"
                        disabled={busyOrSaving}
                    />
                )}
                {consentLine}
            </View>
        ) : null}

        {choosing ? null : errorNode}
    </ScrollView>
    );
    const footer = (
    // Keyboard up: the email and password keyboards have their own return keys, so no Done row,
    // and the footer drops the home-indicator padding the keyboard now covers.
    <PlanFooter compact={keyboardUp} keyboardDone={false}>
        {signedIn ? (
            <PlanButton
                ph-label="onboarding.save-plan"
                title={saving ? 'Saving your plan…' : creatorOfferNeedsAction ? 'Redeem or skip your creator offer' : 'Save my plan'}
                // Never a dead button: while the creator offer is
                // unfinished, a tap brings the card into view and the
                // flow's gate says what is left to do.
                onPress={() => {
                    if (creatorOfferNeedsAction) reveal(offerY)();
                    onSaveDirect();
                }}
                disabled={saving}
            />
        ) : null}
        {!signedIn && saveFailed ? (
            <PlanButton
                title={saving ? 'Saving your plan…' : 'Try saving again'}
                onPress={onRetrySave}
                disabled={saving}
            />
        ) : null}
        {!signedIn && authFailed && !awaitingConfirm && !saveFailed ? (
            <>
                <PlanButton
                    title={failedProvider === 'apple' ? 'Try Apple again' : 'Try Google again'}
                    onPress={() => void handleSocial(failedProvider)}
                    disabled={busyOrSaving}
                />
                <PlanButton
                    title="Use a different method"
                    onPress={() => { setAuthFailed(false); setError(null); }}
                    variant="quiet"
                />
            </>
        ) : null}
        {emailForm && !saveFailed && !authFailed ? (
            <PlanButton
                ph-label="onboarding.save-create"
                title="Create account"
                onPress={() => void handleEmail()}
                disabled={!canSubmitEmail || busyOrSaving}
            />
        ) : null}
        {vnext ? (
            // A real 44pt target: the one door back for anyone who already has an account.
            <Pressable style={styles.loginRow} onPress={() => { if (!busyOrSaving) onLogIn(); }} accessibilityRole="link" accessibilityLabel="Log in">
                <Text style={p.label} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Already have an account?</Text>
                <Text style={p.quietLink} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Log in</Text>
            </Pressable>
        ) : (
            <Text style={[p.label, p.center]} onPress={() => { if (!busyOrSaving) onLogIn(); }} accessibilityRole="link">
                Already have an account? <Text style={p.labelAccent}>Log in</Text>
            </Text>
        )}
    </PlanFooter>
    );

    return (
        <View style={[p.screen, vnext && styles.flowScreen, wide && styles.wideScreen]} testID="save-screen">
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.save-back" onBack={() => { if (!busyOrSaving) onBack(); }} />

            <KeyboardAvoidingView
                style={p.body}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                {wide ? (
                    // An unfolded foldable or an iPad: the plan stays in view beside the sign-in choices.
                    <View style={styles.wideSplit} testID="save-wide-split">
                        <View style={styles.wideAside}>{summaryCard}</View>
                        <View style={styles.wideMain}>
                            {scroller}
                            {footer}
                        </View>
                    </View>
                ) : (
                    <>
                        {scroller}
                        {footer}
                    </>
                )}
            </KeyboardAvoidingView>
        </View>
    );
}


const styles = StyleSheet.create({
    // flexGrow, never flex: 1 — flex on a ScrollView's content container stops it scrolling.
    content: { flexGrow: 1, paddingTop: 12 },
    // vNext packs the page so the sign-in choices AND the legal line sit above the fold on an iPhone SE
    // (375 × 667, default text size). The scroll viewport there is 667 − 20 status − 44 header − 90 footer
    // = 513pt. Taller phones (iPhone 17, 402 × 874: 678pt) have room to spare; the free space falls between
    // the perk and the providers (they are pinned low), never between the title and the perk.
    //
    // Roomy stack, English: 4 top + summary 96 (116 when the unit drops under a long figure) + 12 + title 36
    // + 16 (the perk sits 16 under the title) + perk 114 + 12 + Apple/Google/email 180 + 12 + "Have a code?" 44
    // + 12 + legal line 48 (12/16, three lines at 375pt) = 586. On an SE that is 73pt below the fold, so a
    // person could tap Continue with Apple without ever seeing "you're 13 or over and agree to the Terms".
    //
    // Compact (window height under SAVE_COMPACT_HEIGHT) takes it back, none of it touching a required line
    // or a tap target: the perk's quiet second line goes (−44), the content gap 12 → 8 (the perk then sits 12
    // under the title), the summary and perk padding 12 → 10, "Have a code?" 44 → 32 with 6pt of hit slop each
    // side so its touch target stays 44, and the scroll content's bottom padding 16 → 8.
    // Compact stack: 4 + 92 + 8 + 36 + 12 + 66 + 8 + 180 + 8 + 32 + 8 + 48 = 502, so the legal line ends at 502
    // of 513 (11pt to spare), 510 with the bottom padding: the page fits without scrolling. (When the summary's
    // unit drops under a long figure that is +20: the legal line then ends 9pt below the fold, its short last
    // line part cut, and the page scrolls by that much.)
    // Pinned by the "iPhone SE" and "iPhone 17" tests; do not loosen these without re-running them.
    contentVNext: { gap: 12, paddingTop: 4 },
    contentVNextCompact: { gap: 8, paddingBottom: 8 },
    flowScreen: { backgroundColor: surface.flow },
    // Wide vNext: the summary card beside the sign-in column, the pair centred.
    wideScreen: { width: '100%', maxWidth: 980, alignSelf: 'center' },
    wideSplit: { flex: 1, flexDirection: 'row', gap: 24, paddingStart: 24 },
    wideAside: { width: 340, paddingTop: 12 },
    wideMain: { flex: 1 },
    summary: { gap: 2, paddingVertical: 14, paddingHorizontal: 16 },
    summaryVNext: { paddingVertical: 12 },
    summaryVNextCompact: { paddingVertical: 10 },
    summaryHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
    // Compact (the SE, measured to the point): the head is exactly the 18pt caption it replaced, pill padding and all.
    summaryHeadCompact: { marginBottom: 0 },
    summaryName: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: textToken.secondary },
    unsavedPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(251,191,36,0.12)' },
    unsavedPillCompact: { paddingVertical: 0 },
    unsavedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: AMBER_TEXT },
    unsavedText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: AMBER_TEXT },
    // The Free-Pro perk: one contained object, not a line of green text. The icon and padding are
    // as small as still reads as a badge, so the promise fits two lines in most languages on a 375pt screen.
    perk: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
    perkRtl: { flexDirection: 'row-reverse' },
    // Content gap 12 + 4 = 16 under the title.
    perkUnderTitle: { marginTop: 4 },
    // Compact: no quiet second line, so the panel is the promise alone with 10pt above and below it.
    perkCompact: { paddingVertical: 10 },
    // Email form open: the perk as one quiet line (icon 14, text 14/20 secondary) under the title.
    perkLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    perkLineIcon: { height: 20, justifyContent: 'center' },
    perkLineText: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, color: textToken.secondary },
    // "Use Apple or Google instead": the quiet link every tappable text in the flow shares (green, 600, 44pt).
    switchLink: { minHeight: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
    switchLinkOff: { opacity: 0.45 },
    switchLinkText: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: accent.light, textAlign: 'center' },
    perkIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: accent.washStrong },
    perkTitle: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: textToken.primary },
    perkQuiet: { marginTop: 4, fontSize: 14, lineHeight: 20, color: textToken.secondary },
    summaryUnit: { marginLeft: 6 },
    // The vNext Google and email buttons: the raised card colour (not the translucent grey) and a hairline.
    flowButton: { backgroundColor: surface.flowCard, borderColor: border.hairline },
    codeLink: { minHeight: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
    // Compact: 32pt of layout, 44pt of touch target (SAVE_CODE_LINK_SLOP on the Pressable).
    codeLinkCompact: { minHeight: 32 },
    loginRow: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    // The first of the bottom-anchored group: takes the free space above it,
    // none once the keyboard has taken the room.
    pushDown: { marginTop: 'auto' },
    fieldLabel: { ...typeToken.button, fontWeight: '500', color: textToken.primary },
    confirmCard: { padding: 20, gap: 12 },
    confirmTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: textToken.primary },
    confirmAction: { height: 44 },
    confirmQuiet: { height: 36 },
    ineligibleCard: { padding: 16, gap: 8 },
    consentLine: { paddingHorizontal: 8 },
    // 12/16 is the smallest text in the journey.
    consentLineVNext: { fontSize: 12, lineHeight: 16 },
});

export default SavePlanScreen;
