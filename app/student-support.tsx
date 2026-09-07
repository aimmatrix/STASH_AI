// app/student-support.tsx
//
// "Help with a funding gap" — gets a student to their university's money
// adviser with a draft message ready to send. Two views on one route:
//   form  → university, what's happening, free support links
//   draft → the generated message (editable) with Copy pinned at the bottom
// Design: docs/design/student-money (Main + DraftReady artboards).

import { ArrowLeft, Building2, ChevronRight, Copy, ExternalLink, FileText, LifeBuoy, ShoppingBag } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { Pressable } from '../components/Pressable';
import { accent, border, radius, surface, text, type } from '../constants/designTokens';
import { translateUiString as tr } from '../lib/i18n/translationStore';
import { buildStudentSupportDraft } from '../lib/studentSupportDraft';

const SUPPORT_LINKS = [
    { title: 'MoneyHelper', subtitle: 'Student and graduate money', url: 'https://www.moneyhelper.org.uk/en/family-and-care/student-and-graduate-money', Icon: LifeBuoy },
    { title: 'Trussell', subtitle: 'Emergency food and referrals', url: 'https://www.trussell.org.uk/emergency-food', Icon: ShoppingBag },
    { title: 'GOV.UK', subtitle: 'Student visa conditions', url: 'https://www.gov.uk/student-visa', Icon: FileText },
] as const;

