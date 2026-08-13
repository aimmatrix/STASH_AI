import { supabase } from './supabase';

/**
 * Best-effort "your password changed" security email. Never throws — failing to
 * send a notification must not make a successful password change look broken.
 *
 * `userId` is optional and exists for one reason: the signed-out reset flow
 * signs out immediately after updating the password, and invoking an edge
 * function needs the live session's JWT. Passing the id that
 * `auth.updateUser()` already returned skips the `getUser()` round trip so the
 * call can be made and awaited before the session is torn down.
 */
export async function notifyPasswordChanged(userId?: string): Promise<void> {
    try {
        let id = userId;
        if (!id) {
            const { data } = await supabase.auth.getUser();
            if (!data.user) return;
            id = data.user.id;
        }
        await supabase.functions.invoke('send-account-email', {
            body: { user_id: id, template: 'password_changed' },
        });
    } catch (err) {
        console.warn('[accountEmails] password-changed notice failed:', err);
    }
}
