import { DrawerItem } from '@react-navigation/drawer';
import { CreditCard, LifeBuoy, User } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function CustomDrawerContent(props: any) {
    const insets = useSafeAreaInsets();

    return (
        <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
            <View className="px-6 py-8 border-b border-gray-900">
                <Text className="text-accent text-2xl font-bold">Stash AI</Text>
                <Text className="text-gray-500 text-sm mt-1">v1.0.0</Text>
            </View>

            <View className="flex-1 pt-4">
                <DrawerItem
                    label="Account Settings"
                    labelStyle={{ color: 'white', marginLeft: -16 }}
                    icon={({ color, size }) => <User size={size} color="white" />}
                    onPress={() => { }}
                    style={{ backgroundColor: 'transparent' }}
                />
                <DrawerItem
                    label="Link Bank"
                    labelStyle={{ color: 'white', marginLeft: -16 }}
                    icon={({ color, size }) => <CreditCard size={size} color="white" />}
                    onPress={() => { }}
                    style={{ backgroundColor: 'transparent' }}
                />
                <DrawerItem
                    label="Support"
                    labelStyle={{ color: 'white', marginLeft: -16 }}
                    icon={({ color, size }) => <LifeBuoy size={size} color="white" />}
                    onPress={() => { }}
                    style={{ backgroundColor: 'transparent' }}
                />
            </View>

            <View className="p-6 border-t border-gray-900">
                <Text className="text-gray-600 text-xs">© 2026 Stash AI Inc.</Text>
            </View>
        </View>
    );
}
