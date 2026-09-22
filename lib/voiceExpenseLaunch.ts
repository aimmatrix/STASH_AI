// Only the authenticated Siri handoff may grant automatic microphone startup.
// A public deep link or replayed route parameter alone is never a grant.
let grant: { id: string; userId: string; expiresAt: number } | null = null;

export function authorizeVoiceExpenseLaunch(id: string, userId: string) {
    grant = { id, userId, expiresAt: Date.now() + 10_000 };
}

export function consumeVoiceExpenseLaunch(id: string, userId: string): boolean {
    const value = grant;
    grant = null;
    return !!value && value.id === id && value.userId === userId && value.expiresAt > Date.now();
}
