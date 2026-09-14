import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function codeHash(userId: string, challenge: string, code: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${userId}:${challenge}:${code}`));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const ctx = await requireAuthenticatedUser(req);
    if (ctx.user.is_anonymous) throw new AuthError(403, 'Create your Stash account before verifying a student email');
    const raw = await req.text();
    if (raw.length > 2048) return json({ error: 'Request too large' }, 413);
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return json({ error: 'Invalid request' }, 400); }
    if (!body || typeof body !== 'object') return json({ error: 'Invalid request' }, 400);
    const secret = Deno.env.get('STUDENT_OTP_SECRET');
    if (!secret || secret.length < 32) return json({ error: 'Student verification is not available yet' }, 503);
    if (body.action === 'request') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(email) || email.includes('..')) {
        return json({ error: 'Enter a valid student email' }, 400);
      }
      // The database decides the allowed range; this only rejects garbage before the round trip.
      const graduationYear = typeof body.graduationYear === 'number' && Number.isInteger(body.graduationYear) ? body.graduationYear : NaN;
      if (!(graduationYear >= 2000 && graduationYear <= 2100)) return json({ error: 'Enter your expected graduation year' }, 400);
      const apiKey = Deno.env.get('RESEND_API_KEY');
      const from = Deno.env.get('STUDENT_EMAIL_FROM');
      if (!apiKey || !from) return json({ error: 'Student verification is not available yet' }, 503);
      const challenge = crypto.randomUUID();
      // Uniform six-digit code; rejection sampling avoids modulo bias.
      const random = new Uint32Array(1);
      do { crypto.getRandomValues(random); } while (random[0] >= 4294000000);
      const code = String(random[0] % 1000000).padStart(6, '0');
      const hash = await codeHash(ctx.user.id, challenge, code, secret);
      const { data, error } = await ctx.serviceClient.rpc('student_start_challenge', {
        p_user: ctx.user.id, p_email: email, p_challenge: challenge, p_hash: hash, p_graduation_year: graduationYear,
      });
      if (error) return json({ error: 'Could not start verification' }, 500);
      if (data?.error) return json({ error: data.error }, 400);
      const institution = typeof data?.institution === 'string' ? data.institution : null;
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': challenge },
        body: JSON.stringify({ from, to: [email], subject: 'Your Stash student verification code',
          text: `Your Stash code is ${code}. It expires in 10 minutes. Do not share this code. If you did not request it, ignore this email.${institution ? ` This code confirms a student address at ${institution}.` : ''} Student eligibility must be verified again each September.` }),
      });
      if (!response.ok) return json({ error: 'Email could not be sent. Try again in a minute.' }, 502);
      return json({ ok: true, challengeId: challenge, expiresIn: 600, resendAfter: 60, institution });
    }
    if (body.action === 'verify') {
      if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code) || typeof body.challengeId !== 'string' ||
        !/^[0-9a-f-]{36}$/i.test(body.challengeId)) return json({ error: 'Enter the six-digit code' }, 400);
      const hash = await codeHash(ctx.user.id, body.challengeId, body.code, secret);
      const { data, error } = await ctx.serviceClient.rpc('student_finish_challenge', {
        p_user: ctx.user.id, p_challenge: body.challengeId, p_hash: hash,
      });
      if (error) return json({ error: 'Could not verify code' }, 500);
      return json(data, data?.error ? 400 : 200);
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error, cors);
    return json({ error: 'Verification is temporarily unavailable. Please try again.' }, 500);
  }
});
