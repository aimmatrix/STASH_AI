import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
// app/split-bill/scan.tsx
//
// 5-step stepper: capture → review → participants → claim → confirm
// Scans a receipt, lets users assign items to participants, and creates the
// split bill via the extended splitbill-create edge function.
//
// Uses Pressable from components/Pressable.tsx, TextInput from
// components/TextInput.tsx, parseMoneyInput from lib/parseMoneyInput.ts,
// translateUiString for all user-visible copy.

import { Stack, useRouter } from 'expo-router';
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Share,
    StyleSheet,
    Switch,
    View,
} from 'react-native';
import PayMeCard from '../../components/PayMeCard';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { CopyButton } from '../../components/ui/ActionButtons';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    ArrowLeft,
    Camera,
    Check,
    Hand,
    Image as ImageIcon,
    Link2,
    Minus,
    Plus,
    ReceiptText,
    Share2,
    SplitSquareHorizontal,
    UserCog,
    Users,
} from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { currencyFractionDigits, formatMoneyAnyCurrency, roundMoney } from '../../constants/Currencies';
import { FriendPicker } from '../../components/FriendPicker';
import { ProGate } from '../../components/ProGate';
import { ReceiptScanBeam } from '../../components/animations/ReceiptScanBeam';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';
import { useProStatus } from '../../context/ProStatusContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useFriends } from '../../hooks/useFriends';
import { useEdgeFunctionError } from '../../hooks/useEdgeFunctionError';
import { safeGoBack } from '../../lib/navigation';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import { Analytics, track } from '../../lib/analytics';
import { buildInviteUrl, buildShareMessage } from '../../lib/inviteLinks';
import { createSplitBill } from '../../lib/splitBill';
import { evenShares } from '../../lib/splitBreakdown';
import { captureReceiptImage, createTaxCorrectionApplier, makeLocalId, readCapturedReceiptImages, scanReceipt, type PickedReceiptImage, MAX_RECEIPT_PAGES } from '../../lib/receiptScan';
import { useStashCamera } from '../../components/StashCamera';
import {
    computeSplit,
    reconcileReceipt,
    remainingQtyForItem,
    type SplitClaim,
    type SplitLineItem,
    type SplitParticipant,
} from '../../lib/splitMath';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { resolveDisplayName } from '../../lib/userDisplay';
import { translateUiString } from '../../lib/i18n/translationStore';
import { trackFriendsUsed } from '../../lib/friendsTracking';

// ─── Constants ────────────────────────────────────────────────────────────────

const C = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#0B1220',
    border: '#374151',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F59E0B',
};

// ─── Step type ────────────────────────────────────────────────────────────────

// The flow forks after 'participants':
//   creator-assigns → … participants → mode → claim → confirm
//   self-claim       → … participants → mode → mine → share (organizer picks
//                       their OWN items first so friends can't claim them, then
//                       shares; friends tap what's left on the join screen)
type Step = 'capture' | 'review' | 'participants' | 'mode' | 'claim' | 'confirm' | 'mine' | 'share';

type ClaimMode = 'creator' | 'self';

const CREATOR_STEPS: Step[] = ['capture', 'review', 'participants', 'mode', 'claim', 'confirm'];
const SELF_STEPS: Step[] = ['capture', 'review', 'participants', 'mode', 'mine', 'share'];

function stepsForMode(mode: ClaimMode): Step[] {
    return mode === 'self' ? SELF_STEPS : CREATOR_STEPS;
}

// ─── Participant draft (includes friends linked via picker) ───────────────────

