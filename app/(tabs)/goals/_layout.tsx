import { Stack } from 'expo-router';

export default function GoalsLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#111827' },
            }}
        >
            <Stack.Screen name="index" />
            <Stack.Screen
                name="new"
                options={{
                    presentation: 'modal',
                }}
            />
            <Stack.Screen
                name="new-event"
                options={{
                    presentation: 'modal',
                }}
            />
            <Stack.Screen name="[id]" />
        </Stack>
    );
}
