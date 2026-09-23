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
// sitting directly above the buttons, plus a quiet way out for anyone under 13
// — so the affirmation is still explicit and still refusable, without gating.
// Both must be set before ANY method — Apple included — is enabled. "No" shows
// the ineligible card and leaves the estimate one screen back.
//
// Codes: ONE field, labelled "Have a code?", collapsed until tapped. There were
// two asks here — a five-part creator panel and a separate invite-code link —
// for two strings that behave identically while signed out: neither can be
// verified without an account, so both are just held with the plan. See
// captureCode for how the typed string is routed once there is one.
//
// One subtlety: the statement scan may have established an ANONYMOUS Supabase
// session before we got here. Signing up on top of it would attach the plan to
// the wrong identity, so `onBeforeAuth` signs it out first. The draft lives on
// the device, so nothing is lost by doing so.

import { ChevronDown, ChevronUp, Gift, Lock, Mail } from 'lucide-react-native';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { LEGAL_URLS } from '../../../../constants/Legal';
import { useAuth } from '../../../../context/AuthContext';
import { Analytics } from '../../../../lib/analytics';
import { friendlySignUpError, isValidEmail, isValidPassword } from '../../../../lib/authValidation';
import { clampCodeInput } from '../../../../lib/plan/planDraft';
import { supabase } from '../../../../lib/supabase';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import {
    AuthDivider,
    AuthError,
    AuthField,
    AuthInlineLink,
    AuthSocialButtons,
} from '../../../auth/AuthUI';
import { AlertText, alertTextStyles, Alert as PlanAlert } from '../ui/Alert';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

import { capturePendingReferralCode, getPendingReferralCode } from '../../../../lib/referral';

