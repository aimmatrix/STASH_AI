// hooks/useReceiptExpense.ts
//
// "Scan receipt" for the expense form. Snap or pick a receipt photo, read it
// with the same gemini-proxy action split-bill uses (lib/receiptScan.ts), and
// hand the merchant + total back to the form to prefill. Nothing saves by
// itself: the user still checks the fields and taps Save. Photos are read,
// then discarded — never stored. Pro-gated under the same key as screenshot
// scanning (lib/proFeatures.ts `scanReceipt`, the receipt-reader key split-bill uses).
import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { openGlobalPaywall, useProStatus } from '../context/ProStatusContext';
import { useCurrency } from '../context/CurrencyContext';
import { currencyFractionDigits } from '../constants/Currencies';
import { Analytics } from '../lib/analytics';
import { errorCode, logDelayBucket, safeEmit, type ErrorCode } from '../lib/analyticsPolicy';
import type { JourneyHandle } from '../lib/expenseJourney';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    captureReceiptImage,
    IMAGE_TOO_LARGE_MSG,
    IMAGE_UNREADABLE_MSG,
    RECEIPT_UNREADABLE_MSG,
    RUN_TOO_LARGE_MSG,
    scanReceipt,
    TOO_MANY_PAGES_MSG,
} from '../lib/receiptScan';

export type ReceiptExpenseStatus = 'idle' | 'reading' | 'done';
export type ReceiptExpenseSurface = 'quick_expense' | 'log_sheet';
export interface ReceiptExpenseResult {
    merchant: string;
    total: number;
    /** `total` formatted for the amount field in the user's currency. */
    amountText: string;
    date: string | null;
}

/** Let the beam play a full sweep even when OCR comes back in under a second. */
export const MIN_RECEIPT_READ_MS = 1600;
const KNOWN_MESSAGES = new Set([
    RECEIPT_UNREADABLE_MSG, TOO_MANY_PAGES_MSG, RUN_TOO_LARGE_MSG, IMAGE_TOO_LARGE_MSG, IMAGE_UNREADABLE_MSG,
]);

type ImagePickerModule = typeof import('expo-image-picker');
function loadImagePicker(): ImagePickerModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-image-picker') as ImagePickerModule;
    } catch {
        return null;
    }
}

/** Analytics: the journey handle behind `journey`, or null (a throwing getter is no journey). */
function journeyOf(get: (() => JourneyHandle | null) | undefined): JourneyHandle | null {
    try {
        return get?.() ?? null;
    } catch {
        return null;
    }
}

/** Analytics: the closed error_code for a failed read (the message is only inspected here, never sent). */
function receiptErrorCode(message: string, error: unknown): { error_code: ErrorCode; error_status?: number } {
    if (message === RECEIPT_UNREADABLE_MSG) return { error_code: 'receipt_unreadable' };
    if (message === IMAGE_UNREADABLE_MSG) return { error_code: 'image_unreadable' };
    if (message === IMAGE_TOO_LARGE_MSG || message === RUN_TOO_LARGE_MSG) return { error_code: 'image_too_large' };
    if (message === TOO_MANY_PAGES_MSG) return { error_code: 'too_many_pages' };
    return errorCode(error);
}

/** Analytics: the receipt's printed day ('YYYY-MM-DD'), when the model read one. */
function receiptDayKey(date: unknown): string | undefined {
    return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : undefined;
}

/** captureReceiptImage returns [] for both "cancelled" and "denied"; tell them apart so a denial is never a dead button. */
async function permissionGranted(mode: 'camera' | 'library'): Promise<boolean> {
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) return true;
    const result = mode === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    return result.granted;
}

