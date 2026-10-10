// recovered from production 2026-10-10, version 14 (edge function "retry-friend-request-emails-20260910"; body below this header is the deployed source, unchanged)
// One-off retry, already run and confirmed 2026-09-10 (both emails sent).
// Neutered — kept only so the slug doesn't silently disappear from listings.
Deno.serve(() => new Response(JSON.stringify({ error: 'retired' }), { status: 410, headers: { 'Content-Type': 'application/json' } }));