interface ParticipantDraft extends SplitParticipant {
    userId?: string | null;
    isSelf?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Rounds quantities (item counts / fractional shares), which are never
// currency-denominated — always 2dp regardless of bill currency.
function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

function currencySymbolFrom(code: string): string {
    try {
        return (0)
            .toLocaleString('en-US', { style: 'currency', currency: code, minimumFractionDigits: 0 })
            .replace(/[\d,.\s]/g, '')
            .trim() || code;
    } catch {
        return code;
    }
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ScanReceiptScreen() {
    const memoLanguage = useUiLanguage();
    const router = useRouter();
    const { viewerIsPro } = useProStatus();
    const { currencyCode } = useCurrency();
    const { data: friendsData } = useFriends();
    const handleEdgeError = useEdgeFunctionError();
    const { open: openCamera, cameraElement } = useStashCamera();

    // ── Stepper ────────────────────────────────────────────────────────────────
    const [step, setStep] = useState<Step>('capture');
    // 'self'    → organizer taps their own items, then friends pick theirs on the
    //             join screen (default — least work for the organizer).
    // 'creator' → organizer assigns every item themselves (original flow).
    const [claimMode, setClaimMode] = useState<ClaimMode>('self');
    const activeSteps = useMemo(() => stepsForMode(claimMode), [claimMode]);

    // ── Share step state (self-claim, after create) ──────────────────────────
    const [shareCode, setShareCode] = useState<string | null>(null);
    const [shareBillId, setShareBillId] = useState<string | null>(null);

    // ── Capture step state ─────────────────────────────────────────────────────
    const [capturedUri, setCapturedUri] = useState<string | null>(null);
    const [scanning, setScanning] = useState(false);

    // ── Review step state ──────────────────────────────────────────────────────
    const [merchant, setMerchant] = useState('');
    const [statedTotal, setStatedTotal] = useState('');
    const [billCurrency, setBillCurrency] = useState<string>(currencyCode ?? 'GBP');
    const [items, setItems] = useState<SplitLineItem[]>([]);
    // VAT the scan judged to be already included in the prices (not added as a
    // row). Shown on review with an "add it back" escape hatch, because a
    // subtotal mis-read as the total looks identical to inclusive VAT.
    const [droppedTax, setDroppedTax] = useState(0);
    // The mirror: no tax line was printed but the rows fall short of the total.
    // Without this the organiser silently eats US-style added sales tax.
    const [missingTax, setMissingTax] = useState(0);
    // Synchronous closure: two taps in one frame cannot append the same tax
    // twice while React is still waiting to commit state.
    const applyTaxOnceRef = useRef(createTaxCorrectionApplier());

    // ── Participants step state ────────────────────────────────────────────────
    // Organizer ("You") is always index 0.
    const organizerIdRef = useRef(`self-${Date.now()}`);
    const organizerId = organizerIdRef.current;

    const [participants, setParticipants] = useState<ParticipantDraft[]>([
        { id: organizerId, name: translateUiString('You'), isSelf: true },
    ]);

    // ── 'mine' step state (self-claim: the organizer's own picks) ─────────────
    // Kept separate from `claims` so the creator-assign flow is untouched.
    // Map of line-item id → quantity the organizer had.
    const [mineQtyById, setMineQtyById] = useState<Record<string, number>>({});

    // ── Claim step state ───────────────────────────────────────────────────────
    const [claims, setClaims] = useState<SplitClaim[]>([]);
    // evenSplitItems: set of item IDs that have the "split evenly" toggle on.
    const [evenSplitItems, setEvenSplitItems] = useState<Set<string>>(new Set());

    // ── Confirm / submitting ───────────────────────────────────────────────────
    const [submitting, setSubmitting] = useState(false);

    // ─── Derived ───────────────────────────────────────────────────────────────

    const statedTotalNum = parseMoneyInput(statedTotal, billCurrency) || 0;
    const symbol = useMemo(() => currencySymbolFrom(billCurrency), [billCurrency]);
    const billDigits = currencyFractionDigits(billCurrency);
    const reconcile = useMemo(
        () => (items.length > 0 ? reconcileReceipt(items, statedTotalNum, billCurrency) : null),
        [items, statedTotalNum, billCurrency],
    );
    const splitResult = useMemo(
        () =>
            computeSplit(
                items,
                claims,
                participants,
                organizerId,
                statedTotalNum > 0 ? statedTotalNum : undefined,
                billCurrency,
            ),
        [items, claims, participants, organizerId, statedTotalNum, billCurrency],
    );

    // ─── 'mine' step derived (self-claim: organizer's own picks) ──────────────

    // Only `kind === 'item'` rows are claimable — tax / service / discount lines
    // are shared out by computeSplit when the bill is finalized.
    const claimableItems = useMemo(() => items.filter((it) => it.kind === 'item'), [items]);

    const mineSubtotal = useMemo(
        () =>
            roundMoney(
                claimableItems.reduce((sum, it) => sum + (mineQtyById[it.id] ?? 0) * it.unitPrice, 0),
                billCurrency,
            ),
        [claimableItems, mineQtyById, billCurrency],
    );

    const minePickedCount = useMemo(
        () => claimableItems.reduce((n, it) => n + ((mineQtyById[it.id] ?? 0) > 0 ? 1 : 0), 0),
        [claimableItems, mineQtyById],
    );

    /** Set the organizer's own claimed qty for a line item (0 clears it). */
    const setMineQty = useCallback((lineItemId: string, qty: number) => {
        setMineQtyById((prev) => {
            const next = { ...prev };
            if (qty <= 0) delete next[lineItemId];
            else next[lineItemId] = qty;
            return next;
        });
    }, []);

    // ─── Step navigation ───────────────────────────────────────────────────────

    const goBack = useCallback(() => {
        const idx = activeSteps.indexOf(step);
        if (idx <= 0) {
            safeGoBack('/split-bill');
        } else {
            setStep(activeSteps[idx - 1]);
        }
    }, [step, activeSteps]);

    const goNext = useCallback(() => {
        const idx = activeSteps.indexOf(step);
        if (idx >= 0 && idx < activeSteps.length - 1) {
            setStep(activeSteps[idx + 1]);
        }
    }, [step, activeSteps]);

    // ─── Capture step handlers ─────────────────────────────────────────────────

    const handleCapture = useCallback(
        async (mode: 'camera' | 'library') => {
            try {
                // 'camera' opens the in-app camera so a multi-page receipt can be
                // shot in one run; 'library' lets the user pick up to
                // MAX_RECEIPT_PAGES photos of one receipt.
                let images: PickedReceiptImage[];
                if (mode === 'camera') {
                    const shots = await openCamera({
                        mode: 'receipt',
                        subject: translateUiString('Receipt'),
                        maxShots: MAX_RECEIPT_PAGES,
                        footnote: translateUiString('Photos are read, then discarded — never stored'),
                    });
                    if (!shots.length) return;
                    images = await readCapturedReceiptImages(shots);
                } else {
                    images = await captureReceiptImage(mode);
                }
                if (!images.length) {
                    return;
                }
                // Start the scanning animation only now — a photo is selected and
                // OCR is about to run — not while the picker is still open.
                setScanning(true);
                const scanStart = Date.now();
                setCapturedUri(images[0].uri);
                const receipt = await scanReceipt(images, currencyCode ?? 'GBP');

                // Populate review step with scan results.
                const scanCurrency = receipt.currency || currencyCode || 'GBP';
                setMerchant(receipt.merchant);
                setStatedTotal(
                    receipt.total > 0 ? receipt.total.toFixed(currencyFractionDigits(scanCurrency)) : '',
                );
                setBillCurrency(scanCurrency);
                setItems(receipt.lineItems);
                setDroppedTax(receipt.droppedTax);
                setMissingTax(receipt.missingTax);
                applyTaxOnceRef.current = createTaxCorrectionApplier();

                const itemCount = receipt.lineItems.filter((li) => li.kind === 'item').length;
                Analytics.receiptScanned({ items: itemCount });
                // A heuristic that moves real money needs a production signal.
                // No amounts or merchant names leave the device.
                if (receipt.droppedTax > 0 || receipt.missingTax > 0) {
                    Analytics.receiptTaxHeuristic({
                        direction: receipt.droppedTax > 0 ? 'dropped' : 'missing',
                        currency: scanCurrency,
                        items: itemCount,
                    });
                }

                // Let the scan animation play its full transform→beam sequence even
                // when OCR returns quickly (~1s), so it isn't cut short.
                const elapsed = Date.now() - scanStart;
                const MIN_SCAN_MS = 2400;
                if (elapsed < MIN_SCAN_MS) {
                    await new Promise((resolve) => setTimeout(resolve, MIN_SCAN_MS - elapsed));
                }

                goNext();
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                // lib/receiptScan.ts throws source-keyed English literals
                // (RECEIPT_UNREADABLE_MSG and friends) precisely so they can be
                // translated here; alerting err.message raw left seven locales
                // of translation dead. Anything else falls through unchanged.
                Alert.alert(translateUiString('Scan failed'), translateUiString(msg));
            } finally {
                setScanning(false);
            }
        },
        [currencyCode, goNext, openCamera],
    );

    // ─── Review step handlers ──────────────────────────────────────────────────

    const updateItem = useCallback((id: string, patch: Partial<SplitLineItem>) => {
        setItems((prev) =>
            prev.map((it) => {
                if (it.id !== id) return it;
                const next = { ...it, ...patch };
                // Recompute lineTotal when qty or unitPrice changes.
                if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
                    next.lineTotal = roundMoney(next.quantity * next.unitPrice, billCurrency);
                }
                return next;
            }),
        );
    }, [billCurrency]);

    const removeItem = useCallback((id: string) => {
        setItems((prev) => prev.filter((it) => it.id !== id));
        setClaims((prev) => prev.filter((c) => c.lineItemId !== id));
    }, []);

    const addManualItem = useCallback(() => {
        const newItem: SplitLineItem = {
            // makeLocalId, not `manual-${Date.now()}` — two taps inside the same
            // millisecond produced two rows sharing one React key and one id,
            // so editing or claiming either one hit both.
            id: makeLocalId(),
            name: '',
            quantity: 1,
            unitPrice: 0,
            lineTotal: 0,
            kind: 'item',
        };
        setItems((prev) => [...prev, newItem]);
    }, []);

    /**
     * The escape hatch for both tax heuristics, in both directions.
     *
     * 'dropped': the scan judged a printed VAT line to be informational and left
     * it off; the user is asserting the printed figure was really a SUBTOTAL, so
     * the true total is subtotal + VAT and the Total field moves with the row.
     * Without that move the new row would immediately show as unreconciled.
     * 'missing': no tax was printed but the rows fall short of the total, so the
     * total is already correct and only the row is added.
     *
     * The total is only rewritten when it currently parses to a real amount: the
     * old code did `parseMoneyInput(statedTotal) || 0`, so tapping this while
     * the field was cleared mid-retype recorded a £60 bill as £10 of VAT.
     */
    const applyTaxCorrection = useCallback(
        (direction: 'dropped' | 'missing') => {
            const amount = direction === 'dropped' ? droppedTax : missingTax;
            const correction = applyTaxOnceRef.current({
                parsedTotal: parseMoneyInput(statedTotal, billCurrency),
                amount,
                direction,
                currency: billCurrency,
            });
            if (!correction) return;

            setItems((prev) => [...prev, correction.row]);
            if (correction.nextTotal !== null) setStatedTotal(correction.nextTotal);

            setDroppedTax(0);
            setMissingTax(0);
            Analytics.receiptTaxCorrected({ direction, currency: billCurrency });
        },
        [billCurrency, droppedTax, missingTax, statedTotal],
    );

    // ─── Participants step handlers ────────────────────────────────────────────

    const handleFriendToggle = useCallback(
        (uid: string) => {
            setParticipants((prev) => {
                const existingIdx = prev.findIndex((p) => p.userId === uid);
                if (existingIdx >= 0) {
                    return prev.filter((_, i) => i !== existingIdx);
                }
                const friend = friendsData.friends.find((f) => f.user_id === uid);
                const resolved = friend ? resolveDisplayName(friend, '').trim() : '';
                const label = resolved || (friend?.username ? `@${friend.username}` : 'Friend');
                return [
                    ...prev,
                    {
                        id: `friend-${uid}-${Date.now()}`,
                        name: label,
                        userId: uid,
                    },
                ];
            });
        },
        [friendsData.friends],
    );

    const removeParticipant = useCallback((id: string) => {
        setParticipants((prev) => prev.filter((p) => p.id !== id || p.isSelf));
        setClaims((prev) => prev.filter((c) => c.participantId !== id));
    }, []);

    // ─── Claim step handlers ───────────────────────────────────────────────────

    /**
     * Set a participant's claimed qty for an item.
     * Aggregates into a single claim (UNIQUE(lineItemId, participantId)).
     */
    const setClaimQty = useCallback(
        (lineItemId: string, participantId: string, qty: number) => {
            setClaims((prev) => {
                const without = prev.filter(
                    (c) => !(c.lineItemId === lineItemId && c.participantId === participantId),
                );
                if (qty <= 0) return without;
                return [...without, { lineItemId, participantId, claimedQty: qty }];
            });
        },
        [],
    );

    const toggleEvenSplit = useCallback(
        (itemId: string) => {
            const item = items.find((it) => it.id === itemId);
            if (!item) return;
            const n = participants.length;

            setEvenSplitItems((prev) => {
                const next = new Set(prev);
                if (next.has(itemId)) {
                    next.delete(itemId);
                    // Remove even-split claims for this item.
                    setClaims((c) => c.filter((x) => x.lineItemId !== itemId));
                } else {
                    // Issue fractional claims per participant. They sum to EXACTLY
                    // the line quantity: qty/n per head rounds up (2 ÷ 3 × 3 = 2.01)
                    // and splitbill-create rejects the overshoot at creation.
                    const shares = evenShares(item.quantity, n);
                    if (shares.length !== n) return prev;
                    next.add(itemId);
                    setClaims((prev2) => {
                        const without = prev2.filter((c) => c.lineItemId !== itemId);
                        const newClaims = participants.map((p, i) => ({
                            lineItemId: itemId,
                            participantId: p.id,
                            claimedQty: shares[i],
                        }));
                        return [...without, ...newClaims];
                    });
                }
                return next;
            });
        },
        [items, participants],
    );

    // ─── Confirm / create ──────────────────────────────────────────────────────

    const handleCreate = useCallback(async () => {
        if (submitting) return;
        try {
            setSubmitting(true);

            // Build line items payload (ref = index in items array).
            const lineItemsPayload = items.map((it, idx) => ({
                ref: idx,
                name: it.name || 'Item',
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                lineTotal: it.lineTotal,
                kind: it.kind,
            }));

            // Build claims payload — map lineItemId → index ref, participantId → contactName.
            const claimsPayload = claims.flatMap((c) => {
                const itemIdx = items.findIndex((it) => it.id === c.lineItemId);
                const item = items[itemIdx];
                const participant = participants.find((p) => p.id === c.participantId);
                if (itemIdx < 0 || !item || !participant) return [];
                return [{
                    lineItemRef: itemIdx,
                    participantName: participant.name,
                    claimedQty: c.claimedQty,
                    claimedAmount: roundMoney(c.claimedQty * item.unitPrice, billCurrency),
                }];
            });

            // Filter OUT participants whose computed total is 0
            // (splitbill-create requires amountOwed > 0).
            const participantPayload = splitResult.participantTotals
                .filter((pt) => pt.total > 0)
                .flatMap((pt) => {
                    const p = participants.find((x) => x.id === pt.participantId);
                    if (!p) return [];
                    return [{
                        contactName: p.name,
                        amountOwed: roundMoney(pt.total, billCurrency),
                        isSelf: p.isSelf === true,
                        userId: p.userId ?? null,
                    }];
                });

            if (participantPayload.length === 0) {
                Alert.alert(
                    translateUiString('Nothing assigned'),
                    translateUiString('Assign items to at least one person before creating the bill.'),
                );
                return;
            }

            // Use invokeAuthedFunction directly to pass the extended lineItems/claims
            // fields which are not yet typed on createSplitBill (they are optional
            // backend extensions added by C-BACKEND that remain backward-compatible).
            const { data, error } = await invokeAuthedFunction<{ billId: string; inviteCode: string }>(
                'splitbill-create',
                {
                    body: {
                        title: merchant.trim() || translateUiString('Receipt'),
                        totalAmount: statedTotalNum,
                        currency: billCurrency.toUpperCase(),
                        payeeBankAccountId: null,
                        direction: 'owed_to_me',
                        participants: participantPayload,
                        lineItems: lineItemsPayload,
                        claims: claimsPayload,
                    },
                },
            );

            if (error || !data?.billId) {
                throw error ?? new Error('No bill ID returned');
            }

            Analytics.splitFinalized({
                item_count: items.length,
                participant_count: participantPayload.length,
            });
            trackFriendsUsed('split_bill_scan', participantPayload.filter((p) => !p.isSelf && !!p.userId).length);

            router.replace(`/split-bill/${data.billId}` as any);
        } catch (err) {
            handleEdgeError(err, { title: translateUiString('Could not create bill') });
        } finally {
            setSubmitting(false);
        }
    }, [
        submitting,
        items,
        claims,
        participants,
        splitResult,
        merchant,
        statedTotalNum,
        billCurrency,
        router,
        handleEdgeError,
    ]);

    // ─── Self-claim create ───────────────────────────────────────────────────────
    // Friends pick their own items on the join screen, so there is no per-item
    // assignment step for THEM. The organizer still taps what they had on the
    // 'mine' step first, so those items are already claimed and can't be taken by
    // a friend by accident. Create the bill with claimMode:'self' + the
    // organizer's claims, then drop the organizer onto the Share screen.

    const handleCreateSelfClaim = useCallback(async () => {
        if (submitting) return;
        try {
            setSubmitting(true);

            const lineItemsPayload = items.map((it, idx) => ({
                ref: idx,
                name: it.name || 'Item',
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                lineTotal: it.lineTotal,
                kind: it.kind,
            }));

            // Self-claim participants carry no pre-assigned amount; the organizer
            // (is_self) is always included so they can claim + finalize. Named
            // friends are seeded as accepted-pending slots they can pick on join.
            const participantPayload = participants
                .filter((p) => p.isSelf || p.name.trim())
                .map((p) => ({
                    contactName: p.isSelf ? (p.name.trim() || translateUiString('You')) : p.name.trim(),
                    amountOwed: 0,
                    isSelf: p.isSelf === true,
                    userId: p.userId ?? null,
                }));

            // The organizer's own picks, keyed by the SAME contactName that went
            // into participantPayload above and the SAME ref index as
            // lineItemsPayload, so the server can join them up.
            const selfParticipant = participants.find((p) => p.isSelf);
            const selfContactName = selfParticipant
                ? (selfParticipant.name.trim() || translateUiString('You'))
                : translateUiString('You');

            const selfClaimsPayload = items.flatMap((it, idx) => {
                if (it.kind !== 'item') return [];
                const qty = mineQtyById[it.id] ?? 0;
                if (qty <= 0) return [];
                return [{
                    lineItemRef: idx,
                    participantName: selfContactName,
                    claimedQty: qty,
                    claimedAmount: roundMoney(qty * it.unitPrice, billCurrency),
                }];
            });

            const result = await createSplitBill({
                title: merchant.trim() || translateUiString('Receipt'),
                totalAmount: statedTotalNum,
                currency: billCurrency.toUpperCase(),
                payeeBankAccountId: null,
                direction: 'owed_to_me',
                participants: participantPayload,
                lineItems: lineItemsPayload,
                claims: selfClaimsPayload,
                claimMode: 'self',
            });

            if (!result?.billId || !result?.inviteCode) {
                throw new Error('No bill ID returned');
            }

            track('selfclaim_bill_created', {
                items: items.filter((it) => it.kind === 'item').length,
                participants: participantPayload.length,
                organizer_claims: selfClaimsPayload.length,
            });

            // Best-effort push to any friend-participants seeded via the picker.
            if (participantPayload.some((p) => p.userId)) {
                void invokeAuthedFunction('notify-split-bill-invite', {
                    body: { bill_id: result.billId },
                }).catch(() => {});
            }

            setShareCode(result.inviteCode);
            setShareBillId(result.billId);
            setStep('share');
        } catch (err) {
            handleEdgeError(err, { title: translateUiString('Could not create bill') });
        } finally {
            setSubmitting(false);
        }
    }, [
        submitting,
        items,
        mineQtyById,
        participants,
        merchant,
        statedTotalNum,
        billCurrency,
        handleEdgeError,
    ]);

    // ─── Share step helpers ──────────────────────────────────────────────────────

    const shareMessage = useMemo(
        () =>
            shareCode
                ? buildShareMessage({
                      kind: 'split',
                      code: shareCode,
                      title: merchant.trim() || translateUiString('Receipt', memoLanguage),
                  })
                : '',
        [shareCode, merchant, memoLanguage],
    );
    const shareUrl = useMemo(
        () => (shareCode ? buildInviteUrl('split', shareCode) : ''),
        [shareCode],
    );

    const handleShareSheet = useCallback(async () => {
        if (!shareMessage) return;
        try {
            await Share.share({ message: shareMessage });
        } catch {
            // User cancelled / share unavailable — non-fatal.
        }
    }, [shareMessage]);

    // ─── Pro gate ──────────────────────────────────────────────────────────────

    if (!viewerIsPro) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.header}>
                    <Pressable onPress={goBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
                        <ArrowLeft size={24} color={C.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>{translateUiString('Scan a receipt')}</Text>
                    <View style={{ width: 24 }} />
                </View>
                <ProGate featureKey="scanReceipt" />
            </SafeAreaView>
        );
    }

