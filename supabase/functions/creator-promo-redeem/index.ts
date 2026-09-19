import { AuthError, requireAuthenticatedUser } from '../_shared/auth.ts';
import { canonicalPromoEmail, installationIdIsValid, promoSignalHash, observedClientIp } from '../_shared/creatorPromoRisk.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const { user, serviceClient } = await requireAuthenticatedUser(req);
    if (user.is_anonymous || !user.email_confirmed_at || !user.email) return json({ status: 'verification_required' });
    const secret = Deno.env.get('CREATOR_PROMO_RISK_SECRET');
    if (!secret || secret.length < 32) return json({ status: 'risk_unavailable' });
    const raw = await req.text();
    if (raw.length > 2048) return json({ error: 'Request too large' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ status: 'invalid_code' }); }
    if (!body || !installationIdIsValid(body.installation_id)) return json({ status: 'risk_unavailable' });
    if (typeof body.code !== 'string' || !/^[A-Z0-9]{4,32}$/i.test(body.code.trim()) ||
        !['gift', 'app_store', 'play_store'].includes(body.delivery)) return json({ status: 'invalid_code' });
    // Only enable IP scoring after the deployment's proxy contract is verified.
    // Never trust an arbitrary client-supplied X-Forwarded-For chain.
    const ip = Deno.env.get('CREATOR_PROMO_TRUST_PROXY_IP') === 'true' ? observedClientIp(req.headers) : null;
    const [emailHash, installationHash, ipHash] = await Promise.all([
      promoSignalHash('email', canonicalPromoEmail(user.email), secret),
      promoSignalHash('installation', body.installation_id.toLowerCase(), secret),
      ip ? promoSignalHash('ip', ip, secret) : Promise.resolve(null),
    ]);
    const { data, error } = await serviceClient.rpc('redeem_creator_promo_screened', {
      p_user: user.id, p_code: body.code, p_delivery: body.delivery,
      p_terms_version: typeof body.terms_version === 'string' ? body.terms_version : null,
      p_email_hash: emailHash, p_installation_hash: installationHash, p_ip_hash: ipHash,
    });
    if (error) return json({ status: 'risk_unavailable' });
    return json(data);
  } catch (error) {
    if (error instanceof AuthError) return json({ status: 'unauthenticated' }, error.status);
    return json({ status: 'risk_unavailable' });
  }
});
