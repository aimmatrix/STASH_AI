import * as AppleAuthentication from 'expo-apple-authentication';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { authStyles } from '../styles/authStyles';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';

type Props = {
    onError: (msg: string) => void;
};

export function SocialAuthButtons({ onError }: Props) {
    const { signInWithGoogle, signInWithApple } = useAuth();
    const [googleLoading, setGoogleLoading] = useState(false);
    const [, setAppleLoading] = useState(false);

    const handleGoogle = async () => {
        onError('');
        setGoogleLoading(true);
        const { error } = await signInWithGoogle();
        setGoogleLoading(false);
        if (error) onError(error.message);
    };

    const handleApple = async () => {
        onError('');
        setAppleLoading(true);
        const { error } = await signInWithApple();
        setAppleLoading(false);
        if (error) onError(error.message);
    };

    return (
        <View style={{ gap: 12 }}>
            {/* Google */}
            <Pressable
                style={[authStyles.socialButton, googleLoading && authStyles.buttonDisabled]}
                onPress={handleGoogle}
                disabled={googleLoading}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
            >
                {googleLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                ) : (
                    <>
                        <Text style={{ fontSize: 18, fontWeight: '700', color: '#FFFFFF', lineHeight: 20 }}>G</Text>
                        <Text style={authStyles.socialButtonText}>Continue with Google</Text>
                    </>
                )}
            </Pressable>

            {/* Apple — iOS only */}
            {Platform.OS === 'ios' && (
                <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    style={{ width: '100%', height: 50, borderRadius: 12 }}
                    onPress={handleApple}
                />
            )}

            {/* Divider */}
            <View style={authStyles.dividerRow}>
                <View style={authStyles.dividerLine} />
                <Text style={authStyles.dividerText}>or</Text>
                <View style={authStyles.dividerLine} />
            </View>
        </View>
    );
}
