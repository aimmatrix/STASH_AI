// app/dev-bank-invite-preview.tsx
//
// DEVELOPER HARNESS for the onboarding "Link your bank?" step. Open
// stashai://dev-bank-invite-preview in a development build. In production
// (__DEV__ false) the route redirects Home and renders nothing.
//
// Three modes:
//   - Simulated provider: pick any outcome (success, cancel, denied, expired,
//     402, 5xx, both timeouts, offline, existing bank, wrong region, flag off).
//     No network, no Supabase, no real bank. Short real-time delays.
//   - Real TrueLayer: the real connector with only the eligibility inputs
//     overridden (opens the real consent page; needs a real Pro account).
//   - Run 25 cycles: mixed outcomes, same-frame double taps and duplicate
//     callbacks through the real step; counts shown as plain text.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Redirect } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import {
    BankLinkStep,
    type BankLinkOutcome,
    type BankLinkStepDeps,
    type BankLinkStepHandle,
} from '../components/onboarding/BankLinkStep';
import {
    BANK_INVITE_SCENARIOS,
    BASE_ELIGIBILITY,
    buildScenarioDeps,
    newCounters,
    runBankInviteStress,
    type BankInviteScenarioId,
    type SimCounters,
    type StressDriver,
    type StressTotals,
} from '../lib/banking/bankInviteSimulator';

const SIMULATED_TITLE = 'Developer preview — simulated provider';
const REAL_TITLE = 'Developer preview — REAL TrueLayer (only eligibility is overridden)';
const STRESS_CYCLES = 25;

type Mode = { kind: 'sim'; scenario: BankInviteScenarioId } | { kind: 'real' } | { kind: 'stress' };

interface Slot {
    key: number;
    deps: BankLinkStepDeps;
    onFinish: (o: BankLinkOutcome) => void;
}

export default function DevBankInvitePreview() {
    if (!__DEV__) return <Redirect href="/" />;
    return <Preview />;
}

