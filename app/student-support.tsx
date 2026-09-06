import React, { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { Pressable } from '../components/Pressable';

export default function StudentSupportScreen() {
    const router = useRouter();
    const [institution, setInstitution] = useState('');
    const [message, setMessage] = useState('Hello, I am a student and my accommodation payment is due before my next funding payment. Could we discuss a payment schedule that matches my funding dates? Please let me know what information you need and whether there is any hardship support I can apply for. Thank you.');
    const open = async (url: string) => { try { await Linking.openURL(url); } catch { Alert.alert('Could not open link', 'Please try again.'); } };
    return <SafeAreaView style={styles.page}><Stack.Screen options={{ headerShown: false }} /><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.link}>Back</Text></Pressable>
        <Text style={styles.title}>Help with a funding gap</Text>
        <Text style={styles.body}>When essentials cost more than you have, a tighter budget may not close the gap. Your university or college money adviser can explain the support and payment options available to you.</Text>
        <Text style={styles.body}>Your university or college</Text>
        <TextInput style={styles.input} value={institution} onChangeText={setInstitution} placeholder="Institution name" placeholderTextColor="#94a3b8" accessibilityLabel="University or college name" />
        <Pressable accessibilityRole="button" disabled={!institution.trim()} onPress={() => void open(`https://www.google.com/search?q=${encodeURIComponent(institution.trim() + ' site:ac.uk student hardship fund money advice')}`)}><Text style={styles.link}>Find your institution’s support page</Text></Pressable>
        <Text style={styles.body}>This opens a web search. Check that the result is your institution’s official website and read its eligibility criteria.</Text>
        <Text style={styles.heading}>Ask about your rent dates</Text>
        <Text style={styles.body}>Edit this draft with your dates and amounts, then copy it into a message to your accommodation office. A different schedule is something to request, not a guarantee.</Text>
        <TextInput multiline style={[styles.input, { minHeight: 180, textAlignVertical: 'top' }]} value={message} onChangeText={setMessage} accessibilityLabel="Accommodation enquiry draft" />
        <Pressable accessibilityRole="button" onPress={async () => { try { await Clipboard.setStringAsync(message); Alert.alert('Copied', 'Review the recipient and send it when you are ready.'); } catch { Alert.alert('Could not copy', 'Please try again.'); } }}><Text style={styles.link}>Copy draft</Text></Pressable>
        <Text style={styles.heading}>Free support</Text>
        <Pressable accessibilityRole="link" onPress={() => void open('https://www.moneyhelper.org.uk/en/family-and-care/student-and-graduate-money')}><Text style={styles.link}>MoneyHelper: student and graduate money</Text></Pressable>
        <Pressable accessibilityRole="link" onPress={() => void open('https://www.trussell.org.uk/emergency-food')}><Text style={styles.link}>Trussell: emergency food and referrals</Text></Pressable>
        <Text style={styles.body}>Food-bank access and referrals depend on the provider. Your institution’s adviser can help you find the local route.</Text>
        <Pressable accessibilityRole="link" onPress={() => void open('https://www.gov.uk/student-visa')}><Text style={styles.link}>GOV.UK: Student visa conditions</Text></Pressable>
        <Text style={styles.body}>If you have a Student visa, check your individual work and public-funds conditions with your institution’s international adviser before changing work or applying for benefits.</Text>
    </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: '#0b1120' }, content: { padding: 20, gap: 18, paddingBottom: 48 },
    title: { color: '#f8fafc', fontSize: 28, fontWeight: '700' }, heading: { color: '#f8fafc', fontSize: 20, fontWeight: '600' },
    body: { color: '#cbd5e1', fontSize: 16, lineHeight: 24 }, link: { color: '#34d399', fontSize: 16, paddingVertical: 12 },
    input: { color: '#f8fafc', borderColor: '#475569', borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 48 },
});
