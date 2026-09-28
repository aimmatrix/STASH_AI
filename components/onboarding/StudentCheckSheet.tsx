// components/onboarding/StudentCheckSheet.tsx
//
// The onboarding offer's student check (canvas board 7b). Opens only when the
// £3.99 student plan is on offer and the viewer is not yet a verified student.
// Uni email + finishing year → a 6-digit code → verified, then the parent buys
// straight away, so the code screen's one button says what the whole tap does
// ("Start my free week").
//
// Same server calls as components/StudentVerificationPanel.tsx (the Profile
// route): `request` needs the graduation year, which the design did not show;
// it is one row of year chips under the email.

import { Mail, ShieldCheck } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { translateUiString } from '../../lib/i18n/translationStore';
import { graduationYearOptions } from '../../lib/studentGraduationYear';
import { getStudentStatus, studentVerificationAction, type StudentStatus } from '../../lib/studentVerification';
import { Text } from '../Text';
import { Chip } from './plan/ui/Chip';
import { PlanButton } from './plan/ui/PlanFooter';
import { PlanField } from './plan/ui/PlanField';
import { PlanSheet } from './plan/ui/PlanSheet';
import { tf } from './plan/ui/format';
import { planStyles as p } from './plan/ui/planStyles';

/** A degree is rarely more than five years away; the server allows eight. */
const YEAR_CHOICES = 5;

export interface StudentCheckSheetProps {
    visible: boolean;
    onClose(): void;
    /** The code checked out; `status` is the fresh server answer. */
    onVerified(status: StudentStatus): void;
    /** "Not a student?": switch the offer to the regular plan. */
    onNotStudent(): void;
    /** Label of the code step's button, e.g. "Start my free week". */
    confirmLabel: string;
    /** The regular monthly price for the way out, or null to hide it. */
    regularPrice: string | null;
    /** The parent is buying: keep the sheet still. */
    purchasing: boolean;
    onCodeSent?(): void;
}

export function StudentCheckSheet({
    visible, onClose, onVerified, onNotStudent, confirmLabel, regularPrice, purchasing, onCodeSent,
}: StudentCheckSheetProps) {
    const { user } = useAuth();
    const [email, setEmail] = useState('');
    const [year, setYear] = useState<number | null>(null);
    const [challenge, setChallenge] = useState<string | null>(null);
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const inFlight = useRef(false);
    const years = graduationYearOptions().slice(0, YEAR_CHOICES);

    // A uni address used to sign up is the likely answer; start there, once,
    // so clearing the field leaves it clear.
    const prefilled = useRef(false);
    useEffect(() => {
        const signUpEmail = user?.email ?? '';
        if (!visible || prefilled.current) return;
        prefilled.current = true;
        if (/\.(ac\.uk|edu)$/i.test(signUpEmail)) setEmail(signUpEmail);
    }, [visible, user?.email]);

    const run = async (verify: boolean) => {
        if (inFlight.current) return;
        inFlight.current = true;
        setBusy(true);
        setError('');
        try {
            if (verify) {
                await studentVerificationAction({ action: 'verify', challengeId: challenge, code });
                const status = await getStudentStatus();
                if (!status.eligible) throw new Error(translateUiString('Please try again.'));
                onVerified(status);
            } else {
                const result = await studentVerificationAction({ action: 'request', email: email.trim(), graduationYear: year });
                setChallenge(typeof result?.challengeId === 'string' ? result.challengeId : null);
                setCode('');
                onCodeSent?.();
            }
        } catch (e) {
            setError(e instanceof Error && e.message ? e.message : translateUiString('Please try again.'));
        } finally {
            inFlight.current = false;
            setBusy(false);
        }
    };

    const locked = busy || purchasing;
    const close = () => { if (!locked) onClose(); };

    return (
        <PlanSheet
            visible={visible}
            onClose={close}
            title={challenge ? 'Enter your code' : 'Check you’re a student'}
        >
            {challenge ? (
                <>
                    <Text style={p.body16} translate={false}>{tf('We sent it to {email}', { '{email}': email.trim() })}</Text>
                    <PlanField
                        icon={ShieldCheck}
                        value={code}
                        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit code"
                        keyboardType="number-pad"
                        textContentType="oneTimeCode"
                        autoComplete="sms-otp"
                        maxLength={6}
                        editable={!locked}
                        active
                    />
                    {error ? <Text style={p.labelDanger} accessibilityLiveRegion="polite" translate={false}>{error}</Text> : null}
                    <PlanButton
                        title={confirmLabel}
                        rawTitle
                        onPress={() => void run(true)}
                        disabled={locked || code.length !== 6}
                    />
                    {locked ? null : (
                        <PlanButton
                            title="Use a different email"
                            variant="quiet"
                            onPress={() => { setChallenge(null); setCode(''); setError(''); }}
                        />
                    )}
                </>
            ) : (
                <>
                    <Text style={p.body16}>Use your uni email. We’ll send you a 6-digit code.</Text>
                    <PlanField
                        icon={Mail}
                        value={email}
                        onChangeText={(v) => { setEmail(v); setError(''); }}
                        placeholder="Uni email"
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!locked}
                    />
                    <View style={p.stack10}>
                        <Text style={p.label}>When do you finish uni?</Text>
                        <View style={p.wrapRow}>
                            {years.map((y) => (
                                <Chip
                                    key={y}
                                    label={String(y)}
                                    rawLabel
                                    hideCheck
                                    selected={year === y}
                                    onPress={() => setYear(y)}
                                />
                            ))}
                        </View>
                    </View>
                    {error ? <Text style={p.labelDanger} accessibilityLiveRegion="polite" translate={false}>{error}</Text> : null}
                    <PlanButton
                        title="Send me a code"
                        onPress={() => void run(false)}
                        disabled={locked || !email.trim() || year === null}
                    />
                    {regularPrice && !locked ? (
                        <PlanButton
                            title={tf('Not a student? Pro is {price} a month', { '{price}': regularPrice })}
                            rawTitle
                            variant="quiet"
                            onPress={onNotStudent}
                        />
                    ) : null}
                </>
            )}
        </PlanSheet>
    );
}

export default StudentCheckSheet;
