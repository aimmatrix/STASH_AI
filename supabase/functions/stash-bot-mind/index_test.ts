// Exercise the real handler and requireProUser with HTTP fixtures only.
// No database writes or provider calls are allowed by this test.
type Handler = (req: Request) => Response | Promise<Response>;
let handler: Handler;
const originalServe = Deno.serve;
try {
    Deno.serve = ((fn: Handler) => { handler = fn; return {}; }) as typeof Deno.serve;
    await import('./index.ts');
} finally {
    Deno.serve = originalServe;
}

Deno.test('non-Pro react and eulogy requests return 402 before any bot RPC or AI call', async () => {
    const originalFetch = globalThis.fetch;
    const env = {
        SUPABASE_URL: 'https://stash-test.supabase.co',
        SUPABASE_ANON_KEY: 'test-anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
        REVENUECAT_SECRET_API_KEY: 'test-rc-key',
    };
    const previous = new Map(Object.keys(env).map(key => [key, Deno.env.get(key)]));
    const paths: string[] = [];
    try {
        for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
        globalThis.fetch = ((input: RequestInfo | URL) => {
            const url = new URL(input instanceof Request ? input.url : String(input));
            paths.push(url.pathname);
            let body: unknown;
            if (url.hostname === 'stash-test.supabase.co' && url.pathname === '/auth/v1/user') {
                body = { id: 'free-user', aud: 'authenticated', role: 'authenticated' };
            } else if (url.hostname === 'stash-test.supabase.co' && url.pathname === '/rest/v1/profiles') {
                body = { is_pro: false, subscription_status: null, creator_pro_from: null, creator_pro_until: null };
            } else if (url.hostname === 'stash-test.supabase.co' && url.pathname === '/rest/v1/rpc/record_store_subscription_evidence') {
                body = null; // best-effort bookkeeping inside the shared auth helper
            } else if (url.hostname === 'api.revenuecat.com') {
                body = { subscriber: { entitlements: {}, subscriptions: {} } };
            } else {
                throw new Error(`Unexpected network call: ${url}`);
            }
            return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }));
        }) as typeof fetch;
        for (const action of ['react', 'eulogy']) {
            const response = await handler(new Request('https://stash-test.supabase.co/functions/v1/stash-bot-mind', {
                method: 'POST',
                headers: { Authorization: 'Bearer test-user-token', 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, events: [{ kind: 'born', at: Date.now() }], lang: 'en' }),
            }));
            if (response.status !== 402) throw new Error(`Expected 402, received ${response.status}: ${await response.text()}`);
            const body = await response.json();
            if (body.error !== 'Pro subscription required') throw new Error(`Unexpected denial: ${JSON.stringify(body)}`);
        }
        if (paths.some(path => path.includes('/rpc/') && !path.endsWith('/record_store_subscription_evidence'))) throw new Error('Denied user reached a bot RPC');
        if (paths.filter(path => path === '/auth/v1/user').length !== 2) throw new Error('Both requests must authenticate');
    } finally {
        globalThis.fetch = originalFetch;
        for (const [key, value] of previous) {
            if (value === undefined) Deno.env.delete(key);
            else Deno.env.set(key, value);
        }
    }
});