export default function StudentSupportScreen() {
    const router = useRouter();
    const [institution, setInstitution] = useState('');
    const [situation, setSituation] = useState('');
    const [paymentDue, setPaymentDue] = useState('');
    const [nextFunding, setNextFunding] = useState('');
    const [request, setRequest] = useState('');
    const [message, setMessage] = useState('');
    const [view, setView] = useState<'form' | 'draft'>('form');
    const open = async (url: string) => { try { await Linking.openURL(url); } catch { Alert.alert(tr('Could not open link'), tr('Please try again.')); } };
    const generate = () => { setMessage(buildStudentSupportDraft({ institution, situation, paymentDue, nextFunding, request })); setView('draft'); };
    const createDraft = () => {
        if (message) Alert.alert(tr('Replace your draft?'), tr('This replaces any edits you made to the draft with your current answers.'), [{ text: tr('Keep draft'), style: 'cancel', onPress: () => setView('draft') }, { text: tr('Replace'), onPress: generate }]);
        else generate();
    };
    const copy = async () => { try { await Clipboard.setStringAsync(message); Alert.alert(tr('Copied'), tr('Your draft is ready to paste.')); } catch { Alert.alert(tr('Could not copy'), tr('Please try again.')); } };

    const header = (
        // Every pushed screen renders its OWN back button.
        <View style={styles.header}>
            <Pressable onPress={() => (view === 'draft' ? setView('form') : router.back())} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Back')} style={styles.iconBtn}>
                <ArrowLeft size={20} color={text.primary} />
            </Pressable>
        </View>
    );

    if (view === 'draft') {
        return <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            {header}
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <View style={styles.titleBlock}>
                    <Text style={styles.h1}>Your draft</Text>
                    <Text style={styles.body}>Read it through and change anything before you send it to your support or accommodation team.</Text>
                </View>
                <View style={styles.panel}>
                    <View style={styles.panelTop}>
                        <View style={styles.pill}><Text style={styles.pillText}>READY TO SEND</Text></View>
                        <Text style={styles.meta}>Tap to edit</Text>
                    </View>
                    <TextInput multiline scrollEnabled={false} style={styles.draftInput} value={message} onChangeText={setMessage} accessibilityLabel={tr('Student support enquiry draft')} />
                </View>
                <Text style={styles.meta}>Nothing is sent from this app.</Text>
            </ScrollView>
            <View style={styles.footer}>
                <Pressable style={styles.primary} onPress={() => void copy()} accessibilityRole="button">
                    <Copy size={18} color={accent.onAccent} />
                    <Text style={styles.primaryText}>Copy draft</Text>
                </Pressable>
                <Pressable style={styles.quiet} onPress={() => setView('form')} accessibilityRole="button"><Text style={styles.quietText}>Update from my answers</Text></Pressable>
            </View>
        </SafeAreaView>;
    }

    const canCreate = !!situation.trim();
    return <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        {header}
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.titleBlock}>
                <Text style={styles.h1}>Help with a funding gap</Text>
                <Text style={styles.body}>When essentials cost more than you have, a tighter budget won't close it. Your university's money adviser can. This gets you to them with a draft ready to send.</Text>
            </View>

            <View style={styles.section}>
                <Text style={styles.eyebrow}>YOUR UNIVERSITY</Text>
                <View style={styles.card}>
                    <View style={styles.field}>
                        <Building2 size={18} color={text.muted} />
                        <TextInput style={styles.input} value={institution} onChangeText={setInstitution} placeholder='University or college' placeholderTextColor={text.weekday} accessibilityLabel={tr('University or college name')} />
                    </View>
                    <Pressable style={[styles.secondary, !institution.trim() && styles.off]} disabled={!institution.trim()} accessibilityRole="button"
                        onPress={() => void open(`https://www.google.com/search?q=${encodeURIComponent(institution.trim() + ' site:ac.uk student hardship fund money advice')}`)}>
                        <Text style={styles.secondaryText}>Find its support page</Text>
                        <ExternalLink size={16} color={accent.light} />
                    </Pressable>
                    <Text style={styles.meta}>Opens a web search. Check it's the official site and read its eligibility criteria.</Text>
                </View>
            </View>

            <View style={styles.section}>
                <Text style={styles.eyebrow}>WHAT'S HAPPENING</Text>
                <View style={styles.card}>
                    <View style={[styles.field, styles.fieldTall]}>
                        <TextInput multiline style={[styles.input, styles.inputTall]} value={situation} onChangeText={setSituation} placeholder='What has changed, and how is it affecting rent, food or travel?' placeholderTextColor={text.weekday} accessibilityLabel={tr('Your funding situation')} />
                    </View>
                    <View style={styles.field}>
                        <TextInput style={styles.input} value={paymentDue} onChangeText={setPaymentDue} placeholder="What's due, and when" placeholderTextColor={text.weekday} accessibilityLabel={tr('Upcoming essential payment')} />
                        <Text style={styles.meta}>Optional</Text>
                    </View>
                    <View style={styles.field}>
                        <TextInput style={styles.input} value={nextFunding} onChangeText={setNextFunding} placeholder='Next funding, and when' placeholderTextColor={text.weekday} accessibilityLabel={tr('Next expected funding')} />
                        <Text style={styles.meta}>Optional</Text>
                    </View>
                    <View style={styles.field}>
                        <TextInput style={styles.input} value={request} onChangeText={setRequest} placeholder='What would help' placeholderTextColor={text.weekday} accessibilityLabel={tr('Support you would like')} />
                        <Text style={styles.meta}>Optional</Text>
                    </View>
                    <Text style={styles.meta}>Your own words are enough. No account numbers or documents needed.</Text>
                </View>
                <Pressable style={[styles.primary, !canCreate && styles.off]} disabled={!canCreate} onPress={createDraft} accessibilityRole="button">
                    <Text style={styles.primaryText}>{message ? 'Update my draft' : 'Create my draft'}</Text>
                </Pressable>
            </View>

            <View style={styles.section}>
                <Text style={styles.eyebrow}>FREE SUPPORT</Text>
                <View style={[styles.card, styles.listCard]}>
                    {SUPPORT_LINKS.map(({ title, subtitle, url, Icon }, i) => (
                        <Pressable key={url} style={[styles.row, i > 0 && styles.rowDivider]} accessibilityRole="link" onPress={() => void open(url)}>
                            <View style={styles.rowIcon}><Icon size={18} color={accent.light} /></View>
                            <View style={styles.rowText}>
                                <Text style={styles.rowTitle} translate={false}>{title}</Text>
                                <Text style={styles.label}>{subtitle}</Text>
                            </View>
                            <ChevronRight size={18} color={text.weekday} />
                        </Pressable>
                    ))}
                </View>
                <Text style={styles.meta}>On a Student visa? Check your work and public-funds conditions with your international adviser before changing work or applying for benefits.</Text>
            </View>
        </ScrollView>
    </SafeAreaView>;
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: surface.screen },
    header: { height: 44, paddingHorizontal: 24, justifyContent: 'center' },
    iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center', marginLeft: -4 },
    content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40, gap: 20 },
    titleBlock: { gap: 10 },
    h1: { ...type.display, color: text.primary, fontFamily: 'Inter_700Bold' },
    body: { fontSize: 16, lineHeight: 23, color: text.secondary, fontFamily: 'Inter_400Regular' },
    label: { ...type.label, color: text.secondary, fontFamily: 'Inter_400Regular' },
    meta: { fontSize: 12, lineHeight: 16, color: text.muted, fontFamily: 'Inter_400Regular' },
    eyebrow: { ...type.label, color: accent.light, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.2 },
    section: { gap: 10 },
    card: { backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, borderRadius: radius.panel, padding: 16, gap: 10 },
    listCard: { paddingVertical: 2, gap: 0 },
    panel: { backgroundColor: surface.panel, borderWidth: 1, borderColor: border.accent, borderRadius: radius.panel, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 14, gap: 12 },
    panelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pill: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: accent.washStrong, justifyContent: 'center' },
    pillText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: accent.light, letterSpacing: 0.3 },
    draftInput: { fontSize: 16, lineHeight: 23, color: text.primary, fontFamily: 'Inter_400Regular', textAlignVertical: 'top', padding: 0, minHeight: 200 },
    field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: radius.control, backgroundColor: surface.screen, borderWidth: 1, borderColor: border.hairline, paddingHorizontal: 16 },
    fieldTall: { alignItems: 'flex-start', paddingVertical: 12, minHeight: 120 },
    input: { flex: 1, fontSize: 16, color: text.primary, fontFamily: 'Inter_400Regular', paddingVertical: 12 },
    inputTall: { minHeight: 92, lineHeight: 23, textAlignVertical: 'top', paddingVertical: 0 },
    primary: { height: 52, borderRadius: radius.control, backgroundColor: accent.base, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
    primaryText: { ...type.button, color: accent.onAccent, fontFamily: 'Inter_600SemiBold' },
    secondary: { height: 48, borderRadius: radius.control, backgroundColor: accent.wash, borderWidth: 1, borderColor: border.accentStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    secondaryText: { ...type.button, color: accent.light, fontFamily: 'Inter_600SemiBold' },
    quiet: { height: 44, alignItems: 'center', justifyContent: 'center' },
    quietText: { ...type.button, fontWeight: '500', color: text.secondary, fontFamily: 'Inter_400Regular' },
    off: { opacity: 0.45 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
    rowDivider: { borderTopWidth: 1, borderTopColor: border.divider },
    rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center' },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { fontSize: 16, lineHeight: 21, color: text.primary, fontFamily: 'Inter_600SemiBold' },
    footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8, gap: 6, borderTopWidth: 1, borderTopColor: border.divider },
});
