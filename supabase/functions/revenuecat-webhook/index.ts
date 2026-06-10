import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  // Verify the webhook secret
  const authHeader = req.headers.get('Authorization');
  const expectedSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');

  if (!authHeader || authHeader !== `Bearer ${expectedSecret}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const event = await req.json();

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const userId = event.event?.app_user_id;
  const eventType = event.event?.type;

  if (!userId || !eventType) {
    return new Response('Missing fields', { status: 400 });
  }

  const activeEvents = [
    'INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE',
    'TRIAL_CONVERTED', 'UNCANCELLATION',
  ];

  const expiresAt = event.event?.expiration_at_ms
    ? new Date(event.event.expiration_at_ms).toISOString()
    : null;
  const accessStillActive = expiresAt
    ? new Date(expiresAt).getTime() > Date.now()
    : false;

  const productId: string = event.event?.product_id ?? '';
  // FIX E — BUG-7: mirror the client-side explicit-pattern detection in
  // lib/subscription.ts::detectCycle. Substring matching on "year" missed IDs
  // like `pro_1y`. Keep this regex in sync with the client helper.
  const YEARLY_PATTERNS = /(?:\b(?:yearly|annual)\b)|(?:[_.\-:](?:yearly|annual|y|1y|12m))(?:$|[_.\-:])|(?:[_.\-:]?12m(?:$|[_.\-:]))|(?:[_.\-]1?y$)/i;
  const isAnnual = YEARLY_PATTERNS.test(productId);
  const frequency = isAnnual ? 'yearly' : 'monthly';

  if (activeEvents.includes(eventType)) {
    await supabase.from('profiles').update({
      is_pro: true,
      subscription_status: 'active',
      subscription_current_period_end: expiresAt,
    }).eq('id', userId);

    // Auto-add Stash AI Pro to recurring_payments
    const nextDueDate = expiresAt
      ? new Date(expiresAt).toISOString().split('T')[0]
      : (() => {
          const d = new Date();
          if (isAnnual) d.setFullYear(d.getFullYear() + 1);
          else d.setMonth(d.getMonth() + 1);
          return d.toISOString().split('T')[0];
        })();

    // Use the user's ACTUAL paid price from the RC event (storefront currency,
    // major units) rather than a hardcoded GBP figure — otherwise a ₦/$/€
    // subscriber's auto-added "Stash AI Pro" recurring payment (which feeds their
    // spending math + subscription audit) always shows £4.99/£49.99. Falls back
    // to the GBP constants only when the event omits a price.
    const rcPrice = typeof event.event?.price_in_purchased_currency === 'number'
      ? event.event.price_in_purchased_currency
      : (typeof event.event?.price === 'number' ? event.event.price : null);
    const proAmount = (rcPrice != null && Number.isFinite(rcPrice) && rcPrice > 0)
      ? Math.round(rcPrice * 100) / 100
      : (isAnnual ? 49.99 : 4.99);

    await supabase.from('recurring_payments').upsert({
      user_id: userId,
      name: 'Stash AI Pro',
      amount: proAmount,
      frequency,
      next_due_date: nextDueDate,
      source: 'stash_pro',
    }, { onConflict: 'user_id,name', ignoreDuplicates: false });

  } else if (eventType === 'CANCELLATION') {
    await supabase.from('profiles').update({
      is_pro: accessStillActive,
      subscription_status: accessStillActive ? 'active' : 'inactive',
      subscription_current_period_end: expiresAt,
    }).eq('id', userId);

  } else if (eventType === 'BILLING_ISSUE') {
    await supabase.from('profiles').update({
      is_pro: true,
      subscription_status: 'past_due',
      subscription_current_period_end: expiresAt,
    }).eq('id', userId);

  } else if (eventType === 'EXPIRATION') {
    await supabase.from('profiles').update({
      is_pro: false,
      subscription_status: 'inactive',
      subscription_current_period_end: expiresAt,
    }).eq('id', userId);

    await supabase.from('recurring_payments')
      .delete()
      .eq('user_id', userId)
      .eq('name', 'Stash AI Pro')
      .eq('source', 'stash_pro');

  } else if (eventType === 'SUBSCRIBER_ALIAS') {
    console.log('Ignoring SUBSCRIBER_ALIAS for entitlement state');
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