export function useReceiptExpense({ surface, onResult, onProRequired, journey }: {
    surface: ReceiptExpenseSurface;
    onResult: (receipt: ReceiptExpenseResult) => void;
    /** Free tap on a Pro-gated receipt scan. Defaults to the global paywall when omitted. */
    onProRequired?: () => void;
    /**
     * Analytics (schema 2): the expense journey a receipt attempt belongs to,
     * read at the moment of the attempt (Quick Expense passes its own).
     */
    journey?: () => JourneyHandle | null;
}) {
    const { viewerIsPro } = useProStatus();
    const { currencyCode } = useCurrency();
    const [status, setStatus] = useState<ReceiptExpenseStatus>('idle');
    /** Bumps once per successful read so the form can replay its "fields land" beat. */
    const [runId, setRunId] = useState(0);
    const busy = useRef(false);
    const onResultRef = useRef(onResult);
    onResultRef.current = onResult;
    const onProRequiredRef = useRef(onProRequired);
    onProRequiredRef.current = onProRequired;
    const journeyRef = useRef(journey);
    journeyRef.current = journey;

    const capture = useCallback(async (mode: 'camera' | 'library') => {
        if (busy.current) return;
        busy.current = true;
        // Analytics: one receipt attempt per capture, on the caller's journey.
        const attempt = journeyOf(journeyRef.current)?.beginAttempt('receipt_scan') ?? null;
        try {
            if (!(await permissionGranted(mode))) {
                Alert.alert(
                    translateUiString(mode === 'camera' ? 'Camera access is off' : 'Photo access is off'),
                    translateUiString('Allow access in Settings to scan a receipt.'),
                    [
                        { text: translateUiString('Cancel'), style: 'cancel' },
                        { text: translateUiString('Open Settings'), onPress: () => { void Linking.openSettings(); } },
                    ],
                );
                attempt?.captureResult({ outcome: 'blocked', errorCode: 'permission', imageSource: mode });
                return;
            }
            const images = await captureReceiptImage(mode);
            if (images.length === 0) {
                attempt?.captureResult({ outcome: 'cancelled', cancelPoint: 'picker', imageSource: mode });
                return;
            }
            setStatus('reading');
            const started = Date.now();
            const receipt = await scanReceipt(images, currencyCode ?? 'GBP');
            if (!(receipt.total > 0)) throw new Error(RECEIPT_UNREADABLE_MSG);
            // Analytics: the read itself, before the beam's minimum sweep below.
            const extractMs = Date.now() - started;
            const remaining = MIN_RECEIPT_READ_MS - (Date.now() - started);
            if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
            safeEmit(() => Analytics.expenseReceiptScanned({ surface }, { journey_id: journeyOf(journeyRef.current)?.id || undefined }));
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            const home = currencyCode ?? 'GBP';
            const foreign = !!receipt.currency && receipt.currency.toUpperCase() !== home;
            if (foreign) {
                // A €50 receipt must never land as £50: prefill the merchant only.
                Alert.alert(
                    translateUiString('Different currency'),
                    translateUiString('This receipt is in another currency. Enter the amount you paid in your own currency.'),
                );
            }
            onResultRef.current({
                merchant: receipt.merchant,
                total: receipt.total,
                amountText: foreign ? '' : receipt.total.toFixed(currencyFractionDigits(home)),
                date: receipt.date,
            });
            setStatus('done');
            setRunId((n) => n + 1);
            // Analytics: the attempt's result, after the form has its prefill. The
            // receipt's own day only leaves as a bucket (backlog B4).
            safeEmit(() => attempt?.captureResult({
                outcome: 'rows',
                resultCount: 1,
                imageSource: mode,
                imageCount: images.length,
                foreignCurrency: foreign,
                sourceDateDelay: logDelayBucket(receiptDayKey(receipt.date)),
                extractMs,
                afterJourneyEnd: journeyOf(journeyRef.current)?.isEnded() === true,
            }));
        } catch (error) {
            setStatus('idle');
            const message = error instanceof Error ? error.message : '';
            if (message === 'PRO_REQUIRED') {
                if (onProRequiredRef.current) onProRequiredRef.current();
                else openGlobalPaywall('scanReceipt');
                attempt?.captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
                return;
            }
            Alert.alert(
                translateUiString("Couldn't read that receipt"),
                translateUiString(KNOWN_MESSAGES.has(message) ? message : RECEIPT_UNREADABLE_MSG),
            );
            safeEmit(() => {
                const code = receiptErrorCode(message, error);
                attempt?.captureResult({ outcome: 'error', errorCode: code.error_code, errorStatus: code.error_status });
            });
        } finally {
            busy.current = false;
        }
    }, [currencyCode, surface]);

    const run = useCallback(() => {
        if (busy.current) return;
        if (!viewerIsPro) {
            // Analytics: a receipt attempt the Pro gate stopped (the journey goes on).
            journeyOf(journeyRef.current)?.beginAttempt('receipt_scan').captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
            if (onProRequiredRef.current) onProRequiredRef.current();
            else openGlobalPaywall('scanReceipt');
            return;
        }
        const camera = { text: translateUiString('Take a photo'), onPress: () => { void capture('camera'); } };
        const library = { text: translateUiString('Choose from library'), onPress: () => { void capture('library'); } };
        // Cancel's handler is analytics only: the Alert closes on its own, as before.
        const cancel = {
            text: translateUiString('Cancel'),
            style: 'cancel' as const,
            onPress: () => {
                journeyOf(journeyRef.current)?.beginAttempt('receipt_scan').captureResult({ outcome: 'cancelled', cancelPoint: 'method_choice' });
            },
        };
        // Android lays three buttons out right-to-left from the end of the list.
        Alert.alert(translateUiString('Scan a receipt'), undefined, Platform.OS === 'android' ? [cancel, library, camera] : [camera, library, cancel]);
    }, [capture, viewerIsPro]);

    const reset = useCallback(() => {
        setStatus('idle');
        setRunId(0);
    }, []);

    return { status, runId, run, reset };
}
