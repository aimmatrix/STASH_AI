import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { Gift } from 'lucide-react-native';
import { Text } from './Text';
import { AuthError, AuthField } from './auth/AuthUI';
import { PlanButton } from './onboarding/plan/ui/PlanFooter';
import { planStyles as p } from './onboarding/plan/ui/planStyles';
import { t, tf } from './onboarding/plan/ui/format';
import { getActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { Analytics } from '../lib/analytics';
import { recordCodeTouch } from '../lib/installAttributionCapture';
import {
  clampCreatorCode, creatorPromoError, getCreatorPromo, redeemCreatorPromo,
  refreshCreatorPromo, releaseCreatorPromo, startCreatorTrial, type CreatorPromoResult,
} from '../lib/creatorPromo';
import { creatorRenewalTemplate, creatorTrialDays } from '../lib/creatorTrialTerms';

/** ~30s of polling. Past that the AppState listener and the Check button remain. */
const MAX_RECOVERY_POLLS = 6;
const POLL_INTERVAL_MS = 5000;

const TERMS_CHANGED_NOTICE =
  'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.';
const TERMS_CHANGED_TRIAL_NOTICE =
  'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.';
const ALREADY_LINKED_NOTICE =
  'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.';
/**
 * Shown once the store hand-off has begun. The claim is server-owned and the
 * webhook confirms it whether or not this card is still mounted, so a customer
 * waiting on a slow confirmation is not giving anything up by moving on — but
 * "Continue without this offer" alone reads as exactly that.
 */
const SAFE_TO_CONTINUE_NOTICE =
  'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.';

function resultError(next: CreatorPromoResult): string {
  const template = creatorPromoError(next.status);
  if (next.status !== 'not_started') return template;
  const startsAt = next.starts_at ? Date.parse(next.starts_at) : NaN;
  if (!Number.isFinite(startsAt)) return creatorPromoError('unavailable');
  return tf(template, {
    // UTC for the same reason as windowDate below: a code that opens at
    // 2026-10-01T00:00Z must not be announced as opening on 30 September.
    '{date}': new Date(startsAt).toLocaleDateString(getActiveTranslationLanguage(), {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    }),
  });
}

/** `${status}:${code}` for a claim that counts as a redemption, else null. */
function claimKey(next: CreatorPromoResult, typed: string): string | null {
  if (next.status !== 'pending' && next.status !== 'confirmed') return null;
  const code = clampCreatorCode(next.code ?? typed);
  return code ? `${next.status}:${code}` : null;
}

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
  /** Non-failure things the user still has to be told about. Never overwritten by `error`. */
  const [notice, setNotice] = useState<string | null>(null);
  const inFlight = useRef(false);
  const owner = useRef(userId);
  owner.current = userId;
  const typed = useRef(code);
  typed.current = code;
  const callbacks = useRef({ onConfirmed, onBusyChange });
  callbacks.current = { onConfirmed, onBusyChange };
  /**
   * `${status}:${code}` already reported, or already on the account when the
   * card loaded. Recovery polls and later checks of the same claim then never
   * report it again; a real change made here (pending → confirmed) still does.
   */
  const reported = useRef(new Set<string>());

  /**
   * Attribution for a code the user redeemed on THIS card (never for a claim the
   * account already had when the card loaded). Once per code and status.
   */
  const reportRedeemed = useCallback((next: CreatorPromoResult) => {
    const key = claimKey(next, typed.current);
    if (!key || reported.current.has(key)) return;
    reported.current.add(key);
    const code = clampCreatorCode(next.code ?? typed.current);
    Analytics.creatorCodeRedeemed({ code, status: next.status as 'pending' | 'confirmed' });
    recordCodeTouch('creator', code);
  }, []);

  /** A claim the account already had: remembered as seen, never reported. */
  const rememberExisting = useCallback((next: CreatorPromoResult) => {
    const key = claimKey(next, typed.current);
    if (key) reported.current.add(key);
  }, []);

  // A hung store sheet must not outlive the card: whatever happens, the flow's
  // busy flag goes back to false when this unmounts, or the Save button and the
  // skip escape hatch stay disabled forever.
  useEffect(() => () => { callbacks.current.onBusyChange?.(false); }, []);

  const accept = useCallback((next: CreatorPromoResult, source: 'mount' | 'action' = 'action') => {
    if (source === 'action') reportRedeemed(next);
    else rememberExisting(next);
    if (next.status === 'confirmed') {
      setResult(next);
      setError(null);
      // The account already owned an offer before this card loaded. The code the
      // user typed can never be applied on top of it, so say so rather than
      // silently swallowing it behind the confirmed panel.
      const entered = clampCreatorCode(typed.current);
      setNotice(source === 'mount' && !!entered && entered !== next.code ? ALREADY_LINKED_NOTICE : null);
      callbacks.current.onConfirmed?.();
      return;
    }
    if (next.status === 'pending') {
      setResult(previous => previous?.code === next.code ? { ...previous, ...next } : next);
      setError(null);
      return;
    }
    // 'none' is the server saying there is no claim, so it clears. Every ERROR
    // status must leave an already-recovered pending claim alone: it is the
    // user's real state, it carries the code the field shows and the delivery
    // the Check button needs. The error is shown ALONGSIDE it.
    if (next.status === 'none') { setResult(null); return; }
    setError(resultError(next));
    setResult(previous => previous?.status === 'pending' ? previous : next);
  }, [reportRedeemed, rememberExisting]);

  useEffect(() => {
    setResult(null);
    setCheckoutStarted(false);
    setError(null);
    setNotice(null);
    reported.current.clear();
    if (!userId) return;
    let alive = true;
    // If this read fails (offline) and the user then re-enters a code the
    // account already has, that claim is reported as new. Accepted: rare, and
    // reading first would hold the card and the flow's buttons busy (up to the
    // 15s read bound) before the redeem even starts.
    void getCreatorPromo().then(next => { if (alive) accept(next, 'mount'); })
      .catch(() => { /* manual retry remains available */ });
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
        const outcome = await startCreatorTrial(result, userId);
        if (owner.current !== userId) return;
        if (outcome.outcome === 'started') setCheckoutStarted(true);
        else if (outcome.outcome === 'terms_changed') {
          // Re-display the live terms in place. No server call, so the mismatch
          // cannot loop and no redemption attempt is spent on it.
          setResult(previous => previous
            ? { ...previous, renewal_terms: outcome.terms, renewal_price: outcome.price, renewal_period: outcome.period }
            : previous);
          setNotice(creatorTrialDays(result) === null ? TERMS_CHANGED_NOTICE : TERMS_CHANGED_TRIAL_NOTICE);
        }
        // 'cancelled': the customer backed out of the store sheet. Not a failure.
        return;
      }
      // A pending claim is bound to the store it was opened on; re-redeeming it
      // from the other store cannot succeed (see redeemCreatorPromo).
      const claimed = result?.status === 'pending' ? result.delivery : undefined;
      const next = refresh ? await refreshCreatorPromo(userId)
        : await redeemCreatorPromo(result?.status === 'pending' && result.code ? result.code : code, userId, claimed);
      if (owner.current === userId) accept(next);
    } catch (e) {
      if (owner.current === userId) setError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
      callbacks.current.onBusyChange?.(false);
    }
  }, [userId, disabled, code, result, accept]);

  /**
   * Give up an unconfirmed claim so a different code can be typed. The server
   * refuses every other code while a claim is held, so without this a typo or a
   * second creator's code could never be entered. A confirmed offer stays.
   */
  const release = useCallback(async () => {
    if (!userId || inFlight.current || disabled) return;
    inFlight.current = true;
    setBusy(true);
    callbacks.current.onBusyChange?.(true);
    setError(null);
    try {
      const next = await releaseCreatorPromo();
      if (owner.current !== userId) return;
      if (next.status === 'confirmed') { accept(next, 'mount'); return; }
      // Anything but 'none' means the server still holds the claim (e.g. the
      // session lapsed): keep the card as it is and say why, rather than
      // clearing a field the next check would refuse as already_claimed.
      if (next.status !== 'none') { setError(resultError(next)); return; }
      setResult(null);
      setCheckoutStarted(false);
      setNotice(null);
      onChangeCode('');
    } catch (e) {
      if (owner.current === userId) setError(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
      callbacks.current.onBusyChange?.(false);
    }
  }, [userId, disabled, accept, onChangeCode]);

  const performRef = useRef(perform);
  performRef.current = perform;
  const polls = useRef(0);
  const pending = result?.status === 'pending';

  useEffect(() => {
    if (!userId || !pending || !checkoutStarted) return;
    // Recover a store hand-off after foregrounding or an app restart. Bounded
    // polling handles webhook delay; there is always an explicit Check button.
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void performRef.current(true);
    });
    // The counter lives in a ref and `perform` is reached through a ref: every
    // poll produces a new `result`, and depending on `perform` would tear the
    // interval down and rebuild it with a fresh budget — polling forever.
    polls.current = 0;
    const timer = setInterval(() => {
      if (++polls.current > MAX_RECOVERY_POLLS) { clearInterval(timer); return; }
      if (AppState.currentState === 'active') void performRef.current(true);
    }, POLL_INTERVAL_MS);
    return () => { sub.remove(); clearInterval(timer); };
  }, [pending, userId, checkoutStarted]);

  const confirmed = result?.status === 'confirmed';
  // Only a held claim pins the field to the server's code. An error result can
  // carry a code too (e.g. not_started), and showing that one froze the field:
  // typing a different code changed nothing on screen.
  const shownCode = pending ? (result?.code ?? code) : code;
  const renewing = result?.offer_mode !== 'gift';
  // A renewing trial needs the store's terms on screen before checkout can start.
  const ready = pending && (renewing
    ? !!result.renewal_terms && (result.delivery === 'play_store' || !!result.apple_code)
    : !!result.apple_code);
  const expired = confirmed && Date.parse(result.pro_until!) <= Date.now();
  // Both boundaries are server-owned UTC instants, not local events. A month
  // that runs 1 Oct → 1 Nov UTC has to read as those dates everywhere: formatted
  // in device-local time, 2026-10-01T00:00Z shows as "30 September" anywhere
  // west of UTC — a day before the promotion ends, and the exact opposite of the
  // reassurance this card exists to give.
  const windowDate = (iso: string) => new Date(iso).toLocaleDateString(getActiveTranslationLanguage(), {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  // A gift claimed before its start date is banked, not running: the claimer
  // already has Pro free, so the month waits instead of draining away. Nothing
  // else on this card says why the end date is six weeks out, and without it the
  // code looks like it did nothing at all.
  const startsAt = confirmed && result.starts_at ? Date.parse(result.starts_at) : NaN;
  // A custom-length gift (e.g. 7 days) says its length in days; no gift_days = the
  // default month. Its banked-until-launch wording is month-only, so it reads as a
  // plain confirmed offer with its end date instead.
  const giftDays = !renewing && Number.isInteger(result?.gift_days) && (result?.gift_days ?? 0) >= 2 ? result!.gift_days! : null;
  const scheduled = giftDays === null && Number.isFinite(startsAt) && startsAt > Date.now();
  // A store trial with its own length (e.g. QUIET = 7 days) says days and "trial";
  // no trial_days = the default free month.
  const trialDays = renewing ? creatorTrialDays(result) : null;
  const startTitle = trialDays !== null ? 'Start your free trial' : renewing ? 'Start your free month' : 'Redeem gift in App Store';
  const endsTemplate = renewing
    ? (trialDays !== null
      ? (expired ? 'Your free trial ended {date}.' : 'Your free trial ends {date}.')
      : (expired ? 'Your free month ended {date}.' : 'Your free month ends {date}.'))
    : (expired ? 'Offer access ended {date}.' : 'Offer access ends {date}.');
  return <View style={[p.panel, p.stack14, { padding: 18 }]}>
    <Text style={p.bodyStrong}>{confirmed
      ? (scheduled ? 'Your free month is saved' : expired ? 'Your creator offer has ended' : 'Your creator offer is confirmed')
      : 'Have a creator code?'}</Text>
    {/* Until the server says which kind of offer the typed code is, promise
        neither. Defaulting to the trial copy advertised "an eligible
        subscription" and a renewal price to every gift redeemer, before they
        had typed anything. The renewal disclosure is shown on its own, from the
        store's live terms, at the only moment it matters: before checkout. */}
    {giftDays !== null
      ? <Text style={p.label} translate={false}>{tf('{days} days of Stash Pro, free. This gift ends automatically with no charge.', { '{days}': String(giftDays) })}</Text>
      : trialDays !== null
        ? <Text style={p.label} translate={false}>{tf('{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.', { '{days}': String(trialDays) })}</Text>
        : <Text style={p.label}>{!result?.offer_mode
          ? 'Free Stash Pro from your creator. Enter the code they gave you.'
          : renewing
            ? 'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.'
            : 'One month of Stash Pro, free. This gift ends automatically with no charge.'}</Text>}
    {confirmed ? <View accessibilityLiveRegion="polite" style={p.stack8}>
      <Text style={p.labelAccent} translate={false}>{tf('From {creator} · {code}', {
        '{creator}': result.creator ?? '', '{code}': result.code ?? '',
      })}</Text>
      {/* The app language, not the device locale: the rest of the card is
          translated, so a device-locale date would be the odd one out. */}
      {scheduled ? <>
        <Text style={p.label} translate={false}>{tf('Your free month starts {date} and ends {ends}.', {
          '{date}': windowDate(result.starts_at!), '{ends}': windowDate(result.pro_until!),
        })}</Text>
        <Text style={p.label}>Everything in Stash is free right now, so your month is saved for later.</Text>
      </> : <>
        <Text style={p.label} translate={false}>{tf(endsTemplate, { '{date}': windowDate(result.pro_until!) })}</Text>
        <Text style={p.label}>{renewing
          ? 'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.'
          : 'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.'}</Text>
      </>}
      {notice ? <Text style={p.labelAmber} accessibilityLiveRegion="polite">{notice}</Text> : null}
    </View> : <>
      <AuthField label="Creator code (optional)" icon={Gift} value={shownCode}
        placeholder="e.g. CREATOR01" autoCapitalize="characters" autoCorrect={false} maxLength={32}
        editable={!busy && !disabled && !pending}
        onChangeText={value => { onChangeCode(clampCreatorCode(value)); setError(null); }} />
      <Text style={p.meta}>Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.</Text>
      {userId ? <>
        {result?.renewal_price && result.renewal_period ? <Text style={p.bodyStrong} accessibilityLiveRegion="polite" translate={false}>{tf(creatorRenewalTemplate(trialDays), {
          '{days}': String(trialDays ?? ''), '{price}': result.renewal_price, '{period}': t(result.renewal_period),
        })}</Text> : null}
        {checkoutStarted && pending ? <Text style={p.label}>Waiting for your store to confirm the offer. Confirmation can take a moment.</Text> : null}
        {notice ? <Text style={p.labelAmber} accessibilityLiveRegion="polite">{notice}</Text> : null}
        <PlanButton title={busy ? 'Checking your offer…' : ready ? startTitle : 'Check creator code'}
          onPress={() => void perform(false, !!ready)} disabled={busy || disabled || !shownCode.trim()} />
        {pending ? <PlanButton title="Check redemption" variant="grey" onPress={() => void perform(true)} disabled={busy || disabled} /> : null}
        {ready ? <PlanButton title="Refresh offer terms" variant="quiet" onPress={() => void perform(false)} disabled={busy || disabled} /> : null}
        {/* Not once the store sheet has opened: a code already redeemed there
            can only be credited against the claim it was opened for. */}
        {pending && !checkoutStarted ? <PlanButton title="Use a different code" variant="quiet" onPress={() => void release()} disabled={busy || disabled} /> : null}
      </> : <Text style={p.label}>We&apos;ll keep this code with your plan while you create your account.</Text>}
      {error ? <AuthError message={error} /> : null}
      {/* The escape hatch is local state, never a network call: a store sheet that
          never settles must not be able to take it away. */}
      {onSkip && code && checkoutStarted && pending ? <Text style={p.label}>{SAFE_TO_CONTINUE_NOTICE}</Text> : null}
      {onSkip && code ? <PlanButton title="Continue without this offer" variant="quiet" onPress={onSkip} disabled={disabled} /> : null}
    </>}
  </View>;
}
