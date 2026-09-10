import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CreatorPromoCard } from '../../components/CreatorPromoCard';
import { Text } from '../../components/Text';
import { StepHeader } from '../../components/onboarding/plan/ui/StepHeader';
import { planStyles as p } from '../../components/onboarding/plan/ui/planStyles';
import { text as textToken } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';

export default function CreatorOfferScreen() {
  const { session, isLoading } = useAuth();
  const [code, setCode] = useState('');
  const userId = session?.user.is_anonymous ? null : session?.user.id ?? null;
  return <SafeAreaView style={p.screen}>
    <Stack.Screen options={{ headerShown: false }} />
    <StepHeader onBack={() => safeGoBack(HOME_ROUTE)} />
    <ScrollView contentContainerStyle={p.scrollContent} keyboardShouldPersistTaps="handled">
      <View style={p.stack10}>
        <Text style={p.h1}>Your creator offer</Text>
        {/* Most people arriving here have no offer yet — the row that leads here
            is always shown — so the empty state has to read as an invitation,
            not as an unfinished task. */}
        <Text style={p.body16}>Enter a creator code, finish a redemption, or check when your free access ends.</Text>
      </View>
      {/* During cold-start hydration `session` is briefly null; rendering the card
          then would tell a signed-in user we'll keep their code "while you create
          your account". Wait for the real answer instead. */}
      {isLoading
        ? <View style={p.stack10}><ActivityIndicator color={textToken.muted} /></View>
        : <CreatorPromoCard code={code} onChangeCode={setCode} userId={userId} />}
    </ScrollView>
  </SafeAreaView>;
}
