import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { Gift } from 'lucide-react-native';
import { Text } from './Text';
import { AuthError, AuthField } from './auth/AuthUI';
import { PlanButton } from './onboarding/plan/ui/PlanFooter';
import { planStyles as p } from './onboarding/plan/ui/planStyles';
import { t, tf } from './onboarding/plan/ui/format';
import {
  CREATOR_RENEWAL_TERMS_TEMPLATE, creatorPromoError, getCreatorPromo, redeemCreatorPromo,
  refreshCreatorPromo, startCreatorTrial, type CreatorPromoResult,
} from '../lib/creatorPromo';

type Props = {
  code: string;
  onChangeCode: (value: string) => void;
  userId: string | null;
  disabled?: boolean;
  onConfirmed?: () => void;
  onBusyChange?: (busy: boolean) => void;
  onSkip?: () => void;
};

export function CreatorPromoCard({ code, onChangeCode, userId, disabled = false,
  onConfirmed, onBusyChange, onSkip }: Props) {
  const [result, setResult] = useState<CreatorPromoResult | null>(null);
  const [checkoutStarted, setCheckoutStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const owner = useRef(userId);
  owner.current = userId;
  const callbacks = useRef({ onConfirmed, onBusyChange });
  callbacks.current = { onConfirmed, onBusyChange };

  const accept = useCallback((next: CreatorPromoResult) => {
    setResult(previous => next.status === 'pending' && previous?.code === next.code ? { ...previous, ...next } : next);
    if (next.status === 'confirmed') callbacks.current.onConfirmed?.();
    else if (!['none', 'pending'].includes(next.status)) setError(creatorPromoError(next.status));
  }, []);

  useEffect(() => {
    setResult(null);
    setCheckoutStarted(false);
    setError(null);
    if (!userId) return;
    let alive = true;
    void getCreatorPromo().then(next => { if (alive) accept(next); }).catch(() => { /* manual retry remains available */ });
    return () => { alive = false; };
  }, [userId, accept]);

  const perform = useCallback(async (refresh: boolean, start = false) => {
    if (!userId || inFlight.current || disabled) return;
    inFlight.current = true;
    setBusy(true);
    callbacks.current.onBusyChange?.(true);
    setError(null);
    try {
      if (start && result) {
        await startCreatorTrial(result, userId);
        if (owner.current === userId) setCheckoutStarted(true);
        return;
      }
      const next = refresh ? await refreshCreatorPromo(userId)
        : await redeemCreatorPromo(result?.code ?? code, userId);
      if (owner.current === userId) accept(next);
    } catch (e) {
      if (owner.current === userId) setError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
      callbacks.current.onBusyChange?.(false);
    }
  }, [userId, disabled, code, result, accept]);

  useEffect(() => {
    if (!userId || result?.status !== 'pending' || !checkoutStarted) return;
    // Recover a store hand-off after foregrounding or an app restart. Bounded
    // polling handles webhook delay; there is always an explicit Check button.
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void perform(true);
    });
    let checks = 0;
    const timer = setInterval(() => {
      if (++checks > 6) { clearInterval(timer); return; }
      if (AppState.currentState === 'active') void perform(true);
    }, 5000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [result?.status, userId, checkoutStarted, perform]);

  const confirmed = result?.status === 'confirmed';
  const pending = result?.status === 'pending';
  const renewing = result?.offer_mode !== 'gift';
  // A renewing trial needs the store's terms on screen before checkout can start.
  const ready = pending && (renewing
    ? !!result.renewal_terms && (result.delivery === 'play_store' || !!result.apple_code)
    : !!result.apple_code);
  const expired = confirmed && Date.parse(result.pro_until!) <= Date.now();
  const startTitle = renewing ? 'Start your free month' : 'Redeem gift in App Store';
  return <View style={[p.panel, p.stack14, { padding: 18 }]}>
    <Text style={p.bodyStrong}>{confirmed ? (expired ? 'Your creator offer has ended' : 'Your creator offer is confirmed') : 'Have a creator code?'}</Text>
    <Text style={p.label}>{renewing
      ? 'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.'
      : 'One month of Stash Pro, free. This gift ends automatically with no charge.'}</Text>
    {confirmed ? <View accessibilityLiveRegion="polite" style={p.stack8}>
      <Text style={p.labelAccent} translate={false}>{tf('From {creator} · {code}', {
        '{creator}': result.creator ?? '', '{code}': result.code ?? '',
      })}</Text>
      <Text style={p.label} translate={false}>{tf(renewing ? 'Your free month ends {date}.' : 'Offer access ends {date}.', {
        '{date}': new Date(result.pro_until!).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }),
      })}</Text>
      <Text style={p.label}>{renewing
        ? 'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.'
        : 'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.'}</Text>
    </View> : <>
      <AuthField label="Creator code (optional)" icon={Gift} value={result?.code ?? code}
        placeholder="e.g. JSMCC" autoCapitalize="characters" autoCorrect={false} maxLength={32}
        editable={!busy && !disabled && !pending}
        onChangeText={value => { onChangeCode(value.toUpperCase()); setError(null); }} />
      <Text style={p.meta}>Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.</Text>
      {userId ? <>
        {result?.renewal_price && result.renewal_period ? <Text style={p.bodyStrong} accessibilityLiveRegion="polite" translate={false}>{tf(CREATOR_RENEWAL_TERMS_TEMPLATE, {
          '{price}': result.renewal_price, '{period}': t(result.renewal_period),
        })}</Text> : null}
        {checkoutStarted && pending ? <Text style={p.label}>Waiting for your store to confirm the offer. Confirmation can take a moment.</Text> : null}
        <PlanButton title={busy ? 'Checking your offer…' : ready ? startTitle : 'Check creator code'}
          onPress={() => void perform(false, !!ready)} disabled={busy || disabled || !(result?.code ?? code).trim()} />
        {pending ? <PlanButton title="Check redemption" variant="grey" onPress={() => void perform(true)} disabled={busy || disabled} /> : null}
        {ready ? <PlanButton title="Refresh offer terms" variant="quiet" onPress={() => void perform(false)} disabled={busy || disabled} /> : null}
      </> : <Text style={p.label}>We&apos;ll keep this code with your plan while you create your account.</Text>}
      {error ? <AuthError message={error} /> : null}
      {onSkip && code ? <PlanButton title="Continue without this offer" variant="quiet" onPress={onSkip} disabled={busy || disabled} /> : null}
    </>}
  </View>;
}
