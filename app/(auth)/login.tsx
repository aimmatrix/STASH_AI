import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { AuthButton, AuthDivider, AuthError, AuthField } from '../../components/auth/AuthUI';
import { SocialAuthButtons } from '../../components/SocialAuthButtons';
import { useAuth } from '../../context/AuthContext';
import { accent, space, surface, text, type as typeScale } from '../../constants/designTokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hidePassword, setHidePassword] = useState(true);
    const { signIn } = useAuth();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const passwordRef = useRef<TextInput>(null);

    const onEmailChange = useCallback((t: string) => setEmail(t), []);
    const onPasswordChange = useCallback((t: string) => setPassword(t), []);

    const handleLogin = async () => {
        setError('');
        if (!email || !password) {
            setError('Please fill in all fields');
            return;
        }
        if (!EMAIL_RE.test(email)) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        try {
            const { error: signInError } = await signIn(email, password);
            if (signInError) setError(signInError.message);
        } finally {
            // signInWithPassword rethrows anything that isn't an AuthError, so
            // the reset has to happen in finally or the button never recovers.
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.flex}
            >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                    <ScrollView
                        contentContainerStyle={[
                            styles.scroll,
                            { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 },
                        ]}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.title}>Welcome back</Text>
                        <Text style={styles.subtitle}>Log in and your plan picks up where it left off.</Text>

                        <View style={styles.form}>
                            <AuthField
                                label="Email"
                                icon={Mail}
                                placeholder="you@email.com"
                                value={email}
                                onChangeText={onEmailChange}
                                autoCapitalize="none"
                                keyboardType="email-address"
                                autoComplete="email"
                                textContentType="emailAddress"
                                autoCorrect={false}
                                returnKeyType="next"
                                submitBehavior="submit"
                                onSubmitEditing={() => passwordRef.current?.focus()}
                                accessibilityLabel="Email address"
                            />
                            <View>
                                <AuthField
                                    ref={passwordRef}
                                    label="Password"
                                    icon={Lock}
                                    placeholder="Your password"
                                    value={password}
                                    onChangeText={onPasswordChange}
                                    secureTextEntry={hidePassword}
                                    autoCorrect={false}
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    textContentType="password"
                                    autoComplete="password"
                                    keyboardType={hidePassword ? 'default' : 'visible-password'}
                                    returnKeyType="go"
                                    onSubmitEditing={handleLogin}
                                    accessibilityLabel="Password"
                                    accessory={
                                        <Pressable
                                            onPress={() => setHidePassword((p) => !p)}
                                            hitSlop={10}
                                            accessible
                                            accessibilityRole="button"
                                            accessibilityLabel={hidePassword ? 'Show password' : 'Hide password'}
                                        >
                                            {hidePassword
                                                ? <EyeOff size={18} color={text.secondary} strokeWidth={1.5} />
                                                : <Eye size={18} color={text.secondary} strokeWidth={1.5} />}
                                        </Pressable>
                                    }
                                />
                                {/* Right-aligned under the field, per the mock —
                                    it belongs to the password, not the form. */}
                                <View style={styles.forgotRow}>
                                    <Pressable
                                        onPress={() => router.push('/(auth)/forgot-password')}
                                        hitSlop={8}
                                        accessible
                                        accessibilityRole="link"
                                        accessibilityLabel="Forgot password"
                                    >
                                        <Text style={styles.forgotText}>Forgot password?</Text>
                                    </Pressable>
                                </View>
                            </View>
                        </View>

                        <AuthError message={error} />

                        <AuthButton
                            label="Log in"
                            onPress={handleLogin}
                            loading={loading}
                            disabled={loading}
                            accessibilityLabel="Sign in"
                            style={styles.submit}
                        />

                        <View style={styles.dividerBlock}>
                            <AuthDivider />
                        </View>

                        <SocialAuthButtons onError={setError} />

                        <View style={styles.flexSpacer} />

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>New to Stash?</Text>
                            <Pressable
                                onPress={() => router.replace('/(auth)/signup')}
                                hitSlop={8}
                                accessible
                                accessibilityRole="link"
                                accessibilityLabel="Create an account"
                            >
                                <Text style={styles.footerLink}>Create an account</Text>
                            </Pressable>
                        </View>
                    </ScrollView>
                </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    flex: {
        flex: 1,
    },
    scroll: {
        flexGrow: 1,
        paddingHorizontal: space.screenH,
    },
    title: {
        ...typeScale.display,
        color: text.bright,
        marginTop: 40,
    },
    subtitle: {
        ...typeScale.body,
        color: text.secondary,
        marginTop: space.titleToSubtitle,
    },
    form: {
        marginTop: space.subtitleToControl,
        gap: space.fieldGap,
    },
    forgotRow: {
        alignItems: 'flex-end',
        paddingTop: 6,
    },
    forgotText: {
        fontSize: 13,
        fontWeight: '500',
        color: accent.light,
    },
    submit: {
        marginTop: space.controlToPrimary,
    },
    dividerBlock: {
        marginVertical: space.dividerBlock,
    },
    flexSpacer: {
        flex: 1,
        minHeight: 24,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        paddingTop: 16,
        paddingBottom: 8,
    },
    footerText: {
        fontSize: 14,
        color: text.secondary,
    },
    footerLink: {
        fontSize: 14,
        fontWeight: '600',
        color: accent.light,
    },
});
