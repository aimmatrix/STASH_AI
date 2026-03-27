import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

interface ProGateProps {
  feature: string;
  description: string;
  children: React.ReactNode;
  isPro: boolean;
}

export function ProGate({ feature, description, children, isPro }: ProGateProps) {
  const router = useRouter();

  if (isPro) return <>{children}</>;

  return (
    <View style={styles.container}>
      <Text style={styles.lock}>🔒</Text>
      <Text style={styles.title}>{feature}</Text>
      <Text style={styles.description}>{description}</Text>
      <TouchableOpacity style={styles.button} onPress={() => router.push('/upgrade')}>
        <Text style={styles.buttonText}>Upgrade to Pro</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center', padding: 24, gap: 12,
    backgroundColor: '#F9FAFB', borderRadius: 16, margin: 16,
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  lock: { fontSize: 36 },
  title: { fontSize: 17, fontWeight: '700', color: '#111827', textAlign: 'center' },
  description: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 20 },
  button: {
    backgroundColor: '#10B981', paddingHorizontal: 24,
    paddingVertical: 13, borderRadius: 12, marginTop: 4,
  },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
