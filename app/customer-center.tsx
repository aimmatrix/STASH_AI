import React from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import RevenueCatUI from 'react-native-purchases-ui';
import { useRouter } from 'expo-router';

export default function CustomerCenterScreen() {
  const router = useRouter();

  React.useEffect(() => {
    presentCenter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const presentCenter = async () => {
    try {
      await RevenueCatUI.presentCustomerCenter();
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Could not open subscription management.');
      router.back();
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.text}>Opening subscription settings...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  text: { color: '#6B7280', fontSize: 14 },
});
