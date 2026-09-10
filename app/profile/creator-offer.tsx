import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CreatorPromoCard } from '../../components/CreatorPromoCard';
import { Text } from '../../components/Text';
import { StepHeader } from '../../components/onboarding/plan/ui/StepHeader';
import { planStyles as p } from '../../components/onboarding/plan/ui/planStyles';
import { useAuth } from '../../context/AuthContext';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';

export default function CreatorOfferScreen() {
  const { session } = useAuth();
  const [code, setCode] = useState('');
  return <SafeAreaView style={p.screen}>
    <Stack.Screen options={{ headerShown: false }} />
    <StepHeader onBack={() => safeGoBack(HOME_ROUTE)} />
    <ScrollView contentContainerStyle={p.scrollContent} keyboardShouldPersistTaps="handled">
      <View style={p.stack10}>
        <Text style={p.h1}>Your creator offer</Text>
        <Text style={p.body16}>Finish a redemption or check when your free access ends.</Text>
      </View>
      <CreatorPromoCard code={code} onChangeCode={setCode}
        userId={session?.user.is_anonymous ? null : session?.user.id ?? null} />
    </ScrollView>
  </SafeAreaView>;
}
