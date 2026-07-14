/**
 * Returns the Supabase REST probe base URL from env, or null when unset.
 * NetworkContext uses this for foreground-resume connectivity probes — no
 * hardcoded fallback so a stale baked-in URL can never be hit.
 */
export function getSupabaseProbeUrl(): string | null {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
    return url && url.length > 0 ? url : null;
}
