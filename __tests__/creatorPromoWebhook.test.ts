import { creatorLifecycleEvent, creatorPromoConfirmation, storeOfferEvent } from '../supabase/functions/_shared/creatorPromoWebhook';
const DAY = 86400000;
const start = Date.parse('2026-10-01T00:00:00Z');
const event = { type:'INITIAL_PURCHASE', store:'APP_STORE', environment:'PRODUCTION', price:0,
  offer_code:'CREATOR1M', product_id:'stash_ai_pro_monthly', id:'event1', transaction_id:'tx1',
  original_transaction_id:'orig1', app_user_id:'user1', purchased_at_ms:start, expiration_at_ms:start+31*DAY,
  entitlement_ids:['stash_ai_pro'] };
test('a receipt-backed free calendar month produces server confirmation arguments', () => {
  expect(creatorPromoConfirmation(event)).toEqual({
    p_store:'APP_STORE', p_original_transaction_id:'orig1', p_user_id:'user1', p_offer:'CREATOR1M',
    p_product:'stash_ai_pro_monthly', p_event_id:'event1', p_transaction_id:'tx1',
    p_start:'2026-10-01T00:00:00.000Z', p_until:'2026-11-01T00:00:00.000Z', p_sandbox:false,
  });
});
test.each([28, 29, 30, 31])('%s-day months are accepted (February through 31-day months)', days => {
  expect(creatorPromoConfirmation({...event, expiration_at_ms:start+days*DAY})).not.toBeNull();
});
test('Play Store trials confirm with the same rules', () => {
  expect(creatorPromoConfirmation({...event, store:'PLAY_STORE', expiration_at_ms:start+30*DAY})).toMatchObject({ p_store:'PLAY_STORE' });
});
test('a Play SubscriptionOption purchase carries no offer_code and a base-plan product id, and still confirms', () => {
  // RevenueCat's offer_code is a Play PROMOTION code, not the subscription
  // offer id, so it is null for the creator trial. Requiring it stranded every
  // Android redeemer as permanently pending while Google had granted the trial.
  const play = {...event, store:'PLAY_STORE', offer_code:null, product_id:'stash_ai_pro_monthly:monthly-base', expiration_at_ms:start+30*DAY};
  expect(creatorPromoConfirmation(play)).toMatchObject({ p_store:'PLAY_STORE', p_offer:null, p_product:'stash_ai_pro_monthly:monthly-base' });
  expect(creatorPromoConfirmation({...play, offer_code:undefined})).toMatchObject({ p_offer:null });
  // A present code is forwarded so the ledger can reject a stray promotion code.
  expect(creatorPromoConfirmation({...play, offer_code:'SOMEPROMO'})).toMatchObject({ p_offer:'SOMEPROMO' });
  // Apple always reports the offerIdentifier, so a missing one still means "not our offer".
  expect(creatorPromoConfirmation({...event, offer_code:null})).toBeNull();
});
test('sandbox confirmations are available only with an explicit staging opt-in, and are flagged', () => {
  const sandbox = {...event, environment:'SANDBOX', expiration_at_ms:start+5*60000};
  expect(creatorPromoConfirmation(sandbox)).toBeNull();
  expect(creatorPromoConfirmation(sandbox, true)).toMatchObject({ p_sandbox:true });
  // The opt-in never relaxes production events.
  expect(creatorPromoConfirmation({...event, expiration_at_ms:start+5*60000}, true)).toBeNull();
  expect(creatorPromoConfirmation(event, true)).toMatchObject({ p_sandbox:false });
});
test.each([
  {price:4.99},{price:null},{price_in_purchased_currency:100},{environment:'SANDBOX'},{store:'STRIPE'},
  {offer_code:null},{type:'TEMPORARY_ENTITLEMENT_GRANT'},{type:'CANCELLATION'},
  {entitlement_ids:['different']},{expiration_at_ms:start+12*3600000},
  {expiration_at_ms:start+32*DAY},{expiration_at_ms:start+365*DAY},
  {expiration_at_ms:start},{expiration_at_ms:Infinity},{transaction_id:null},
  {offer_code:undefined,subscriber_attributes:{creator_code:{value:'JSMCC'}}},
])('rejects unrelated, paid, sandbox, wrong-length or unverified events: %j', change => {
  expect(creatorPromoConfirmation({...event,...change})).toBeNull();
});
test('a null price still confirms when the purchased currency says zero, and never otherwise', () => {
  // Confirmation is one-shot: no later event can confirm the same claim, so a
  // documented-nullable price must not strand a real redeemer as forever pending.
  expect(creatorPromoConfirmation({...event, price: null, price_in_purchased_currency: 0})).not.toBeNull();
  expect(creatorPromoConfirmation({...event, price: undefined, price_in_purchased_currency: 0})).not.toBeNull();
  expect(creatorPromoConfirmation({...event, price: null})).toBeNull();
  expect(creatorPromoConfirmation({...event, price: null, price_in_purchased_currency: 6.99})).toBeNull();
  expect(creatorPromoConfirmation({...event, price: 0, price_in_purchased_currency: 6.99})).toBeNull();
});
test('the original transaction id is required, because the conversion views join on it', () => {
  // Falling back to transaction_id here stored an id that the lifecycle events
  // which follow never carry, so every join silently missed and conversion
  // reporting read as zero forever.
  expect(creatorPromoConfirmation({...event, original_transaction_id: undefined})).toBeNull();
  expect(creatorPromoConfirmation({...event, original_transaction_id: ''})).toBeNull();
  expect(creatorPromoConfirmation(event)!.p_original_transaction_id).toBe('orig1');
});
test('a calendar month spanning a daylight-saving shift is accepted with margin', () => {
  const hour = 3600000;
  // The tightest real case: a February month across a spring-forward is 27d23h.
  expect(creatorPromoConfirmation({...event, expiration_at_ms: start + 28*DAY - hour})).not.toBeNull();
  expect(creatorPromoConfirmation({...event, expiration_at_ms: start + 31*DAY + hour})).not.toBeNull();
  expect(creatorPromoConfirmation({...event, expiration_at_ms: start + 31*DAY + 3*hour})).toBeNull();
});
test.each([3, 7, 14])('a %s-day trial is passed on for the ledger to hold to its own code length', days => {
  // This helper cannot know which code a receipt belongs to, so a creator trial
  // with its own length (creator_promo_codes.trial_days, QUIET = 7) must reach
  // confirm_creator_store_promo, which enforces trial_days +/- 2h (or the month).
  expect(creatorPromoConfirmation({...event, expiration_at_ms: start + days*DAY})).toMatchObject({
    p_start: '2026-10-01T00:00:00.000Z', p_until: new Date(start + days*DAY).toISOString(),
  });
});
test('nothing shorter than about a day is ever passed on', () => {
  const hour = 3600000;
  expect(creatorPromoConfirmation({...event, expiration_at_ms: start + 22*hour})).not.toBeNull();
  expect(creatorPromoConfirmation({...event, expiration_at_ms: start + 21*hour})).toBeNull();
});

