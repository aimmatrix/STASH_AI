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

  const expiresAt = event.event?.expiration_at_ms
    ? new Date(event.event.expiration_at_ms).toISOString()
    : null;

  const productId: string = event.event?.product_id ?? '';
  const isAnnual = productId.toLowerCase().includes('annual') ||
    productId.toLowerCase().includes('yearly') ||
    productId.toLowerCase().includes('year');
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

    await supabase.from('recurring_payments').upsert({
      user_id: userId,
      name: 'Stash AI Pro',
      amount: isAnnual ? 49.99 : 4.99,
      frequency,
      next_due_date: nextDueDate,
      source: 'stash_pro',
    }, { onConflict: 'user_id,name', ignoreDuplicates: false });

  } else if (inactiveEvents.includes(eventType)) {
    const isPastDue = eventType === 'BILLING_ISSUE';

    await supabase.from('profiles').update({
      is_pro: isPastDue,
      subscription_status: isPastDue ? 'past_due' : 'inactive',
      subscription_current_period_end: expiresAt,
    }).eq('id', userId);

    if (!isPastDue) {
      // Auto-remove Stash AI Pro from recurring_payments once access actually ends
      await supabase.from('recurring_payments')
        .delete()
        .eq('user_id', userId)
        .eq('name', 'Stash AI Pro')
        .eq('source', 'stash_pro');
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
