import type * as LocalAuthentication from 'expo-local-authentication';

let pending: Promise<LocalAuthentication.LocalAuthenticationResult> | null = null;
let lastSuccessAt = 0;
let generation = 0;

/** Vault and widget deep links share one OS prompt, including a cold launch. */
export function authenticateOwner(authenticate: () => Promise<LocalAuthentication.LocalAuthenticationResult>): Promise<LocalAuthentication.LocalAuthenticationResult> {
    if (pending) return pending;
    const startedGeneration = generation;
    const attempt = Promise.resolve().then(authenticate).then(result => {
        if (startedGeneration !== generation) return { success: false as const, error: 'app_cancel' as const };
        if (result.success) lastSuccessAt = Date.now();
        return result;
    }).finally(() => { if (pending === attempt) pending = null; });
    pending = attempt;
    return attempt;
}

export function ownerJustAuthenticated(): boolean {
    return lastSuccessAt > 0 && Date.now() >= lastSuccessAt && Date.now() - lastSuccessAt < 2000;
}
export function clearOwnerAuthentication(): void { lastSuccessAt = 0; generation++; pending = null; }
