import * as AppleAuthentication from 'expo-apple-authentication';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';
import { border, radius, space, surface, text } from '../constants/designTokens';

type Props = {
    onError: (msg: string) => void;
};

/**
 * Apple + Google, stacked.
 *
 * The design shows them side by side in one 48pt row, which saves ~60pt — but
 * Apple's own `AppleAuthenticationButton` has to render at full width to stay
 * inside the Sign in with Apple guidelines, and swapping it for a custom chip
 * is the kind of thing App Store review pushes back on. The design file names
 * this stacked layout as the intended fallback.
 */
export function SocialAuthButtons({ onError }: Props) {
    const { signInWithGoogle, signInWithApple } = useAuth();
    const [googleLoading, setGoogleLoading] = useState(false);

    const handleGoogle = async () => {
        onError('');
        setGoogleLoading(true);
        try {
            const { error } = await signInWithGoogle();
            if (error) onError(error.message);
        } finally {
            setGoogleLoading(false);
        }
    };

    const handleApple = async () => {
        onError('');
        const { error } = await signInWithApple();
        if (error) onError(error.message);
    };

    return (
        <View style={styles.stack}>
            {Platform.OS === 'ios' && (
                <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                    cornerRadius={radius.control}
                    style={styles.apple}
                    onPress={handleApple}
                />
            )}

            <Pressable
                style={({ pressed }) => [styles.social, pressed && styles.socialPressed]}
                onPress={handleGoogle}
                disabled={googleLoading}
                accessible
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                accessibilityState={{ busy: googleLoading }}
            >
                {googleLoading ? (
                    <ActivityIndicator color={text.primary} />
                ) : (
                    <>
                        <Text style={styles.googleMark} translate={false}>G</Text>
                        <Text style={styles.socialLabel}>Continue with Google</Text>
                    </>
                )}
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    stack: {
        gap: space.socialGap,
    },
    apple: {
        width: '100%',
        height: 48,
    },
    social: {
        height: 48,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    socialPressed: {
        opacity: 0.7,
    },
    googleMark: {
        fontSize: 16,
        fontWeight: '700',
        lineHeight: 16,
        color: text.primary,
    },
    socialLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: text.primary,
    },
});