test('an ordinary paying customer is never mistaken for a creator redemption', () => {
  const payer = { type:'RENEWAL', store:'APP_STORE', environment:'PRODUCTION', price:6.99,
    product_id:'stash_ai_pro_monthly', id:'ev1', transaction_id:'tx1', original_transaction_id:'orig1',
    app_user_id:'user1', purchased_at_ms:start, expiration_at_ms:start+31*DAY,
    event_timestamp_ms:start, entitlement_ids:['stash_ai_pro'] };
  expect(creatorPromoConfirmation(payer)).toBeNull();
  // Their lifecycle event IS still forwarded — the ledger decides whether it
  // belongs to a creator trial — so the caller must tolerate that RPC failing.
  expect(creatorLifecycleEvent(payer)).not.toBeNull();
});
test('lifecycle events are recorded with their price and cancel reason for conversion reporting', () => {
  expect(creatorLifecycleEvent({...event, type:'CANCELLATION', cancel_reason:'UNSUBSCRIBE', event_timestamp_ms:start+3*DAY}))
    .toMatchObject({ p_type:'CANCELLATION', p_cancel_reason:'UNSUBSCRIBE', p_original_transaction_id:'orig1', p_price:0 });
  expect(creatorLifecycleEvent({...event, type:'RENEWAL', price:6.99, event_timestamp_ms:start+31*DAY})).toMatchObject({ p_price:6.99 });
  expect(creatorLifecycleEvent({...event, type:'TEST', event_timestamp_ms:start})).toBeNull();
  expect(creatorLifecycleEvent({...event, environment:'SANDBOX', event_timestamp_ms:start})).toBeNull();
});

