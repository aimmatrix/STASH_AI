import { Link, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { KeyboardDoneBar } from '../../components/KeyboardDoneBar';
import { SocialAuthButtons } from '../../components/SocialAuthButtons';
import { useAuth } from '../../context/AuthContext';
import { authStyles } from '../../styles/authStyles';

const INPUT_ACCESSORY_ID = 'signupInputs';

export default function SignupScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { signUp } = useAuth();
    const router = useRouter();

    const onEmailChange = useCallback((text: string) => setEmail(text), []);
    const onPasswordChange = useCallback((text: string) => setPassword(text), []);
    const onConfirmChange = useCallback((text: string) => setConfirmPassword(text), []);

    const handleSignup = async () => {
        setError(''); // Clear previous errors
        if (!email || !password || !confirmPassword) {
            setError('Please fill in all fields');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address');
            return;
        }

        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
        if (!passwordRegex.test(password)) {
            setError('Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character.');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setLoading(true);
        const { error: signUpError } = await signUp(email, password);
        setLoading(false);

        if (signUpError) {
            setError(signUpError.message);
        } else {
            // Redirect to email verification screen
            router.replace({ pathname: '/(auth)/verify-email', params: { email } });
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={authStyles.container}
        >
            <View style={authStyles.inner}>
                {/* Logo */}
                <View style={authStyles.logoContainer}>
                    <Image
                        source={require('../../pictures/Icon.png')}
                        style={authStyles.logo}
                    />
                    <Text style={styles.title}>Create Account</Text>
                    <Text style={authStyles.subtitle}>Join Stash AI today</Text>
                </View>

                {/* Social Sign-In */}
                <SocialAuthButtons onError={setError} />

                {/* Form */}
                <View style={authStyles.form}>
                    <TextInput
                        style={authStyles.input}
                        placeholder="Email"
                        placeholderTextColor="#666666"
                        value={email}
                        onChangeText={onEmailChange}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        autoCorrect={false}
                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        accessible={true}
                        accessibilityLabel="Email address"
                    />
                    <TextInput
                        style={authStyles.input}
                        placeholder="Password"
                        placeholderTextColor="#666666"
                        value={password}
                        onChangeText={onPasswordChange}
                        secureTextEntry
                        autoCorrect={false}
                        textContentType="newPassword"
                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        accessible={true}
                        accessibilityLabel="Password"
                    />
                    <TextInput
                        style={authStyles.input}
                        placeholder="Confirm Password"
                        placeholderTextColor="#666666"
                        value={confirmPassword}
                        onChangeText={onConfirmChange}
                        secureTextEntry
                        autoCorrect={false}
                        textContentType="newPassword"
                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        accessible={true}
                        accessibilityLabel="Confirm password"
                    />

                    {error ? (
                        <View style={authStyles.errorContainer}>
                            <Text style={authStyles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={[authStyles.button, loading && authStyles.buttonDisabled]}
                        onPress={handleSignup}
                        disabled={loading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Sign up"
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={authStyles.buttonText}>Create Account</Text>
                        )}
                    </Pressable>
                </View>

                {/* Footer */}
                <View style={authStyles.footer}>
                    <Text style={authStyles.footerText}>Already have an account? </Text>
                    <Link href="/(auth)/login" asChild>
                        <Pressable
                            accessible={true}
                            accessibilityRole="link"
                            accessibilityLabel="Sign in to existing account"
                        >
                            <Text style={authStyles.link}>Sign In</Text>
                        </Pressable>
                    </Link>
                </View>
            </View>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
});