function Preview() {
    const [mode, setMode] = useState<Mode>({ kind: 'sim', scenario: 'success_fast_sync' });
    const [runKey, setRunKey] = useState(1);
    const [outcome, setOutcome] = useState<BankLinkOutcome | null>(null);
    const [finishCalls, setFinishCalls] = useState(0);
    const [stressSlot, setStressSlot] = useState<Slot | null>(null);
    const [stress, setStress] = useState<StressTotals | null>(null);
    const [stressRunning, setStressRunning] = useState(false);
    const [stressProgress, setStressProgress] = useState(0);
    const [, setTick] = useState(0);
    const stressHandle = useRef<BankLinkStepHandle | null>(null);
    const slotKey = useRef(1000);

    // One simulated scenario's deps + live counters, rebuilt on every (re)start.
    const sim = useMemo(() => {
        if (mode.kind !== 'sim') return null;
        void runKey;
        return buildScenarioDeps(mode.scenario);
    }, [mode, runKey]);
    const realDeps = useMemo<BankLinkStepDeps | null>(() => (mode.kind === 'real'
        // Only the eligibility inputs: the real account still decides Pro server-side.
        ? { eligibility: { ...BASE_ELIGIBILITY } }
        : null), [mode]);
    const counters: SimCounters = sim?.counters ?? newCounters();

    // Counters are mutated by the connector, outside React: refresh them for the eye.
    useEffect(() => {
        const t = setInterval(() => setTick((n) => n + 1), 250);
        return () => clearInterval(t);
    }, []);

    const restart = useCallback((next?: Mode) => {
        if (next) setMode(next);
        setOutcome(null);
        setFinishCalls(0);
        setRunKey((k) => k + 1);
    }, []);

    const onFinish = useCallback((o: BankLinkOutcome) => {
        setOutcome(o);
        setFinishCalls((n) => n + 1);
    }, []);

    const driver: StressDriver = useMemo(() => ({
        mount: (deps, finish) => new Promise((resolve) => {
            slotKey.current += 1;
            stressHandle.current = null;
            setStressSlot({ key: slotKey.current, deps: { ...deps, handle: stressHandle }, onFinish: finish });
            resolve({
                handle: () => stressHandle.current,
                unmount: () => setStressSlot(null),
            });
        }),
        onProgress: (done) => setStressProgress(done),
    }), []);

    const runStress = useCallback(async () => {
        if (stressRunning) return;
        setMode({ kind: 'stress' });
        setStress(null);
        setStressProgress(0);
        setStressRunning(true);
        try {
            setStress(await runBankInviteStress(driver, STRESS_CYCLES));
        } finally {
            setStressRunning(false);
            setStressSlot(null);
        }
    }, [driver, stressRunning]);

    const scenario = mode.kind === 'sim' ? BANK_INVITE_SCENARIOS.find((s) => s.id === mode.scenario) : undefined;
    const title = mode.kind === 'real' ? REAL_TITLE : SIMULATED_TITLE;

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <ScrollView contentContainerStyle={styles.content}>
                <Text style={styles.title} accessibilityRole="header" testID="bip-title">{title}</Text>
                <Text style={styles.note}>
                    Development builds only. Simulated modes make no network calls and write nothing.
                    Real mode opens the real consent page and needs a real Pro account.
                </Text>

                <Text style={styles.section}>Scenario</Text>
                <View style={styles.chips}>
                    {BANK_INVITE_SCENARIOS.map((s) => (
                        <Chip
                            key={s.id}
                            label={s.label}
                            testID={`bip-scenario-${s.id}`}
                            selected={mode.kind === 'sim' && mode.scenario === s.id}
                            onPress={() => restart({ kind: 'sim', scenario: s.id })}
                        />
                    ))}
                </View>
                <View style={styles.chips}>
                    <Chip label="Real TrueLayer" testID="bip-real" selected={mode.kind === 'real'} onPress={() => restart({ kind: 'real' })} />
                    <Chip
                        label={stressRunning ? `Running… ${stressProgress}/${STRESS_CYCLES}` : `Run ${STRESS_CYCLES} cycles`}
                        testID="bip-run-stress"
                        selected={mode.kind === 'stress'}
                        onPress={runStress}
                    />
                    {mode.kind !== 'stress' ? <Chip label="Restart" testID="bip-restart" onPress={() => restart()} /> : null}
                </View>

                {scenario ? <Text style={styles.note} testID="bip-expect">Expect: {scenario.expect}</Text> : null}

                {mode.kind !== 'stress' ? (
                    <>
                        <View style={styles.stepBox} testID="bip-step-box">
                            {(sim || realDeps) ? (
                                <BankLinkStep key={`${runKey}`} planSaved onFinish={onFinish} deps={sim?.deps ?? realDeps ?? undefined} />
                            ) : null}
                        </View>
                        <Text style={styles.result} testID="bip-outcome">
                            {outcome ? `onFinish outcome: ${outcome}` : 'onFinish: not called yet'}
                        </Text>
                        <Text style={styles.line} testID="bip-finish-calls">onFinish calls: {finishCalls}</Text>
                        {sim ? (
                            <>
                                <Text style={styles.line} testID="bip-sim-connect-calls">Simulated connect calls: {counters.connectCalls}</Text>
                                <Text style={styles.line} testID="bip-sim-browser-opens">Bank pages opened: {counters.browserOpens}</Text>
                                <Text style={styles.line} testID="bip-sim-sync-calls">Sync calls: {counters.syncCalls}</Text>
                            </>
                        ) : null}
                    </>
                ) : (
                    <>
                        <View style={styles.stepBox} testID="bip-step-box">
                            {stressSlot ? (
                                <BankLinkStep key={stressSlot.key} planSaved onFinish={stressSlot.onFinish} deps={stressSlot.deps} />
                            ) : null}
                        </View>
                        <StressReport totals={stress} running={stressRunning} />
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

function StressReport({ totals, running }: { totals: StressTotals | null; running: boolean }) {
    if (!totals) return <Text style={styles.line} testID="bip-stress-result">{running ? 'Running…' : 'Not run yet'}</Text>;
    return (
        <View style={styles.report}>
            <Text style={styles.line} testID="bip-stress-cycles">Cycles: {totals.cycles}</Text>
            <Text style={styles.line} testID="bip-stress-connect-calls">
                Connect calls: {totals.connectCalls} (expected {totals.expectedConnectCalls})
            </Text>
            <Text style={styles.line} testID="bip-stress-linked">
                Linked results: {totals.linkedResults} (expected {totals.expectedLinked})
            </Text>
            <Text style={styles.line} testID="bip-stress-finish-calls">
                onFinish calls: {totals.finishCalls} (expected {totals.expectedFinishCalls})
            </Text>
            <Text style={styles.line} testID="bip-stress-stuck-busy">Stuck busy: {totals.stuckBusy ? 'yes' : 'no'}</Text>
            {totals.failures.map((f) => <Text key={f} style={styles.fail}>{f}</Text>)}
            <Text style={[styles.result, totals.pass ? styles.pass : styles.fail]} testID="bip-stress-result">
                {totals.pass ? 'PASS' : 'FAIL'}
            </Text>
        </View>
    );
}

function Chip({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress: () => void; testID: string }) {
    return (
        <Pressable
            onPress={onPress}
            testID={testID}
            accessibilityRole="button"
            accessibilityState={{ selected: !!selected }}
            style={[styles.chip, selected && styles.chipOn]}
        >
            <Text style={[styles.chipText, selected && styles.chipTextOn]} translate={false}>{label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0F1A' },
    content: { padding: 16, gap: 12, paddingBottom: 48 },
    title: { color: '#F9FAFB', fontSize: 20, fontWeight: '700' },
    note: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
    section: { color: '#F9FAFB', fontSize: 15, fontWeight: '600', marginTop: 4 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#374151', justifyContent: 'center' },
    chipOn: { backgroundColor: '#10B981', borderColor: '#10B981' },
    chipText: { color: '#E5E7EB', fontSize: 14 },
    chipTextOn: { color: '#04120C', fontWeight: '700' },
    stepBox: { height: 560, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#374151', backgroundColor: '#000' },
    result: { color: '#F9FAFB', fontSize: 18, fontWeight: '700' },
    line: { color: '#E5E7EB', fontSize: 15 },
    report: { gap: 6 },
    pass: { color: '#10B981' },
    fail: { color: '#F87171', fontSize: 14 },
});
