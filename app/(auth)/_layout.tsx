import { Stack } from 'expo-router';

export default function AuthLayout() {
    return (
        <Stack
            // Onboarding is the group's initial route: a fresh install opens
            // into the question flow (signup now sits at its end), so a back
            // gesture out of onboarding must not reveal a login screen behind
            // it. useProtectedRoute still sends known devices to login.
            initialRouteName="onboarding"
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#0b1220' },
            }}
        >
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="login" />
            <Stack.Screen name="signup" />
            <Stack.Screen name="verify-email" />
            <Stack.Screen name="forgot-password" />
            <Stack.Screen name="reset-password" />
        </Stack>
    );
}
