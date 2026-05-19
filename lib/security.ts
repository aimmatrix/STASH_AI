import { supabase } from './supabase';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface KillSwitchResult {
    success: boolean;
    error?: string;
}

interface SecurityLogEntry {
    user_id: string;
    action: string;
    metadata?: Record<string, unknown>;
    created_at: string;
}

// ---------------------------------------------------------------------------
// Banking-side lock — currently a no-op
// ---------------------------------------------------------------------------
//
// V2 uses TrueLayer for read-only AIS + PIS-initiated split-bill payments,
// not custody. There's no linked banking account on our side to freeze; the
// real "lock the user out" actions are the profile.is_frozen flag and the
// global sign-out that follow this call.
//
// If a future milestone adds a custody provider (Griffin / Currencycloud /
// other), wire its account-block endpoint here. The kill-switch flow is
// already structured to await this call, so plugging in real provider logic
// is a single-file change.
async function blockBankingAccount(_userId: string): Promise<void> {
    // No-op until a custody provider is wired up.
}

// ---------------------------------------------------------------------------
// Kill Switch
// ---------------------------------------------------------------------------

/**
 * **activateKillSwitch** – The "nuclear" function.
 *
 * Performs three critical actions in sequence:
 *   1. **Financial Lock**  – Blocks the user's linked banking account (Modulr).
 *   2. **Database Freeze** – Sets `is_frozen = true` on the user's profile row.
 *   3. **Global Sign-Out** – Invalidates every active session across all devices.
 *
 * After all actions complete (or if any fail), an audit trail entry is
 * written to the `security_logs` table so the event is permanently recorded.
 *
 * @param userId  The Supabase auth user ID to lock down.
 * @returns       `{ success: true }` or `{ success: false, error: "..." }`
 */
export async function activateKillSwitch(
    userId: string,
): Promise<KillSwitchResult> {
    try {
        // ------------------------------------------------------------------
        // 1. Financial Lock – block the linked bank account
        // ------------------------------------------------------------------
        await blockBankingAccount(userId);

        // ------------------------------------------------------------------
        // 2. Database Freeze – mark the profile as frozen
        // ------------------------------------------------------------------
        const { error: freezeError } = await supabase
            .from('profiles')
            .update({ is_frozen: true })
            .eq('id', userId);

        if (freezeError) {
            throw new Error(`Profile freeze failed: ${freezeError.message}`);
        }

        // ------------------------------------------------------------------
        // 3. Global Sign-Out – revoke every session on every device
        // ------------------------------------------------------------------
        const { error: signOutError } = await supabase.auth.signOut({
            scope: 'global',
        });

        if (signOutError) {
            throw new Error(`Global sign-out failed: ${signOutError.message}`);
        }

        // ------------------------------------------------------------------
        // 4. Audit Trail – record that the kill switch was activated
        // ------------------------------------------------------------------
        const logEntry: SecurityLogEntry = {
            user_id: userId,
            action: 'KILL_SWITCH_ACTIVATED',
            metadata: {
                frozen_at: new Date().toISOString(),
                initiated_by: 'user',
            },
            created_at: new Date().toISOString(),
        };

        const { error: logError } = await supabase
            .from('security_logs')
            .insert(logEntry);

        // Log insertion failure is non-fatal – we still return success
        // because the critical actions (freeze + sign-out) already completed.
        if (logError) {
            if (__DEV__) console.warn(
                '[Security] Audit log insert failed:',
                logError.message,
            );
        }

        if (__DEV__) console.log(`[Security] Kill switch activated for user ${userId}`);
        return { success: true };
    } catch (err) {
        const message =
            err instanceof Error ? err.message : 'Unknown error during kill switch activation';

        if (__DEV__) console.error('[Security] Kill switch failed:', message);

        // Best-effort audit log even on failure so we know it was attempted.
        try {
            await supabase.from('security_logs').insert({
                user_id: userId,
                action: 'KILL_SWITCH_FAILED',
                metadata: { error: message },
                created_at: new Date().toISOString(),
            });
        } catch {
            // If even the failure log can't be written, there's nothing
            // more we can do – the error is already captured in the return.
        }

        return { success: false, error: message };
    }
}
