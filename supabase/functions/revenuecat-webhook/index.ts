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

  const inactiveEvents = [
    'CANCELLATION', 'EXPIRATION', 'BILLING_ISSUE',
    'SUBSCRIBER_ALIAS',
  ];

  if (activeEvents.includes(eventType)) {
    await supabase.from('profiles').update({
      subscription_tier: 'pro',
      subscription_status: 'active',
      subscription_expires_at: event.event?.expiration_at_ms
        ? new Date(event.event.expiration_at_ms).toISOString()
        : null,
    }).eq('id', userId);
  } else if (inactiveEvents.includes(eventType)) {
    await supabase.from('profiles').update({
      subscription_tier: 'free',
      subscription_status: eventType === 'BILLING_ISSUE' ? 'past_due' : 'inactive',
    }).eq('id', userId);
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
