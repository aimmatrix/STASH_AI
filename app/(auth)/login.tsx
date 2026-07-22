import { Link } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SocialAuthButtons } from '../../components/SocialAuthButtons';
import { useAuth } from '../../context/AuthContext';
import { authStyles } from '../../styles/authStyles';

export default function LoginScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hidePassword, setHidePassword] = useState(true);
    const { signIn } = useAuth();
    const passwordRef = useRef<TextInput>(null);

    const onEmailChange = useCallback((text: string) => setEmail(text), []);
    const onPasswordChange = useCallback((text: string) => setPassword(text), []);

    const handleLogin = async () => {
        setError('');
        if (!email || !password) {
            setError('Please fill in all fields');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        const { error: signInError } = await signIn(email, password);
        setLoading(false);

        if (signInError) {
            setError(signInError.message);
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={authStyles.container}
        >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                <View style={authStyles.inner}>
                    {/* Hero — same brand moment as the signup entry screen. */}
                    <View style={authStyles.logoContainer}>
                        <Image
                            source={require('../../assets/images/logo-mark.png')}
                            style={authStyles.logo}
                        />
                        <Text style={authStyles.heroKicker}>Stash AI</Text>
                        <Text style={authStyles.title}>Welcome back</Text>
                        <Text style={authStyles.heroValueLine}>
                            Pick up right where you left off.
                        </Text>
                    </View>

                    {/* Social Sign-In */}
                    <SocialAuthButtons onError={setError} />

                    <View style={authStyles.dividerRow}>
                        <View style={authStyles.dividerLine} />
                        <Text style={authStyles.dividerText}>or log in with email</Text>
                        <View style={authStyles.dividerLine} />
                    </View>

                    {/* Form */}
                    <View style={authStyles.form}>
                        <TextInput
                            style={authStyles.input}
                            placeholder="Email"
                            placeholderTextColor="#6B7280"
                            value={email}
                            onChangeText={onEmailChange}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            autoCorrect={false}
                            returnKeyType="next"
                            submitBehavior="submit"
                            onSubmitEditing={() => passwordRef.current?.focus()}
                            accessible={true}
                            accessibilityLabel="Email address"
                        />
                        <View style={authStyles.inputRow}>
                            <TextInput
                                ref={passwordRef}
                                style={authStyles.inputField}
                                placeholder="Password"
                                placeholderTextColor="#6B7280"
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
                                accessible={true}
                                accessibilityLabel="Password"
                            />
                            <Pressable
                                style={authStyles.inputToggle}
                                onPress={() => setHidePassword((prev) => !prev)}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={hidePassword ? 'Show password' : 'Hide password'}
                            >
                                <Text style={authStyles.inputToggleText}>
                                    {hidePassword ? 'Show' : 'Hide'}
                                </Text>
                            </Pressable>
                        </View>

                        {error ? (
                            <View style={authStyles.errorContainer}>
                                <Text style={authStyles.errorText}>{error}</Text>
                            </View>
                        ) : null}

                        <Pressable
                            style={[authStyles.button, loading && authStyles.buttonDisabled]}
                            onPress={handleLogin}
                            disabled={loading}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Sign in"
                        >
                            {loading ? (
                                <ActivityIndicator color="#000000" />
                            ) : (
                                <Text style={authStyles.buttonText}>Log In</Text>
                            )}
                        </Pressable>
                    </View>

                    {/* Forgot Password */}
                    <View style={styles.forgotRow}>
                        <Link href="/(auth)/forgot-password" asChild>
                            <Pressable
                                accessible={true}
                                accessibilityRole="link"
                                accessibilityLabel="Forgot password"
                            >
                                <Text style={authStyles.link}>Forgot Password?</Text>
                            </Pressable>
                        </Link>
                    </View>

                    {/* Footer — auth-first onboarding: new users start at the
                        signup entry screen, then flow into /(auth)/onboarding
                        once the session exists. */}
                    <View style={authStyles.footer}>
                        <Text style={authStyles.footerText}>New to Stash? </Text>
                        <Link href="/(auth)/signup" asChild>
                            <Pressable
                                accessible={true}
                                accessibilityRole="link"
                                accessibilityLabel="Create an account"
                            >
                                <Text style={authStyles.link}>Create an account</Text>
                            </Pressable>
                        </Link>
                    </View>
                </View>
            </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    forgotRow: {
        alignItems: 'center',
        marginTop: 12,
    },
});
