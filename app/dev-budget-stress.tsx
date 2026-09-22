import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { ShoppingButton, SC, ss } from '../components/shopping/ui';
import { surface } from '../constants/designTokens';
import { buildPersonality, type RawTxn } from '../supabase/functions/_shared/personality';
import { buildRestructureProposal } from '../lib/budgetRestructure';

type Scenario = 1 | 2 | 3 | 'seasonal';
function monthHistory(date: string, food: number): RawTxn[] {
    return [
        ...Array.from({ length: 12 }, () => ({ amount: -food / 12, category: 'Food', created_at: date })),
        ...Object.entries({ Housing: -1000, Bills: -200, Transport: -100, Shopping: -100, Income: 3000 })
            .map(([category, amount]) => ({ amount, category, created_at: date })),
    ];
}
function dummyHistory(scenario: Scenario): RawTxn[] {
    if (scenario === 'seasonal') {
        return Array.from({ length: 36 }, (_, index) => {
            const date = new Date(Date.UTC(2023, 11 + index, 15, 12));
            return monthHistory(date.toISOString(), date.getUTCMonth() === 11 ? 600 : 100);
        }).flat();
    }
    return Array.from({ length: scenario }, (_, index) => monthHistory(`2026-0${6 + index}-15T12:00:00Z`, 300 + index * 150)).flat();
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pounds = (value: number) => `£${Math.round(value).toLocaleString('en-GB')}`;
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;
const list = (parts: string[]) => parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

/** Food spend per month (YYYY-MM), oldest first. */
function foodByMonth(history: RawTxn[]): { key: string; amount: number }[] {
    const totals = new Map<string, number>();
    for (const txn of history) if (txn.category === 'Food') {
        const key = txn.created_at.slice(0, 7);
        totals.set(key, (totals.get(key) ?? 0) - Number(txn.amount ?? 0));
    }
    return [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([key, amount]) => ({ key, amount }));
}

/** Runs the production forecast and budgeting code locally; never saves data. */
export default function BudgetStressFixture() {
    const [scenario, setScenario] = useState<Scenario>(1);
    const [showWhy, setShowWhy] = useState(false);
    const [limitSet, setLimitSet] = useState(false);
    if (!__DEV__) return <Redirect href="/" />;
    const seasonal = scenario === 'seasonal';
    const now = seasonal ? '2026-12-01T12:00:00Z' : '2026-09-19T12:00:00Z';
    const history = dummyHistory(scenario);
    const result = buildPersonality({ transactions: history, now, monthlyIncome: 3000, currencySymbol: '£' });
    const proposal = buildRestructureProposal({ baselines: result.baselines, currentBudgets: {}, monthlyIncome: 3000,
        monthlyBillsNeed: 200, monthlyObligationFloors: { Housing: 1000, Bills: 200 }, monthlyGoalsNeed: 0,
        currencySymbol: '£', currencyCode: 'GBP', now });
    const food = result.baselines.find(b => b.category === 'Food');
    const forecast = food?.forecast;
    const months = foodByMonth(history);
    const shown = months.slice(-5);
    const targetKey = forecast?.target_month ?? `${now.slice(0, 4)}-${now.slice(5, 7)}`;
    const target = monthName(targetKey);
    const limit = proposal.proposedLimits.Food ?? forecast?.expected_amount ?? food?.mean_monthly ?? 0;
    const headline = forecast?.expected_amount ?? limit;
    const tallest = Math.max(headline, ...shown.map(m => m.amount), 1);

    const caption = seasonal ? `expected, ${target} is your big month`
        : months.length === 1 ? 'expected, based on one month so far' : `expected, based on the last ${months.length} months`;
    const first = months[0], last = months[months.length - 1];
    const step = months.length > 1 ? (last.amount - first.amount) / (months.length - 1) : 0;
    const rising = forecast?.method === 'trend' && step > 0;
    const story = seasonal
        ? `Most months you spend about ${pounds(100)} on food. Every ${target} it is about ${pounds(600)}.`
        : forecast
            ? `You spent ${list(months.map(m => `${pounds(m.amount)} in ${monthName(m.key)}`))}.${rising ? ' It is going up each month.' : ''}`
            : `You spent ${pounds(first.amount)} in ${monthName(first.key)}. After ${target} we can tell you what to expect.`;
    const why = forecast && [
        rising ? `Your Food spending has gone up by about ${pounds(step)} each month. If that carries on, ${target} lands near ${pounds(forecast.expected_amount)}.`
            : `Based on your last ${months.length} months, ${target} should land near ${pounds(forecast.expected_amount)}.`,
        `It could be anywhere from ${pounds(forecast.lower_amount)} to ${pounds(forecast.upper_amount)}.`,
        `The limit leaves room for your rent${proposal.billsCovered ? ', bills' : ''} and ${pounds(proposal.proposedSavings)} of savings.`,
    ].join(' ');
    const nextTest = seasonal ? 'Test: restart' : scenario < 3 ? 'Test: add next month' : 'Test: annual seasonality';
    const step_ = () => { setScenario(value => value === 'seasonal' ? 1 : value === 3 ? 'seasonal' : value === 1 ? 2 : 3); setLimitSet(false); setShowWhy(false); };

    return <SafeAreaView style={ss.screen}><ScrollView contentContainerStyle={[ss.content, st.content]}>
        <View style={st.header}>
            <Text style={[ss.eyebrow, st.eyebrow]}>{`Next month · ${target}`}</Text>
            <Text style={ss.title}>Food</Text>
        </View>
        <View style={st.hero}>
            <Text style={st.big}>{pounds(headline)}</Text>
            <Text style={ss.body}>{caption}</Text>
        </View>
        <View style={ss.card}>
            <View style={st.bars} accessibilityLabel={story}>
                {shown.map(m => <View key={m.key} style={st.col}>
                    <View style={[st.bar, st.past, { height: Math.max(4, Math.round(150 * m.amount / tallest)) }]} />
                    <Text style={st.axis}>{monthName(m.key).slice(0, 3)}</Text>
                </View>)}
                <View style={st.col}>
                    {forecast && <View style={[st.bar, st.future, { height: Math.round(150 * headline / tallest) }]} />}
                    <Text style={st.axis}>{target.slice(0, 3)}</Text>
                </View>
            </View>
            <Text style={ss.body}>{story}</Text>
        </View>
        {showWhy && why && <View style={ss.card}>
            <Text style={st.whyTitle}>{`Why ${pounds(headline)}?`}</Text>
            <Text style={ss.body}>{why}</Text>
        </View>}
        <View style={st.spacer} />
        <ShoppingButton label={limitSet ? `Food limit set · ${pounds(limit)}` : `Set Food limit to ${pounds(limit)}`} disabled={limitSet} onPress={() => setLimitSet(true)} />
        {why && <Pressable accessibilityRole="button" onPress={() => setShowWhy(v => !v)} style={st.linkHit}>
            <Text style={ss.link}>{showWhy ? 'Hide' : `Why ${pounds(headline)}?`}</Text>
        </Pressable>}
        <View style={st.devRow}>
            <Pressable accessibilityRole="button" onPress={step_} style={st.linkHit}><Text style={st.dev}>{nextTest}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push('/dev-shopping-stress' as never)} style={st.linkHit}><Text style={st.dev}>Test: shopping list</Text></Pressable>
        </View>
    </ScrollView></SafeAreaView>;
}

const st = StyleSheet.create({
    content: { flexGrow: 1, paddingTop: 32, gap: 28 },
    header: { gap: 6 },
    eyebrow: { textTransform: 'uppercase' },
    hero: { gap: 4 },
    big: { color: SC.ink, fontSize: 56, lineHeight: 60, fontWeight: '700', letterSpacing: -1 },
    bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, height: 172 },
    col: { flex: 1, maxWidth: 72, justifyContent: 'flex-end', gap: 8 },
    bar: { borderRadius: 6 },
    past: { backgroundColor: surface.track },
    future: { backgroundColor: SC.mintDeep },
    axis: { color: SC.muted, fontSize: 12, textAlign: 'center' },
    whyTitle: { color: SC.ink, fontSize: 16, fontWeight: '600' },
    spacer: { flexGrow: 1 },
    linkHit: { minHeight: 44, justifyContent: 'center' },
    devRow: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
    dev: { color: SC.muted, fontSize: 12, opacity: 0.7 },
});
