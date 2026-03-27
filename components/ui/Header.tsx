import { useRouter } from 'expo-router';
import { Calendar } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Header() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    return (
        <View
            style={{
                paddingTop: insets.top + 8,
                paddingBottom: 12,
                paddingHorizontal: 20,
                backgroundColor: '#111827',
                borderBottomWidth: 1,
                borderBottomColor: '#1F2937',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}
        >
            <Text
                style={{
                    color: '#FFFFFF',
                    fontSize: 20,
                    fontWeight: '800',
                    letterSpacing: 2,
                    fontFamily: 'Inter_700Bold',
                }}
            >
                STASH AI
            </Text>
            <Pressable
                onPress={() => router.push('/calendar')}
                hitSlop={12}
                style={({ pressed }) => ({
                    opacity: pressed ? 0.6 : 1,
                })}
            >
                <Calendar size={22} color="#10B981" />
            </Pressable>
        </View>
    );
}
