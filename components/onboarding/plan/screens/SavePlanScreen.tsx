// components/onboarding/plan/screens/SavePlanScreen.tsx
//
// The account step — deliberately the LAST thing, after the student has already
// seen their number. The plan is on the device from Q1, so nothing here can
// lose it: sign-in, email confirmation and the server save are three separate
// steps with three separate failure states, and the summary card keeps saying
// "not saved yet" until the server has actually confirmed.
//
// Eligibility is a segmented 13+ question plus a separate consent checkbox.
// Both must be set before ANY method — Apple included — is enabled. "No" shows
// the ineligible card and leaves the estimate one screen back.
//
// One subtlety: the statement scan may have established an ANONYMOUS Supabase
// session before we got here. Signing up on top of it would attach the plan to
// the wrong identity, so `onBeforeAuth` signs it out first. The draft lives on
// the device, so nothing is lost by doing so.

import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { text as textToken } from '../../../../constants/designTokens';
import { LEGAL_URLS } from '../../../../constants/Legal';
import { useAuth } from '../../../../context/AuthContext';
import { friendlySignUpError, isValidEmail, isValidPassword } from '../../../../lib/authValidation';
import { supabase } from '../../../../lib/supabase';
import { Text } from '../../../Text';
import {
    AuthCheckbox,
    AuthDivider,
    AuthError,
    AuthField,
    AuthInlineLink,
    AuthSocialButtons,
} from '../../../auth/AuthUI';
import { Pressable } from '../../../Pressable';
import { AlertText, alertTextStyles, Alert as PlanAlert } from '../ui/Alert';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

import { capturePendingReferralCode, getPendingReferralCode } from '../../../../lib/referral';

import { Lock, Mail } from 'lucide-react-native';

export interface SavePlanScreenProps {
    /** "£95" — already formatted and bidi-isolated. */
    weeklyLabel: string;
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
    weeklyLabel,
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

    const [inviteCode, setInviteCode] = useState('');
    const [showInviteCode, setShowInviteCode] = useState(false);
    const [inviteError, setInviteError] = useState<string | null>(null);
    const [eligible, setEligible] = useState<'yes' | 'no' | null>(null);
    const [consent, setConsent] = useState(false);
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

    const gateOk = eligible === 'yes' && consent;
    const canSubmitEmail = gateOk && isValidEmail(email) && isValidPassword(password);

    const captureInvite = async (): Promise<boolean> => {
        if (!inviteCode.trim()) return true;
        const code = inviteCode.trim().toUpperCase();
        if (!/^[A-HJ-NP-Z2-9]{6,16}$/.test(code)) {
            setInviteError('Check your invite code, or leave it blank to continue.');
            return false;
        }
        // Preserve the first invitation, including an existing deep link.
        const existing = await getPendingReferralCode();
        if (existing) return true;
        await capturePendingReferralCode(code, 'typed');
        if (await getPendingReferralCode() !== code) {
            setInviteError('Could not save your invite code. Try again or leave it blank.');
            return false;
        }
        setInviteError(null);
        return true;
    };

    const handleSocial = async (provider: 'apple' | 'google') => {
        if (!gateOk || busy) return;
        setError(null);
        setAuthFailed(false);
        setBusy(provider);
        setFailedProvider(provider);
        try {
            if (!await captureInvite()) return;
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
            if (!await captureInvite()) return;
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
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
                                <Text style={p.moneyMedium} translate={false}>{weeklyLabel}</Text>
                                <Text style={[p.label, styles.summaryUnit]} translate={false}>
                                    {shortfall ? tf('short by {date}', { '{date}': endShort }) : tf('/ week until {date}', { '{date}': endShort })}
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

                    {creatorOffer}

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
                            <View style={p.stack10}>
                                <Text style={p.labelPrimary}>Are you 13 or over?</Text>
                                <View style={p.segment}>
                                    <SegmentOption
                                        label="Yes, I'm 13 or over"
                                        selected={eligible === 'yes'}
                                        onPress={() => setEligible('yes')}
                                    />
                                    <SegmentOption
                                        label="No"
                                        selected={eligible === 'no'}
                                        onPress={() => setEligible('no')}
                                    />
                                </View>
                            </View>

                            {eligible === 'no' ? (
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
                                </View>
                            ) : (
                                <>
                                    <AuthCheckbox
                                        checked={consent}
                                        onToggle={() => setConsent((prev) => !prev)}
                                        label="I agree to the Terms of Service and Privacy Policy"
                                    >
                                        I agree to the{' '}
                                        <AuthInlineLink onPress={() => void Linking.openURL(LEGAL_URLS.terms)}>
                                            Terms of Service
                                        </AuthInlineLink>
                                        {' '}and{' '}
                                        <AuthInlineLink onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}>
                                            Privacy Policy
                                        </AuthInlineLink>
                                    </AuthCheckbox>

                                    <AuthInlineLink onPress={() => setShowInviteCode(!showInviteCode)}>Have an invite code?</AuthInlineLink>
                                    {showInviteCode ? <View style={p.stack14}>
                                        <AuthField label="Invite code (optional)" icon={Mail} value={inviteCode}
                                            onChangeText={value => { setInviteCode(value); setInviteError(null); }}
                                            autoCapitalize="characters" autoCorrect={false} maxLength={16} editable={!busy} />
                                        {inviteError ? <AuthError message={inviteError} /> : null}
                                    </View> : null}
                                    <View style={styles.methods} pointerEvents={gateOk ? 'auto' : 'none'}>
                                        <View style={!gateOk && styles.methodsOff}>
                                            <AuthSocialButtons
                                                onApple={() => void handleSocial('apple')}
                                                onGoogle={() => void handleSocial('google')}
                                                disabled={!gateOk || busyOrSaving}
                                            />
                                        </View>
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

                                    {!gateOk ? (
                                        <Text style={[p.label, p.center]}>
                                            Confirm you&apos;re 13 or over and accept the terms to continue.
                                        </Text>
                                    ) : null}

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

function SegmentOption({
    label,
    selected,
    onPress,
}: {
    label: string;
    selected: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            style={[p.segmentOption, selected && p.segmentOptionOn]}
            onPress={onPress}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
        >
            <Text style={[p.segmentText, selected && p.segmentTextOn]}>{label}</Text>
        </Pressable>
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
    methods: { width: '100%' },
    methodsOff: { opacity: 0.45 },
    emailToggle: { height: 40 },
});

export default SavePlanScreen;
