/**
 * One computed finding on Home during the free week (BUILD-BRIEF §10, S05/S06;
 * ACCEPTANCE I01–I04, I07, I11, U11). Deterministic facts from the person's
 * own records (lib/access/firstFinding.ts); Solon is offered to explain them,
 * with the facts and their scope carried over. Nothing renders when there is
 * nothing defensible to say, when it was dismissed, or outside the free week,
 * so it never stacks on top of the money task or another prompt.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, surface, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { noteFirstValue } from '../../lib/access/accessMilestones';
import { chooseFinding, findingAskSeed, type Finding, type FindingBill, type FindingTxn } from '../../lib/access/firstFinding';
import { formatUiMoney } from '../../lib/i18n/formatting';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { pickedDateLabel } from '../../lib/planCopy';
import { supabase } from '../../lib/supabase';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const DISMISSED_KEY = (userId: string) => `access:finding-dismissed:v1:${userId}`;

async function readDismissed(userId: string): Promise<Set<string>> {
    try {
        const raw = await AsyncStorage.getItem(DISMISSED_KEY(userId));
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set();
    }
}

async function addDismissed(userId: string, id: string): Promise<void> {
    try {
        const set = await readDismissed(userId);
        set.add(id);
        await AsyncStorage.setItem(DISMISSED_KEY(userId), JSON.stringify([...set].slice(-50)));
    } catch {
        // Best effort: the worst case is seeing the same finding again.
    }
}

export function AccessFindingCard({ currency }: { currency: string }) {
    const access = useAccess();
    const { user } = useAuth();
    const [finding, setFinding] = useState<Finding | null>(null);
    const active = access.phase === 'active' || access.phase === 'ending_soon';
    const grantStart = access.grant?.startedAt ?? null;

    useEffect(() => {
        if (!active || !user?.id) { setFinding(null); return; }
        let cancelled = false;
        (async () => {
            const since = new Date(Math.min(grantStart ?? Date.now(), Date.now() - 14 * 86_400_000)).toISOString();
            const [txRes, billRes, dismissed] = await Promise.all([
                supabase.from('transactions').select('amount, category, created_at, source, type, currency_code')
                    .eq('user_id', user.id).eq('is_sample', false).gte('created_at', since).limit(500),
                supabase.from('subscriptions').select('merchant, amount, next_billing_date, is_active, is_sample, currency_code')
                    .eq('user_id', user.id).limit(100),
                readDismissed(user.id),
            ]);
            if (cancelled) return;
            const language = getActiveTranslationLanguage();
            const result = chooseFinding({
                now: new Date(),
                transactions: ((txRes.data ?? []) as FindingTxn[]),
                bills: ((billRes.data ?? []) as { merchant: string | null; amount: number; next_billing_date: string | null; is_active: boolean | null; is_sample: boolean | null; currency_code: string | null }[])
                    .filter(b => b.merchant && b.next_billing_date)
                    .map((b): FindingBill => ({ name: b.merchant as string, amount: Number(b.amount), nextDue: String(b.next_billing_date), isActive: b.is_active, isSample: b.is_sample, currency: b.currency_code })),
                currency,
                formatMoney: n => formatUiMoney(n, currency, language),
                formatDay: iso => pickedDateLabel(iso),
                dismissed,
                sampleFrom: grantStart ? new Date(grantStart) : undefined,
            });
            setFinding(result.found);
            if (result.found) {
                const rows = (txRes.data ?? []) as FindingTxn[];
                const path = result.found.kind === 'top_category'
                    ? (rows.some(r => r.source === 'statement_scan') ? 'scan' : rows.some(r => r.source === 'statement_import') ? 'statement' : 'manual')
                    : 'plan';
                void noteFirstValue(user.id, { path, phase: access.phase, grantStartedAt: grantStart });
            }
            emitAccessEvent('finding_event', result.found
                ? { finding_kind: result.found.kind, state: 'shown' }
                : { state: 'none_found' });
        })().catch(() => {
            // A failed read is not a finding: show nothing, the money task stays first (I07).
            if (!cancelled) {
                setFinding(null);
                emitAccessEvent('finding_event', { state: 'failed' });
            }
        });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- phase only labels the event
    }, [active, user?.id, grantStart, currency]);

    const dismiss = useCallback(() => {
        if (!finding || !user?.id) return;
        void addDismissed(user.id, finding.id);
        emitAccessEvent('finding_event', { finding_kind: finding.kind, state: 'dismissed' });
        setFinding(null);
    }, [finding, user?.id]);

    const act = useCallback(() => {
        if (!finding) return;
        emitAccessEvent('finding_event', { finding_kind: finding.kind, state: 'acted', action_kind: finding.action.kind });
        router.push(finding.action.route as Href);
    }, [finding]);

    const askSolon = useCallback(() => {
        if (!finding) return;
        emitAccessEvent('finding_event', { finding_kind: finding.kind, state: 'acted', action_kind: 'ask_solon' });
        router.push(`/assistant/atlas?ask=${encodeURIComponent(findingAskSeed(finding))}` as Href);
    }, [finding]);

    if (!finding) return null;
    return (
        <View style={styles.card} testID="access-finding-card">
            <View style={styles.topRow}>
                {/* A built-in category name ("Groceries") has its own translation; a custom one stays as typed. */}
                <Text style={styles.text}>{fillTokens(t(finding.template), finding.vars['{category}']
                    ? { ...finding.vars, '{category}': t(finding.vars['{category}']) } : finding.vars)}</Text>
                <Pressable ph-label="access-finding.dismiss" onPress={dismiss} hitSlop={10} accessibilityRole="button"
                    accessibilityLabel={t('Hide this')} style={styles.dismiss} testID="access-finding-dismiss">
                    <X size={14} color={ink.muted} strokeWidth={2.4} />
                </Pressable>
            </View>
            <Text style={styles.scope}>{fillTokens(t(finding.scopeTemplate), finding.scopeVars)}</Text>
            <View style={styles.actions}>
                <Pressable ph-label="access-finding.act" onPress={act} accessibilityRole="button" accessibilityLabel={t(finding.action.label)}
                    style={styles.primary} testID="access-finding-act">
                    <Text style={styles.primaryText}>{t(finding.action.label)}</Text>
                </Pressable>
                <Pressable ph-label="access-finding.solon" onPress={askSolon} accessibilityRole="button"
                    accessibilityLabel={t('Ask Solon about this')} style={styles.link} testID="access-finding-solon">
                    <Text style={styles.linkText}>{t('Ask Solon about this')}</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: surface.card, borderWidth: 1, borderColor: 'rgba(148,163,184,0.10)', gap: 6 },
    topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    text: { flex: 1, fontSize: 15, fontFamily: 'Inter_500Medium', color: ink.primary },
    dismiss: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: surface.subtle },
    scope: { fontSize: 12, fontFamily: 'Inter_400Regular', color: ink.muted },
    actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginTop: 4 },
    primary: { minHeight: 40, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(16,185,129,0.35)', backgroundColor: accent.wash, justifyContent: 'center' },
    primaryText: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: accent.light },
    link: { minHeight: 40, justifyContent: 'center' },
    linkText: { fontSize: 14, fontFamily: 'Inter_500Medium', color: ink.secondary },
});
