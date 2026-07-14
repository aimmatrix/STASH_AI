/** Assert Bearer cron auth. Reads primaryEnv first, falls back to TRUELAYER_CRON_SECRET for migration. */
export function assertCronAuth(req: Request, primaryEnv: string): Response | null {
    const expectedSecret = Deno.env.get(primaryEnv) ?? Deno.env.get('TRUELAYER_CRON_SECRET');
    if (!expectedSecret) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();
    if (!token || token !== expectedSecret) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    return null;
}