    // ─── Render ────────────────────────────────────────────────────────────────

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Header */}
            <View style={styles.header}>
                <Pressable onPress={goBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Scan a receipt')}</Text>
                <View style={{ width: 24 }} />
            </View>

            {/* Step indicator */}
            <View style={styles.stepRow}>
                {activeSteps.map((s, i) => (
                    <View
                        key={s}
                        style={[
                            styles.stepDot,
                            s === step && styles.stepDotActive,
                            activeSteps.indexOf(step) > i && styles.stepDotDone,
                        ]}
                    />
                ))}
            </View>

            {/* ── Step: capture ─────────────────────────────────────────────── */}
            {step === 'capture' && (
                <View style={styles.captureContainer}>
                    <ReceiptText size={64} color={C.emerald} style={{ marginBottom: 24 }} />
                    <Text style={styles.captureTitle}>{translateUiString('Scan a receipt')}</Text>
                    <Text style={styles.captureSubtitle}>
                        {translateUiString("Take a photo or choose from your library — we'll read the items and split them for you. Long receipt? Add up to 2 photos and we'll read them as one bill.")}
                    </Text>

                    {capturedUri && !scanning && (
                        <Image
                            source={{ uri: capturedUri }}
                            style={styles.previewImage}
                            resizeMode="cover"
                        />
                    )}

                    {scanning ? (
                        <ReceiptScanBeam />
                    ) : (
                        <View style={styles.captureButtons}>
                            <Pressable
                                style={styles.captureBtn}
                                onPress={() => handleCapture('camera')}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Take a photo')}
                            >
                                <Camera size={22} color={C.bg} />
                                <Text style={styles.captureBtnText}>{translateUiString('Take a photo')}</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.captureBtn, styles.captureBtnSecondary]}
                                onPress={() => handleCapture('library')}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Choose from library')}
                            >
                                <ImageIcon size={22} color={C.emerald} />
                                <Text style={[styles.captureBtnText, { color: C.emerald }]}>
                                    {translateUiString('Choose from library')}
                                </Text>
                            </Pressable>
                        </View>
                    )}
                </View>
            )}

            {/* ── Step: review ──────────────────────────────────────────────── */}
            {step === 'review' && (
                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                        <Text style={styles.stepHeading}>{translateUiString('Review items')}</Text>
                        <Text style={styles.stepSubheading}>
                            {translateUiString('Edit names, quantities, and prices if needed.')}
                        </Text>

                        {/* Merchant + total */}
                        <Text style={styles.label}>{translateUiString('Merchant')}</Text>
                        <TextInput
                            style={styles.input}
                            value={merchant}
                            onChangeText={setMerchant}
                            placeholder={translateUiString("e.g. Nando's")}
                            placeholderTextColor={C.muted}
                            maxLength={80}
                        />

                        <View style={styles.row}>
                            <View style={{ flex: 2 }}>
                                <Text style={styles.label}>{translateUiString('Total')}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={statedTotal}
                                    onChangeText={setStatedTotal}
                                    placeholder="0.00"
                                    placeholderTextColor={C.muted}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>{translateUiString('Currency')}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={billCurrency}
                                    onChangeText={(v) => setBillCurrency(v.toUpperCase().slice(0, 3))}
                                    placeholder="GBP"
                                    placeholderTextColor={C.muted}
                                    autoCapitalize="characters"
                                    maxLength={3}
                                />
                            </View>
                        </View>

                        {/* Tax warnings — deliberately ABOVE the item list and
                            styled as a warning, not a hint. On a 40-row till
                            roll (exactly the receipt these exist for) anything
                            below the rows is off-screen, and muted grey read as
                            a disabled note rather than money the user may be
                            about to mis-split. */}
                        {droppedTax > 0 && (
                            <View style={styles.taxWarning}>
                                <Text style={styles.taxWarningText}>
                                    {translateUiString('VAT looked already included in the prices, so it was not added on top.')}{' '}
                                    {formatMoneyAnyCurrency(droppedTax, billCurrency)}
                                </Text>
                                <Pressable
                                    onPress={() => applyTaxCorrection('dropped')}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Add it back')}
                                    hitSlop={8}
                                >
                                    <Text style={styles.taxWarningAction}>{translateUiString('Add it back')}</Text>
                                </Pressable>
                            </View>
                        )}
                        {missingTax > 0 && (
                            <View style={styles.taxWarning}>
                                <Text style={styles.taxWarningText}>
                                    {translateUiString('The items add up to less than the total. The difference is probably tax.')}{' '}
                                    {formatMoneyAnyCurrency(missingTax, billCurrency)}
                                </Text>
                                <Pressable
                                    onPress={() => applyTaxCorrection('missing')}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Add as tax')}
                                    hitSlop={8}
                                >
                                    <Text style={styles.taxWarningAction}>{translateUiString('Add as tax')}</Text>
                                </Pressable>
                            </View>
                        )}

                        {/* Line items */}
                        <Text style={[styles.label, { marginTop: 16 }]}>{translateUiString('Line items')}</Text>
                        {items.map((item) => (
                            <View key={item.id} style={styles.itemRow}>
                                <View style={{ flex: 1, gap: 4 }}>
                                    <TextInput
                                        style={styles.itemNameInput}
                                        value={item.name}
                                        onChangeText={(v) => updateItem(item.id, { name: v })}
                                        placeholder={translateUiString('Item name')}
                                        placeholderTextColor={C.muted}
                                    />
                                    <View style={styles.itemMeta}>
                                        <Text style={styles.itemKindPill}>{item.kind}</Text>
                                        <TextInput
                                            style={styles.itemSmallInput}
                                            value={item.quantity.toString()}
                                            onChangeText={(v) => {
                                                const n = parseFloat(v);
                                                if (!isNaN(n) && n > 0) updateItem(item.id, { quantity: n });
                                            }}
                                            placeholder="qty"
                                            placeholderTextColor={C.muted}
                                            keyboardType="decimal-pad"
                                        />
                                        <Text style={styles.itemMetaSep}>{'×'}</Text>
                                        <TextInput
                                            style={styles.itemSmallInput}
                                            value={item.unitPrice.toFixed(billDigits)}
                                            onChangeText={(v) => {
                                                const n = parseMoneyInput(v, billCurrency);
                                                if (n !== null) updateItem(item.id, { unitPrice: n });
                                            }}
                                            placeholder="price"
                                            placeholderTextColor={C.muted}
                                            keyboardType="decimal-pad"
                                        />
                                        <Text style={styles.itemTotal}>
                                            {symbol}{item.lineTotal.toFixed(billDigits)}
                                        </Text>
                                    </View>
                                </View>
                                <Pressable
                                    onPress={() => removeItem(item.id)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Remove item')}
                                    style={{ padding: 4 }}
                                >
                                    <Minus size={18} color={C.muted} />
                                </Pressable>
                            </View>
                        ))}

                        <Pressable style={styles.addItemBtn} onPress={addManualItem}>
                            <Plus size={16} color={C.emerald} />
                            <Text style={styles.addItemBtnText}>{translateUiString('Add item')}</Text>
                        </Pressable>

                        {/* Reconcile banner */}
                        {reconcile && !reconcile.reconciled && statedTotalNum > 0 && (
                            <View style={styles.reconcileBanner}>
                                <Text style={styles.reconcileText}>
                                    {translateUiString('Unreconciled')}{' '}
                                    {symbol}{Math.abs(reconcile.remainder).toFixed(billDigits)}
                                    {reconcile.remainder > 0
                                        ? ` — ${translateUiString('the total is higher than items; add a row if needed.')}`
                                        : ` — ${translateUiString('items exceed the stated total.')}`}
                                </Text>
                            </View>
                        )}

                        <Pressable
                            style={[styles.nextBtn, items.length === 0 && { opacity: 0.5 }]}
                            onPress={() => {
                                if (items.length === 0) {
                                    Alert.alert(
                                        translateUiString('No items'),
                                        translateUiString('Add at least one item before continuing.'),
                                    );
                                    return;
                                }
                                Analytics.splitItemsCreated({ count: items.length });
                                goNext();
                            }}
                            disabled={items.length === 0}
                        >
                            <Text style={styles.nextBtnText}>{translateUiString('Next — add participants')}</Text>
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            )}

            {/* ── Step: participants ────────────────────────────────────────── */}
            {step === 'participants' && (
                <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                    <Text style={styles.stepHeading}>{translateUiString("Who's splitting this?")}</Text>
                    <Text style={styles.stepSubheading}>
                        {translateUiString('Add friends from your list or type names below. You are always included.')}
                    </Text>

                    {/* Collapsible: a long friends list must never push the
                        participant fields and Continue button off the screen. */}
                    <FriendPicker
                        collapsible
                        label={translateUiString('Add friends')}
                        selectedUserIds={participants
                            .map((p) => p.userId)
                            .filter((id): id is string => !!id)}
                        onToggle={handleFriendToggle}
                        emptyHint={translateUiString(
                            'No friends yet — tap Friends on your Dashboard to add some first, or continue without.',
                        )}
                    />

                    {/* Participant list — "You" is locked */}
                    <Text style={[styles.label, { marginTop: 16 }]}>{translateUiString('Participants')}</Text>
                    {participants.map((p) => (
                        <View key={p.id} style={styles.participantRow}>
                            <TextInput
                                style={[styles.input, { flex: 1 }, p.isSelf ? styles.lockedInput : null]}
                                value={p.name}
                                onChangeText={(v) =>
                                    setParticipants((prev) =>
                                        prev.map((x) => (x.id === p.id ? { ...x, name: v } : x)),
                                    )
                                }
                                placeholder={translateUiString('Name')}
                                placeholderTextColor={C.muted}
                                editable={!p.isSelf}
                            />
                            {!p.isSelf && (
                                <Pressable
                                    onPress={() => removeParticipant(p.id)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Remove participant')}
                                >
                                    <Minus size={18} color={C.muted} />
                                </Pressable>
                            )}
                        </View>
                    ))}
                    <Pressable
                        style={styles.addItemBtn}
                        onPress={() =>
                            setParticipants((prev) => [
                                ...prev,
                                { id: `manual-${Date.now()}`, name: '' },
                            ])
                        }
                    >
                        <Plus size={16} color={C.emerald} />
                        <Text style={styles.addItemBtnText}>{translateUiString('Add person')}</Text>
                    </Pressable>

                    <Pressable
                        style={[
                            styles.nextBtn,
                            participants.filter((p) => p.name.trim()).length < 1 && { opacity: 0.5 },
                        ]}
                        onPress={() => {
                            const named = participants.filter((p) => p.name.trim());
                            if (named.length < 1) {
                                Alert.alert(
                                    translateUiString('No participants'),
                                    translateUiString('Add at least one person to split with.'),
                                );
                                return;
                            }
                            goNext();
                        }}
                    >
                        <Text style={styles.nextBtnText}>{translateUiString('Next — how to split')}</Text>
                    </Pressable>
                </ScrollView>
            )}

            {/* ── Step: mode (assign yourself vs let everyone pick) ──────────── */}
            {step === 'mode' && (
                <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                    <Text style={styles.stepHeading}>{translateUiString('How do you want to split?')}</Text>
                    <Text style={styles.stepSubheading}>
                        {translateUiString('Assign each item yourself, or share a link and let everyone tap what they ordered.')}
                    </Text>

                    <Pressable
                        style={[styles.modeCard, claimMode === 'self' && styles.modeCardActive]}
                        onPress={() => setClaimMode('self')}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Let everyone pick their own')}
                    >
                        <View style={styles.modeIcon}>
                            <Hand size={22} color={C.emerald} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.modeTitle}>{translateUiString('Let everyone pick their own')}</Text>
                            <Text style={styles.modeDesc}>
                                {translateUiString('You tap what you had, then friends tap theirs — totals update live.')}
                            </Text>
                        </View>
                        {claimMode === 'self' && <Check size={20} color={C.emerald} />}
                    </Pressable>

                    <Pressable
                        style={[styles.modeCard, claimMode === 'creator' && styles.modeCardActive]}
                        onPress={() => setClaimMode('creator')}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Assign items myself')}
                    >
                        <View style={styles.modeIcon}>
                            <UserCog size={22} color={C.emerald} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.modeTitle}>{translateUiString('Assign items myself')}</Text>
                            <Text style={styles.modeDesc}>
                                {translateUiString('You decide who had what, then create the bill.')}
                            </Text>
                        </View>
                        {claimMode === 'creator' && <Check size={20} color={C.emerald} />}
                    </Pressable>

                    <Pressable style={styles.nextBtn} onPress={goNext}>
                        <Text style={styles.nextBtnText}>
                            {claimMode === 'self'
                                ? translateUiString('Next')
                                : translateUiString('Next — assign items')}
                        </Text>
                    </Pressable>
                </ScrollView>
            )}

            {/* ── Step: mine (self-claim — organizer picks their OWN items) ─── */}
            {step === 'mine' && (
                <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                    <Text style={styles.stepHeading}>{translateUiString('Tap what you had')}</Text>
                    <Text style={styles.stepSubheading}>
                        {translateUiString("Friends will only see what's left.")}
                    </Text>

                    {claimableItems.length === 0 ? (
                        <Text style={styles.mineHint}>
                            {translateUiString('No items to pick on this receipt.')}
                        </Text>
                    ) : (
                        claimableItems.map((item) => {
                            const qty = mineQtyById[item.id] ?? 0;
                            const picked = qty > 0;
                            const canAdd = qty < item.quantity;
                            // Nobody else can have claimed yet — the bill does not
                            // exist until this step's button fires.
                            const remaining = round2(item.quantity - qty);
                            return (
                                <Pressable
                                    key={item.id}
                                    style={[styles.mineRow, picked && styles.mineRowActive]}
                                    onPress={() => {
                                        // Tap = claim one. A second tap only un-claims a
                                        // single-quantity item; for multiples the +/- stepper
                                        // owns the count so a stray tap never wipes a 2 to 0.
                                        if (!picked) setMineQty(item.id, 1);
                                        else if (item.quantity <= 1) setMineQty(item.id, 0);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: picked }}
                                    accessibilityLabel={item.name || translateUiString('Item')}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.mineName} numberOfLines={1}>
                                            {item.name}
                                        </Text>
                                        <Text style={styles.mineMeta}>
                                            {symbol}{item.unitPrice.toFixed(billDigits)}
                                            {item.quantity > 1 ? `  ·  ${remaining} ${translateUiString('left')}` : ''}
                                        </Text>
                                    </View>

                                    {item.quantity > 1 ? (
                                        <View style={styles.qtyControl}>
                                            <Pressable
                                                onPress={() => setMineQty(item.id, Math.max(0, round2(qty - 1)))}
                                                style={styles.qtyBtn}
                                                disabled={qty <= 0}
                                                accessibilityRole="button"
                                                accessibilityLabel={translateUiString('Remove one')}
                                            >
                                                <Minus size={14} color={qty <= 0 ? C.border : C.text} />
                                            </Pressable>
                                            <Text style={styles.qtyText}>{qty}</Text>
                                            <Pressable
                                                onPress={() => {
                                                    if (canAdd) setMineQty(item.id, round2(qty + 1));
                                                }}
                                                style={styles.qtyBtn}
                                                disabled={!canAdd}
                                                accessibilityRole="button"
                                                accessibilityLabel={translateUiString('Add one')}
                                            >
                                                <Plus size={14} color={!canAdd ? C.border : C.text} />
                                            </Pressable>
                                        </View>
                                    ) : (
                                        <View style={[styles.mineCheck, picked && styles.mineCheckOn]}>
                                            {picked && <Check size={16} color={C.bg} />}
                                        </View>
                                    )}

                                    <Text style={styles.mineAmount}>
                                        {symbol}{roundMoney(qty * item.unitPrice, billCurrency).toFixed(billDigits)}
                                    </Text>
                                </Pressable>
                            );
                        })
                    )}

                    {claimableItems.length > 0 && (
                        <View style={styles.totalsCard}>
                            <View style={styles.totalRow}>
                                <Text style={styles.totalName}>{translateUiString('Your items')}</Text>
                                <Text style={styles.totalAmount}>
                                    {symbol}{mineSubtotal.toFixed(billDigits)}
                                </Text>
                            </View>
                        </View>
                    )}

                    {claimableItems.length > 0 && minePickedCount === 0 && (
                        <Text style={styles.mineHint}>
                            {translateUiString("Nothing picked yet — that's fine if you paid but had nothing.")}
                        </Text>
                    )}

                    <Pressable
                        style={[styles.nextBtn, submitting && { opacity: 0.6 }]}
                        onPress={() => {
                            void handleCreateSelfClaim();
                        }}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <ActivityIndicator color={C.bg} />
                        ) : (
                            <Text style={styles.nextBtnText}>{translateUiString('Create & share')}</Text>
                        )}
                    </Pressable>
                </ScrollView>
            )}

            {/* ── Step: claim ───────────────────────────────────────────────── */}
            {step === 'claim' && (
                <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                    <Text style={styles.stepHeading}>{translateUiString('Who had what?')}</Text>

                    {/* Unassigned chip */}
                    {splitResult.unclaimedAmount > 0 && (
                        <View style={styles.unassignedChip}>
                            <SplitSquareHorizontal size={16} color={C.amber} />
                            <Text style={styles.unassignedText}>
                                {translateUiString('Unassigned')}{' '}
                                {symbol}{splitResult.unclaimedAmount.toFixed(billDigits)}
                            </Text>
                        </View>
                    )}

                    {/* Per-item claim rows — only 'item' kind rows are claimable */}
                    {items.filter((it) => it.kind === 'item').map((item) => {
                        const remaining = remainingQtyForItem(item, claims);
                        const isEven = evenSplitItems.has(item.id);
                        return (
                            <View key={item.id} style={styles.claimItemCard}>
                                <View style={styles.claimItemHeader}>
                                    <Text style={styles.claimItemName} numberOfLines={1}>
                                        {item.name}
                                    </Text>
                                    <Text style={styles.claimItemPrice}>
                                        {symbol}{item.lineTotal.toFixed(billDigits)}
                                        {item.quantity > 1 ? ` (×${item.quantity})` : ''}
                                    </Text>
                                </View>

                                {/* Even-split toggle */}
                                <View style={styles.evenSplitRow}>
                                    <Text style={styles.evenSplitLabel}>{translateUiString('Split evenly')}</Text>
                                    <Switch
                                        value={isEven}
                                        onValueChange={() => {
                                            toggleEvenSplit(item.id);
                                            Analytics.splitClaimMade({ item: item.name, even: !isEven });
                                        }}
                                        trackColor={{ true: C.emerald, false: C.border }}
                                        thumbColor={C.text}
                                    />
                                </View>

                                {/* Per-participant qty steppers (hidden when even-split) */}
                                {!isEven &&
                                    participants.map((p) => {
                                        const myQty =
                                            claims.find(
                                                (c) =>
                                                    c.lineItemId === item.id &&
                                                    c.participantId === p.id,
                                            )?.claimedQty ?? 0;
                                        const max = myQty + remaining;
                                        return (
                                            <View key={p.id} style={styles.claimParticipantRow}>
                                                <View style={styles.claimAvatarWrap}>
                                                    <View style={[styles.claimAvatar, { backgroundColor: avatarColor(p.id) }]}>
                                                        <Text style={styles.claimAvatarInitial}>
                                                            {avatarInitial(p.name || '?')}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View style={styles.qtyControl}>
                                                    <Pressable
                                                        onPress={() =>
                                                            setClaimQty(
                                                                item.id,
                                                                p.id,
                                                                Math.max(0, round2(myQty - 1)),
                                                            )
                                                        }
                                                        style={styles.qtyBtn}
                                                        disabled={myQty <= 0}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={translateUiString('Decrease')}
                                                    >
                                                        <Minus
                                                            size={14}
                                                            color={myQty <= 0 ? C.border : C.text}
                                                        />
                                                    </Pressable>
                                                    <Text style={styles.qtyText}>{myQty}</Text>
                                                    <Pressable
                                                        onPress={() => {
                                                            if (myQty < max) {
                                                                setClaimQty(
                                                                    item.id,
                                                                    p.id,
                                                                    round2(myQty + 1),
                                                                );
                                                                Analytics.splitClaimMade({
                                                                    item: item.name,
                                                                    even: false,
                                                                });
                                                            }
                                                        }}
                                                        style={styles.qtyBtn}
                                                        disabled={myQty >= max}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={translateUiString('Increase')}
                                                    >
                                                        <Plus
                                                            size={14}
                                                            color={myQty >= max ? C.border : C.text}
                                                        />
                                                    </Pressable>
                                                </View>
                                                <Text style={styles.claimAmount}>
                                                    {symbol}{roundMoney(myQty * item.unitPrice, billCurrency).toFixed(billDigits)}
                                                </Text>
                                            </View>
                                        );
                                    })}

                                {remaining > 0 && !isEven && (
                                    <Text style={styles.remainingHint}>
                                        {remaining} {translateUiString('unclaimed')}
                                    </Text>
                                )}
                            </View>
                        );
                    })}

                    {/* Per-person running totals */}
                    {splitResult.participantTotals.some((pt) => pt.total > 0) && (
                        <View style={styles.totalsCard}>
                            <Text style={styles.totalsTitle}>{translateUiString('Running totals')}</Text>
                            {splitResult.participantTotals.map((pt) => {
                                const p = participants.find((x) => x.id === pt.participantId);
                                if (!p) return null;
                                return (
                                    <View key={pt.participantId} style={styles.totalRow}>
                                        <Text style={styles.totalName} numberOfLines={1}>
                                            {p.name}
                                        </Text>
                                        <Text style={styles.totalAmount}>
                                            {symbol}{pt.total.toFixed(billDigits)}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>
                    )}

                    <Pressable style={styles.nextBtn} onPress={goNext}>
                        <Text style={styles.nextBtnText}>{translateUiString('Next — confirm')}</Text>
                    </Pressable>
                </ScrollView>
            )}

            {/* ── Step: confirm ─────────────────────────────────────────────── */}
            {step === 'confirm' && (
                <ScrollView contentContainerStyle={styles.body}>
                    <Text style={styles.stepHeading}>{translateUiString('Confirm split')}</Text>
                    <Text style={styles.stepSubheading}>
                        {merchant || translateUiString('Receipt')} · {symbol}{statedTotalNum.toFixed(billDigits)}
                    </Text>

                    {splitResult.participantTotals
                        .filter((pt) => pt.total > 0)
                        .map((pt) => {
                            const p = participants.find((x) => x.id === pt.participantId);
                            if (!p) return null;
                            return (
                                <View key={pt.participantId} style={styles.confirmRow}>
                                    <View style={styles.confirmAvatar}>
                                        <Users size={18} color={C.emerald} />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.confirmName}>{p.name}</Text>
                                        <Text style={styles.confirmSub}>
                                            {translateUiString('Items')} {symbol}{pt.itemsSubtotal.toFixed(billDigits)}
                                            {pt.taxShare > 0 ? ` + ${translateUiString('tax')} ${symbol}${pt.taxShare.toFixed(billDigits)}` : ''}
                                            {pt.serviceShare > 0 ? ` + ${translateUiString('service')} ${symbol}${pt.serviceShare.toFixed(billDigits)}` : ''}
                                            {pt.discountShare > 0 ? ` − ${translateUiString('discount')} ${symbol}${pt.discountShare.toFixed(billDigits)}` : ''}
                                        </Text>
                                    </View>
                                    <Text style={styles.confirmAmount}>{symbol}{pt.total.toFixed(billDigits)}</Text>
                                    {p.isSelf && (
                                        <View style={styles.youPill}>
                                            <Text style={styles.youPillText}>{translateUiString('You')}</Text>
                                        </View>
                                    )}
                                </View>
                            );
                        })}

                    {splitResult.unclaimedAmount > 0 && (
                        <View style={styles.unassignedChip}>
                            <Text style={styles.unassignedText}>
                                {symbol}{splitResult.unclaimedAmount.toFixed(billDigits)} {translateUiString('unassigned — not included in the bill')}
                            </Text>
                        </View>
                    )}

                    <Pressable
                        style={[styles.nextBtn, submitting && { opacity: 0.6 }]}
                        onPress={handleCreate}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <ActivityIndicator color={C.bg} />
                        ) : (
                            <>
                                <Check size={18} color={C.bg} />
                                <Text style={styles.nextBtnText}>{translateUiString('Create & share')}</Text>
                            </>
                        )}
                    </Pressable>
                </ScrollView>
            )}

            {/* ── Step: share (self-claim — organizer shares the link) ──────── */}
            {step === 'share' && shareCode && (
                <ScrollView contentContainerStyle={styles.body}>
                    <View style={styles.shareHeroIcon}>
                        <Check size={36} color={C.emerald} />
                    </View>
                    <Text style={[styles.stepHeading, { textAlign: 'center' }]}>
                        {translateUiString('Bill created — now share it')}
                    </Text>
                    <Text style={[styles.stepSubheading, { textAlign: 'center' }]}>
                        {translateUiString('Friends tap what they ordered and pay you straight away.')}
                    </Text>

                    {/* Invite link card */}
                    <View style={styles.shareLinkCard}>
                        <Link2 size={18} color={C.muted} />
                        <Text style={styles.shareLinkText} numberOfLines={1}>
                            {shareUrl}
                        </Text>
                    </View>

                    {/* How friends actually pay the organizer back. */}
                    <PayMeCard />

                    <Pressable style={styles.nextBtn} onPress={handleShareSheet}>
                        <Share2 size={18} color={C.bg} />
                        <Text style={styles.nextBtnText}>{translateUiString('Share invite link')}</Text>
                    </Pressable>

                    <CopyButton
                        value={shareMessage}
                        label="Copy link"
                        style={styles.shareSecondaryBtn}
                    />

                    <Pressable
                        style={styles.shareDoneBtn}
                        onPress={() => {
                            if (shareBillId) router.replace(`/split-bill/${shareBillId}` as any);
                            else router.replace('/split-bill');
                        }}
                    >
                        <Text style={styles.shareDoneText}>{translateUiString('View bill')}</Text>
                    </Pressable>
                </ScrollView>
            )}

            {cameraElement}
        </SafeAreaView>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    stepRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
    },
    stepDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: C.border,
    },
    stepDotActive: { backgroundColor: C.emerald, width: 20, borderRadius: 4 },
    stepDotDone: { backgroundColor: '#064E3B' },
    body: { padding: 16, gap: 12, paddingBottom: 80 },
    stepHeading: { color: C.text, fontSize: 20, fontWeight: '700', marginBottom: 4 },
    stepSubheading: { color: C.muted, fontSize: 14, lineHeight: 20, marginBottom: 8 },
    label: { color: C.text, fontSize: 13, fontWeight: '500', marginTop: 8 },
    input: {
        backgroundColor: C.surface,
        color: C.text,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        fontSize: 15,
        borderWidth: 1,
        borderColor: C.border,
        marginTop: 4,
    },
    lockedInput: { opacity: 0.7, backgroundColor: C.surfaceAlt },
    row: { flexDirection: 'row', gap: 12 },
    // Mode step
    modeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: C.surface,
        borderRadius: 14,
        padding: 16,
        borderWidth: 1.5,
        borderColor: C.border,
        marginTop: 4,
    },
    modeCardActive: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.06)' },
    modeIcon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#064E3B',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modeTitle: { color: C.text, fontSize: 15, fontWeight: '700' },
    modeDesc: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
    // Share step
    shareHeroIcon: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: '#064E3B',
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
        marginTop: 12,
        marginBottom: 8,
    },
    shareLinkCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: C.border,
        marginTop: 8,
    },
    shareLinkText: { color: C.text, fontSize: 14, flex: 1 },
    shareSecondaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: C.emerald,
        marginTop: 12,
    },
    shareSecondaryText: { color: C.emerald, fontSize: 15, fontWeight: '700' },
    shareDoneBtn: { alignItems: 'center', paddingVertical: 16, marginTop: 8 },
    shareDoneText: { color: C.muted, fontSize: 14, fontWeight: '600' },
    // Capture step
    captureContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
    captureTitle: { color: C.text, fontSize: 22, fontWeight: '700', textAlign: 'center' },
    captureSubtitle: { color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 8 },
    previewImage: { width: 200, height: 140, borderRadius: 12, marginBottom: 8 },
    scanningBox: { alignItems: 'center', gap: 12, marginTop: 16 },
    scanningText: { color: C.muted, fontSize: 14 },
    captureButtons: { width: '100%', gap: 12, marginTop: 8 },
    captureBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: C.emerald,
        paddingVertical: 16,
        borderRadius: 14,
    },
    captureBtnSecondary: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.emerald },
    captureBtnText: { color: C.bg, fontSize: 16, fontWeight: '700' },
    // Review step
    itemRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: C.surface,
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: C.border,
    },
    itemNameInput: {
        backgroundColor: C.surfaceAlt,
        color: C.text,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 14,
        borderWidth: 1,
        borderColor: C.border,
    },
    itemMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 },
    itemKindPill: {
        color: C.muted,
        fontSize: 11,
        fontWeight: '600',
        backgroundColor: C.border,
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
        textTransform: 'uppercase',
        overflow: 'hidden',
    },
    itemSmallInput: {
        backgroundColor: C.surfaceAlt,
        color: C.text,
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 6,
        fontSize: 13,
        borderWidth: 1,
        borderColor: C.border,
        minWidth: 50,
    },
    itemMetaSep: { color: C.muted, fontSize: 13 },
    itemTotal: { color: C.emerald, fontSize: 14, fontWeight: '700', marginLeft: 4 },
    addItemBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        paddingVertical: 8,
    },
    addItemBtnText: { color: C.emerald, fontSize: 13, fontWeight: '500' },
    reconcileBanner: {
        backgroundColor: 'rgba(239,68,68,0.08)',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: C.rose,
    },
    reconcileText: { color: C.rose, fontSize: 13, lineHeight: 18 },
    // Amber, matching the reconcile banner's weight: this is money that may be
    // mis-split, not a passive hint.
    taxWarning: {
        marginTop: 16,
        backgroundColor: 'rgba(245,158,11,0.10)',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.45)',
        gap: 6,
    },
    taxWarningText: { color: C.amber, fontSize: 13, lineHeight: 18 },
    taxWarningAction: { color: C.amber, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
    nextBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: C.emerald,
        padding: 16,
        borderRadius: 12,
        marginTop: 24,
    },
    nextBtnText: { color: C.bg, fontSize: 15, fontWeight: '700' },
    // Participants step
    participantRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    // Claim step
    unassignedChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(245,158,11,0.08)',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: C.amber,
    },
    unassignedText: { color: C.amber, fontSize: 13, fontWeight: '500', flex: 1 },
    claimItemCard: {
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: C.border,
        gap: 8,
    },
    claimItemHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    claimItemName: { color: C.text, fontSize: 15, fontWeight: '600', flex: 1 },
    claimItemPrice: { color: C.emerald, fontSize: 14, fontWeight: '700' },
    evenSplitRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 4,
    },
    evenSplitLabel: { color: C.muted, fontSize: 13 },
    claimParticipantRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 4,
    },
    claimParticipantName: { color: C.text, fontSize: 13, flex: 1 },
    claimAvatarWrap: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    claimAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    claimAvatarInitial: { color: '#fff', fontSize: 13, fontWeight: '700' },
    qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    qtyBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: C.surfaceAlt,
        borderWidth: 1,
        borderColor: C.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    qtyText: { color: C.text, fontSize: 14, fontWeight: '600', minWidth: 20, textAlign: 'center' },
    claimAmount: { color: C.emerald, fontSize: 13, fontWeight: '600', minWidth: 60, textAlign: 'right' },
    remainingHint: { color: C.muted, fontSize: 12, fontStyle: 'italic' },
    totalsCard: {
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: C.border,
        gap: 8,
    },
    totalsTitle: { color: C.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
    // 'mine' step (self-claim: organizer picks their own items)
    mineRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: C.border,
    },
    mineRowActive: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.08)' },
    mineName: { color: C.text, fontSize: 15, fontWeight: '600' },
    mineMeta: { color: C.muted, fontSize: 12, marginTop: 3 },
    mineCheck: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: C.surfaceAlt,
        borderWidth: 1,
        borderColor: C.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    mineCheckOn: { backgroundColor: C.emerald, borderColor: C.emerald },
    mineAmount: { color: C.emerald, fontSize: 13, fontWeight: '600', minWidth: 60, textAlign: 'right' },
    mineHint: { color: C.muted, fontSize: 13, lineHeight: 19 },
    totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    totalName: { color: C.text, fontSize: 14, flex: 1 },
    totalAmount: { color: C.emerald, fontSize: 15, fontWeight: '700' },
    // Confirm step
    confirmRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: C.border,
    },
    confirmAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#064E3B',
        alignItems: 'center',
        justifyContent: 'center',
    },
    confirmName: { color: C.text, fontSize: 15, fontWeight: '600' },
    confirmSub: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 2 },
    confirmAmount: { color: C.emerald, fontSize: 18, fontWeight: '700' },
    youPill: {
        backgroundColor: C.emerald,
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    youPillText: { color: C.bg, fontSize: 10, fontWeight: '700' },
});