describe('storeOfferEvent (store-only creator codes, migration 20260928224832)', () => {
  const redeem = { type:'INITIAL_PURCHASE', store:'APP_STORE', environment:'PRODUCTION', id:'ev-sara',
    app_user_id:'user1', original_transaction_id:'orig-sara', transaction_id:'tx-sara', offer_code:'SARA',
    product_id:'stash_ai_pro_monthly', period_type:'TRIAL', price:0, price_in_purchased_currency:0, currency:'GBP',
    purchased_at_ms:start, event_timestamp_ms:start+1000, expiration_at_ms:start+31*DAY };

  test('an App Store custom-code redemption becomes the record_store_offer_event payload', () => {
    expect(storeOfferEvent(redeem)).toEqual({
      event_id:'ev-sara', environment:'PRODUCTION', store:'APP_STORE', event_type:'INITIAL_PURCHASE',
      app_user_id:'user1', original_transaction_id:'orig-sara', product_id:'stash_ai_pro_monthly',
      offer_code:'SARA', period_type:'TRIAL', price:0, currency:'GBP',
      purchased_at:'2026-10-01T00:00:00.000Z', event_at:'2026-10-01T00:00:01.000Z', cancel_reason:null,
    });
  });

  test('a later event with no offer_code is still offered; the database keys it by subscription', () => {
    const renewal = { ...redeem, type:'RENEWAL', id:'ev-renew', offer_code:null, period_type:'NORMAL',
      price:8.49, price_in_purchased_currency:6.99, event_timestamp_ms:start+31*DAY };
    expect(storeOfferEvent(renewal)).toMatchObject({ event_type:'RENEWAL', offer_code:null, price:6.99, currency:'GBP',
      original_transaction_id:'orig-sara' });
    const cancel = { ...redeem, type:'CANCELLATION', id:'ev-cancel', offer_code:undefined, cancel_reason:'UNSUBSCRIBE' };
    expect(storeOfferEvent(cancel)).toMatchObject({ offer_code:null, cancel_reason:'UNSUBSCRIBE' });
  });

  test('keeps an anonymous RevenueCat id, Play events and sandbox exactly as sent', () => {
    expect(storeOfferEvent({ ...redeem, app_user_id:'$RCAnonymousID:abc' })).toMatchObject({ app_user_id:'$RCAnonymousID:abc' });
    expect(storeOfferEvent({ ...redeem, store:'PLAY_STORE' })).toMatchObject({ store:'PLAY_STORE' });
    expect(storeOfferEvent({ ...redeem, environment:'SANDBOX' })).toMatchObject({ environment:'SANDBOX' });
  });

  test('pairs the purchased-currency price with its currency and labels the USD fallback', () => {
    expect(storeOfferEvent({ ...redeem, price:3.5, price_in_purchased_currency:undefined })).toMatchObject({ price:3.5, currency:'USD' });
    expect(storeOfferEvent({ ...redeem, price:null, price_in_purchased_currency:null })).toMatchObject({ price:null, currency:null });
    expect(storeOfferEvent({ ...redeem, price_in_purchased_currency:2.99, currency:undefined })).toMatchObject({ price:2.99, currency:null });
    expect(storeOfferEvent({ ...redeem, price:Infinity, price_in_purchased_currency:NaN })).toMatchObject({ price:null, currency:null });
  });

  test('trims the offer code and treats a blank one as none', () => {
    expect(storeOfferEvent({ ...redeem, offer_code:'  SARA ' })).toMatchObject({ offer_code:'SARA' });
    expect(storeOfferEvent({ ...redeem, offer_code:'   ' })).toMatchObject({ offer_code:null });
    expect(storeOfferEvent({ ...redeem, offer_code:42 })).toMatchObject({ offer_code:null });
  });

  test('drops an unusable purchase time but keeps the event', () => {
    expect(storeOfferEvent({ ...redeem, purchased_at_ms:undefined })).toMatchObject({ purchased_at:null });
    expect(storeOfferEvent({ ...redeem, purchased_at_ms:8.64e15 + 1 })).toMatchObject({ purchased_at:null });
  });

  test.each([
    { store:'STRIPE' }, { store:undefined }, { id:undefined }, { id:'' }, { type:undefined },
    { app_user_id:undefined }, { app_user_id:'' }, { original_transaction_id:'' }, { original_transaction_id:undefined },
    { environment:undefined }, { event_timestamp_ms:undefined }, { event_timestamp_ms:'1700000000000' },
    { event_timestamp_ms:Infinity }, { event_timestamp_ms:8.64e15 + 1 },
  ])('returns null when the event cannot be keyed to a store subscription: %j', change => {
    expect(storeOfferEvent({ ...redeem, ...change })).toBeNull();
  });

  test('a TRANSFER (no app_user_id, no store) is never offered', () => {
    expect(storeOfferEvent({ type:'TRANSFER', id:'ev-t', transferred_from:['a'], transferred_to:['b'], event_timestamp_ms:start })).toBeNull();
  });
});
