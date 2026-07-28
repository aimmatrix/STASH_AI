import { Stack } from 'expo-router';

export default function ChallengesLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#0B1120' },
            }}
        >
            <Stack.Screen name="index" />
            <Stack.Screen name="new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="[id]" />
        </Stack>
    );
}