export interface SavePlanScreenProps {
    /** "£12.50" a day, or the shortfall — already formatted and bidi-isolated. */
    dailyLabel: string;
    shortfall?: boolean;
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
     * left behind by the statement scan.
     */
    onBeforeAuth: () => Promise<void>;
    onBack: () => void;
    onViewPlan: () => void;
    onLogIn: () => void;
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
}: SavePlanScreenProps) {
    const insets = useSafeAreaInsets();
    const { signUp, signInWithApple, signInWithGoogle } = useAuth();

    const [showCode, setShowCode] = useState(false);
    const [codeError, setCodeError] = useState<string | null>(null);
    // Set only by the "I'm under 13" escape — continuing IS the affirmation.
    const [underAge, setUnderAge] = useState(false);
    const [showEmailForm, setShowEmailForm] = useState(false);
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

    /**
     * One field, two kinds of code. Neither can be checked while signed out, so
     * the typed string is tried BOTH ways and whichever one claims it wins:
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
     */
    const captureCode = async (): Promise<boolean> => {
        const typed = code.trim().toUpperCase();
        if (!typed) return true;
        if (typed.length < 4) {
            // The error lives inside the drawer, so a refusal has to open it —
            // otherwise sign-up just silently does nothing.
            setShowCode(true);
            setCodeError('Codes are at least 4 characters. Check it, or leave it blank to continue.');
            return false;
        }
        setCodeError(null);
        // A typed code always wins over an earlier deep link: the user just
        // told us explicitly whose invite this is.
        await capturePendingReferralCode(typed, 'typed'); // records referral_code_entered
        if (await getPendingReferralCode() === typed) onChangeCode?.('');
        return true;
    };

    const handleSocial = async (provider: 'apple' | 'google') => {
        if (!gateOk || busy) return;
        setError(null);
        setAuthFailed(false);
        setBusy(provider);
        setFailedProvider(provider);
        try {
            if (!await captureCode()) return;
            try { Analytics.signupMethodSelected({ method: provider }); } catch { /* best-effort */ }
            await onBeforeAuth();
            const { error: socialError } = provider === 'apple'
                ? await signInWithApple()
                : await signInWithGoogle();
            if (socialError) {
                setAuthFailed(true);
                setError(socialError.message || 'Sign-in failed. Please try again.');
            }
            // Success: the session lands via onAuthStateChange and the flow saves.
        } catch {
            setAuthFailed(true);
            setError('Sign-in could not complete. Please try again.');
        } finally {
            setBusy(null);
        }
    };

    const handleEmail = async () => {
        if (!canSubmitEmail || busy) return;
        setError(null);
        setBusy('email');
        try {
            if (!await captureCode()) return;
            try { Analytics.signupMethodSelected({ method: 'email' }); } catch { /* best-effort */ }
            await onBeforeAuth();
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

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader onBack={() => { if (!busyOrSaving) onBack(); }} />

            <KeyboardAvoidingView
                style={p.body}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView
                    style={p.scroll}
                    contentContainerStyle={[p.scrollContent, styles.content]}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Summary — stays "not saved yet" until the server confirms. */}
                    <View style={[p.panel, styles.summary]}>
                        <View style={styles.summaryText}>
                            <Text style={p.label}>Your plan · not saved yet</Text>
                            <View style={p.rowBaseline}>
                                <Text style={p.moneyMedium} translate={false}>{dailyLabel}</Text>
                                <Text style={[p.label, styles.summaryUnit]} translate={false}>
                                    {shortfall ? tf('short by {date}', { '{date}': endShort }) : tf('a day until {date}', { '{date}': endShort })}
                                </Text>
                            </View>
                            {beforeBills ? <Text style={p.labelAmber}>Before rent and bills</Text> : null}
                        </View>
                        <Text style={p.labelAccent} onPress={() => { if (!busyOrSaving) onViewPlan(); }} accessibilityRole="button">
                            View
                        </Text>
                    </View>

                    <View style={p.stack10}>
                        <Text style={p.h1}>Keep your week in view.</Text>
                        {signedIn ? (
                            <Text style={p.body16} translate={false}>
                                {tf(
                                    "You're signed in as {email}. Save this plan to your account and update it as you go.",
                                    { '{email}': signedInEmail ?? '' },
                                )}
                            </Text>
                        ) : (
                            <Text style={p.body16}>
                                Create an account to save your plan and update it as you go.
                            </Text>
                        )}
                    </View>

                    {signedIn ? creatorOffer : null}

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
                            <Text style={alertTextStyles.redAction}>
                                We couldn&apos;t save your plan just now. It&apos;s still on this screen —
                                try again in a moment.
                            </Text>
                        </PlanAlert>
                    ) : null}

                    {!signedIn && authFailed && !awaitingConfirm ? (
                        <AlertText tone="red">
                            Sign-in didn&apos;t complete. Your answers are still here; try again or use another method.
                        </AlertText>
                    ) : null}

                    {!signedIn && awaitingConfirm ? (
                        <View style={[p.card, styles.confirmCard]}>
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

                    {!signedIn && !awaitingConfirm ? (
                        <>
                            {underAge ? (
                                <View style={[p.card, styles.ineligibleCard]}>
                                    <Text style={p.bodyStrong}>
                                        Stash is for people aged 13 and over.
                                    </Text>
                                    <Text style={p.label}>
                                        You can&apos;t create an account yet. Your weekly estimate stays on
                                        the previous screen for as long as you keep the app open.
                                    </Text>
                                    <PlanButton
                                        title="Back to my week"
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
                            ) : (
                                <>
                                    <View style={p.stack14}>
                                        <Pressable
                                            style={styles.codeRow}
                                            onPress={() => setShowCode((open) => !open)}
                                            accessibilityRole="button"
                                            accessibilityState={{ expanded: showCode }}
                                            accessibilityLabel="Have a code?"
                                        >
                                            <Gift size={18} color={showCode ? accent.light : textToken.secondary} strokeWidth={1.75} />
                                            <View style={p.rowFill}>
                                                <Text style={showCode ? p.labelAccent : p.labelPrimary}>Have a code?</Text>
                                                {showCode ? null : (
                                                    <Text style={p.meta}>From a friend, or a creator</Text>
                                                )}
                                            </View>
                                            {showCode
                                                ? <ChevronUp size={16} color={accent.light} />
                                                : <ChevronDown size={16} color={textToken.secondary} />}
                                        </Pressable>

                                        {showCode ? (
                                            <View style={p.stack8}>
                                                <AuthField
                                                    label="Your code"
                                                    icon={Gift}
                                                    value={code}
                                                    onChangeText={(value: string) => {
                                                        onChangeCode?.(clampCodeInput(value));
                                                        setCodeError(null);
                                                    }}
                                                    placeholder="e.g. CREATOR01"
                                                    autoCapitalize="characters"
                                                    autoCorrect={false}
                                                    maxLength={32}
                                                    editable={!busyOrSaving}
                                                />
                                                <Text style={p.meta}>
                                                    A friend&apos;s invite code, or a creator code for a free month of
                                                    Pro. We&apos;ll work out which it is and keep it with your plan while
                                                    you create your account.
                                                </Text>
                                                {codeError ? <AuthError message={codeError} /> : null}
                                            </View>
                                        ) : null}
                                    </View>

                                    <View style={styles.methods}>
                                        <AuthSocialButtons
                                            onApple={() => void handleSocial('apple')}
                                            onGoogle={() => void handleSocial('google')}
                                            disabled={busyOrSaving}
                                        />
                                    </View>

                                    {!showEmailForm ? (
                                        <PlanButton
                                            title="Continue with email"
                                            onPress={() => { if (gateOk) setShowEmailForm(true); }}
                                            variant="quiet"
                                            disabled={!gateOk}
                                            style={styles.emailToggle}
                                        />
                                    ) : null}

                                    <Text style={[p.meta, p.center, styles.consentLine]}>
                                        By continuing you confirm you&apos;re 13 or over and agree to the{' '}
                                        <AuthInlineLink onPress={() => void Linking.openURL(LEGAL_URLS.terms)}>
                                            Terms of Service
                                        </AuthInlineLink>
                                        {' '}and{' '}
                                        <AuthInlineLink onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}>
                                            Privacy Policy
                                        </AuthInlineLink>.
                                    </Text>

                                    <PlanButton
                                        title="I'm under 13"
                                        onPress={() => setUnderAge(true)}
                                        variant="quiet"
                                    />

                                    {showEmailForm && gateOk ? (
                                        <>
                                            <AuthDivider />
                                            <View style={p.stack14}>
                                                <AuthField
                                                    label="Email"
                                                    icon={Mail}
                                                    value={email}
                                                    onChangeText={(v: string) => { setEmail(v); onSignupEmailChange(v); setError(null); }}
                                                    keyboardType="email-address"
                                                    autoCapitalize="none"
                                                    autoCorrect={false}
                                                    autoComplete="email"
                                                    placeholder="you@example.com"
                                                />
                                                <AuthField
                                                    label="Password"
                                                    icon={Lock}
                                                    secure
                                                    value={password}
                                                    onChangeText={(v: string) => { setPassword(v); setError(null); }}
                                                    autoCapitalize="none"
                                                    autoComplete="new-password"
                                                    placeholder="At least 8 characters"
                                                    returnKeyType="go"
                                                    onSubmitEditing={() => void handleEmail()}
                                                />
                                                <PlanButton
                                                    title="Create account"
                                                    onPress={() => void handleEmail()}
                                                    disabled={!canSubmitEmail || busyOrSaving}
                                                />
                                            </View>
                                        </>
                                    ) : null}
                                </>
                            )}
                        </>
                    ) : null}

                    {error ? <AuthError message={error} /> : null}
                </ScrollView>

                <PlanFooter>
                    {signedIn ? (
                        <PlanButton
                            title={saving ? 'Saving your plan…' : creatorOfferNeedsAction ? 'Redeem or skip your creator offer' : 'Save my plan'}
                            onPress={onSaveDirect}
                            disabled={saving || creatorOfferNeedsAction}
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
                    <Text style={[p.label, p.center]} onPress={() => { if (!busyOrSaving) onLogIn(); }} accessibilityRole="link">
                        Already have an account? <Text style={p.labelAccent}>Log in</Text>
                    </Text>
                </PlanFooter>
            </KeyboardAvoidingView>
        </View>
    );
}


const styles = StyleSheet.create({
    content: { gap: 20, paddingTop: 12 },
    summary: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    summaryText: { flex: 1, gap: 2 },
    summaryUnit: { marginLeft: 6 },
    confirmCard: { padding: 20, gap: 12 },
    confirmTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: textToken.primary },
    confirmAction: { height: 44 },
    confirmQuiet: { height: 36 },
    ineligibleCard: { padding: 16, gap: 8 },
    consentLine: { paddingHorizontal: 12 },
    codeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 44,
        paddingVertical: 6,
    },
    methods: { width: '100%' },
    emailToggle: { height: 40 },
});

export default SavePlanScreen;
