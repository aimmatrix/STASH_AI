/**
 * lib/plan/onboardingFlow.ts
 *
 * Which onboarding a FRESH draft starts on. Read once, when the draft is
 * created; a resumed draft always keeps the variant it recorded, whatever any
 * flag or override says later.
 *
 * Order:
 *  1. Development builds only: an explicit override chosen from the dev flow
 *     picker (ui/DevFlowPicker). Stored in AsyncStorage so a simulator run can
 *     be repeated across launches. Outside __DEV__ it is never read.
 *  2. featureFlags.onboardingVNext (default false; deliberately not wired to an
 *     environment variable, so no build can turn the candidate on by accident).
 *  3. featureFlags.swipeOnboarding: swipe v3, else the Questions flow.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { isOnboardingVNextEnabled, isSwipeOnboardingEnabled } from '../featureFlags';

export type OnboardingFlowChoice = 'vnext' | 'swipe' | 'questions';

export const DEV_FLOW_OVERRIDE_KEY = 'dev_onboarding_flow_v1';

const CHOICES: readonly OnboardingFlowChoice[] = ['vnext', 'swipe', 'questions'];

export function isOnboardingFlowChoice(value: unknown): value is OnboardingFlowChoice {
    return typeof value === 'string' && (CHOICES as readonly string[]).includes(value);
}

/** A flag that cannot be read is off: the safe fallback is the existing flow. */
function flagOn(read: () => boolean): boolean {
    try {
        return read() === true;
    } catch {
        return false;
    }
}

/** The flags' answer, with no override. */
export function flagFlow(): OnboardingFlowChoice {
    if (flagOn(() => isOnboardingVNextEnabled())) return 'vnext';
    return flagOn(() => isSwipeOnboardingEnabled()) ? 'swipe' : 'questions';
}

/** Development override, or null (always null outside __DEV__). */
export async function readDevFlowOverride(isDev: boolean = __DEV__): Promise<OnboardingFlowChoice | null> {
    if (!isDev) return null;
    try {
        const raw = await AsyncStorage.getItem(DEV_FLOW_OVERRIDE_KEY);
        return isOnboardingFlowChoice(raw) ? raw : null;
    } catch {
        return null;
    }
}

export async function writeDevFlowOverride(choice: OnboardingFlowChoice | null, isDev: boolean = __DEV__): Promise<void> {
    if (!isDev) return;
    try {
        if (choice) await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, choice);
        else await AsyncStorage.removeItem(DEV_FLOW_OVERRIDE_KEY);
    } catch { /* dev convenience only */ }
}

/** The flow a brand-new draft starts on. */
export async function chooseFreshFlow(isDev: boolean = __DEV__): Promise<OnboardingFlowChoice> {
    return (await readDevFlowOverride(isDev)) ?? flagFlow();
}
