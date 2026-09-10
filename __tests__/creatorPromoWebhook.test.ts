import { creatorLifecycleEvent, creatorPromoConfirmation } from '../supabase/functions/_shared/creatorPromoWebhook';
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
  {entitlement_ids:['different']},{expiration_at_ms:start+7*DAY},{expiration_at_ms:start+14*DAY},
  {expiration_at_ms:start+27*DAY},{expiration_at_ms:start+32*DAY},{expiration_at_ms:start+365*DAY},
  {expiration_at_ms:start},{expiration_at_ms:Infinity},{transaction_id:null},
  {offer_code:undefined,subscriber_attributes:{creator_code:{value:'JSMCC'}}},
])('rejects unrelated, paid, sandbox, wrong-length or unverified events: %j', change => {
  expect(creatorPromoConfirmation({...event,...change})).toBeNull();
});
test('lifecycle events are recorded with their price and cancel reason for conversion reporting', () => {
  expect(creatorLifecycleEvent({...event, type:'CANCELLATION', cancel_reason:'UNSUBSCRIBE', event_timestamp_ms:start+3*DAY}))
    .toMatchObject({ p_type:'CANCELLATION', p_cancel_reason:'UNSUBSCRIBE', p_original_transaction_id:'orig1', p_price:0 });
  expect(creatorLifecycleEvent({...event, type:'RENEWAL', price:6.99, event_timestamp_ms:start+31*DAY})).toMatchObject({ p_price:6.99 });
  expect(creatorLifecycleEvent({...event, type:'TEST', event_timestamp_ms:start})).toBeNull();
  expect(creatorLifecycleEvent({...event, environment:'SANDBOX', event_timestamp_ms:start})).toBeNull();
});
