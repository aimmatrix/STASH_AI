import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { graduationYearOptions } from '../lib/studentGraduationYear';
import { getStudentStatus, studentVerificationAction, type StudentStatus } from '../lib/studentVerification';
import { KeyboardSafeScroll } from './KeyboardSafeScroll';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';

export function StudentVerificationPanel({ onContinue }: { onContinue?: () => void }) {
    const { user } = useAuth();
    const [email, setEmail] = useState(user?.email ?? '');
    const [code, setCode] = useState('');
    const [challenge, setChallenge] = useState<string | null>(null);
    const [graduationYear, setGraduationYear] = useState<number | null>(null);
    const [institution, setInstitution] = useState<string | null>(null);
    const years = graduationYearOptions();
    const [status, setStatus] = useState<StudentStatus | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [retryAt, setRetryAt] = useState(0);
    const [now, setNow] = useState(Date.now());
    const inFlight = useRef(false);
    useEffect(() => {
        let cancelled = false;
        const load = () => getStudentStatus().then(value => {
            if (!cancelled) {
                setStatus(value);
                if (value.email) setEmail(value.email);
                if (value.graduationYear) setGraduationYear(value.graduationYear);
            }
        }).catch(() => {});
        void load();
        const subscription = AppState.addEventListener('change', next => { if (next === 'active') void load(); });
        return () => { cancelled = true; subscription.remove(); };
    }, [user?.id]);
    useEffect(() => {
        if (retryAt <= Date.now()) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [retryAt]);
    const run = async (verify: boolean) => {
        if (inFlight.current) return;
        inFlight.current = true; setBusy(true); setError('');
        try {
            const result = await studentVerificationAction(verify
                ? { action: 'verify', challengeId: challenge, code }
                : { action: 'request', email, graduationYear });
            if (verify) { setStatus(await getStudentStatus()); setChallenge(null); setCode(''); }
            else {
                setChallenge(result.challengeId);
                setInstitution(typeof result.institution === 'string' ? result.institution : null);
                setRetryAt(Date.now() + result.resendAfter * 1000); setNow(Date.now());
            }
        } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
        finally { inFlight.current = false; setBusy(false); }
    };
    const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
    return <KeyboardSafeScroll contentContainerStyle={styles.body}>
        <Text style={styles.title}>{status?.needsReverification ? 'Renew your student discount' : 'Student discount'}</Text>
        <Text style={styles.copy}>Verify your student email for discounted Stash monthly and yearly plans. Verification expires each 1 September. Verify again to qualify for another discounted period.</Text>
        <Text style={styles.copy}>Your Stash sign-in email stays the same. Already-paid subscription periods are honoured; future discounts depend on verification and the offer terms shown at checkout.</Text>
        {status?.eligible ? <View style={styles.card}>
            <Text style={styles.success}>Student email verified</Text>
            <Text style={styles.copy} translate={false}>{status.email}</Text>
            {!!status.institution && <Text style={styles.copy} translate={false}>{status.institution}</Text>}
            {!!status.graduationYear && <View style={styles.row}>
                <Text style={styles.copy}>Expected graduation</Text>
                <Text style={styles.copy} translate={false}>{String(status.graduationYear)}</Text>
            </View>}
            {!status.pricingEnabled && <Text style={styles.copy}>Your email is verified. Discounted plans will appear when student pricing becomes available.</Text>}
            <Text style={styles.copy}>Reverify by {status.validUntil?.slice(0, 10)}.</Text>
        </View> : <>
            <Text style={styles.label}>Student email</Text>
            <TextInput style={styles.input} value={email} onChangeText={value => { setEmail(value); setChallenge(null); setCode(''); setInstitution(null); }}
                editable={!busy} autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
                textContentType="emailAddress" accessibilityLabel="Student email" placeholder="you@university.ac.uk" />
            <Text style={styles.label}>Expected graduation year</Text>
            <View style={styles.years} accessibilityRole="radiogroup">
                {years.map(year => {
                    const selected = graduationYear === year;
                    return <Pressable key={year} style={[styles.year, selected && styles.yearSelected]} disabled={busy}
                        onPress={() => { setGraduationYear(year); setChallenge(null); setCode(''); }}
                        accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`Graduation year ${year}`}>
                        <Text style={[styles.yearText, selected && styles.yearTextSelected]} translate={false}>{String(year)}</Text>
                    </Pressable>;
                })}
            </View>
            {challenge && <>
                {institution
                    ? <View style={styles.row}>
                        <Text style={styles.copy}>Recognised as</Text>
                        <Text style={styles.institution} translate={false} accessibilityLabel={`Recognised institution ${institution}`}>{institution}</Text>
                    </View>
                    : <Text style={styles.copy}>This address is on a supported domain but we could not match it to a named institution. The code still verifies it.</Text>}
                <Text style={styles.copy}>Check your student inbox. The code expires in 10 minutes.</Text>
                <TextInput style={styles.input} value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))}
                    editable={!busy} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp"
                    maxLength={6} accessibilityLabel="Verification code" placeholder="Six-digit code" />
                <Pressable style={styles.button} disabled={busy || code.length !== 6} onPress={() => void run(true)} accessibilityRole="button">
                    <Text style={styles.buttonText}>Verify email</Text>
                </Pressable>
            </>}
            <Pressable style={styles.button} disabled={busy || remaining > 0 || !email.trim() || !graduationYear} onPress={() => void run(false)} accessibilityRole="button">
                <Text style={styles.buttonText}>{remaining > 0 ? `Resend in ${remaining}s` : challenge ? 'Resend code' : 'Send verification code'}</Text>
            </Pressable>
            <Text style={styles.copy}>Supported: .ac.uk, .edu and approved institutions. Your institution is read from the email domain, and the code proves you can open that inbox. One student email verifies one Stash account.</Text>
            <Text style={styles.copy}>Contact support if your student email is not recognised.</Text>
        </>}
        {busy && <ActivityIndicator color="#10B981" />}
        {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
        {onContinue && <Pressable style={styles.secondary} disabled={busy} onPress={onContinue} accessibilityRole="button">
            <Text style={styles.copy}>{status?.eligible ? 'Continue' : 'Continue without student discount'}</Text>
        </Pressable>}
    </KeyboardSafeScroll>;
}
const styles = StyleSheet.create({
    body: { padding: 24, paddingTop: 40, gap: 16, paddingBottom: 60 },
    title: { fontSize: 28, fontWeight: '700', color: '#F9FAFB' },
    copy: { fontSize: 14, lineHeight: 21, color: '#9CA3AF' },
    label: { color: '#F9FAFB', fontWeight: '600' },
    input: { backgroundColor: '#1F2937', color: '#F9FAFB', borderRadius: 12, padding: 16, minHeight: 52 },
    button: { backgroundColor: '#10B981', borderRadius: 12, padding: 16, alignItems: 'center' },
    buttonText: { color: '#071B13', fontWeight: '700' },
    secondary: { padding: 16, alignItems: 'center' },
    card: { padding: 20, backgroundColor: '#1F2937', borderRadius: 16, gap: 10 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'baseline' },
    institution: { fontSize: 14, lineHeight: 21, color: '#F9FAFB', fontWeight: '600', flexShrink: 1 },
    years: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    year: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#1F2937', minHeight: 44, justifyContent: 'center' },
    yearSelected: { backgroundColor: '#10B981' },
    yearText: { color: '#F9FAFB', fontWeight: '600' },
    yearTextSelected: { color: '#071B13' },
    success: { color: '#10B981', fontSize: 18, fontWeight: '600' },
    error: { color: '#FCA5A5' },
});
