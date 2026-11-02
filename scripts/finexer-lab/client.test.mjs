import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { FinexerClient, minorUnits, normalizeAccount, verifyCallback } from './client.mjs';
test('currency precision and signed credits/debits',()=>{assert.equal(minorUnits('-23.61','gbp'),-2361);assert.equal(minorUnits('2','jpy'),2);assert.equal(minorUnits('1.234','kwd'),1234);assert.throws(()=>minorUnits('1.234','gbp'));assert.throws(()=>minorUnits('NaN','gbp'));});
const now=Date.now(), expected={state:'abc',consent:'bc_123',expiresAt:now+10000};
const raw=`stashai://finexer-callback?state=abc&fx_consent=bc_123&fx_timestamp=${Math.floor(now/1000)}`;
const signed=raw+'&fx_signature='+createHmac('sha256','test').update(raw).digest('hex');
test('accepts authentic callback; rejects tamper, replay, stale, duplicate fields',()=>{assert.equal(verifyCallback(signed,'test',expected,now),'bc_123');assert.throws(()=>verifyCallback(signed.replace('abc','def'),'test',expected,now));assert.throws(()=>verifyCallback(signed,'test',{...expected,used:true},now));assert.throws(()=>verifyCallback(signed,'test',expected,now+600000));assert.throws(()=>verifyCallback(signed+'&state=abc','test',expected,now));assert.throws(()=>verifyCallback(signed.replace('fx_signature=','fx_signature=0'),'test',expected,now));});
test('callback preserves encoded bytes',()=>{const encoded=raw+'&extra=a%20b';const signature=createHmac('sha256','test').update(encoded).digest('hex');assert.equal(verifyCallback(encoded+'&fx_signature='+signature,'test',expected,now),'bc_123');});
test('pagination cannot send credentials to a different host',async()=>{let calls=0;const c=new FinexerClient('test',async()=>{calls++;return new Response(JSON.stringify({data:[],paging:{next:'https://evil.example/'}}));});await assert.rejects(()=>c.list('/providers'),/Unsafe API URL/);assert.equal(calls,1);});
test('pagination loops fail and rate limit retains retry information',async()=>{const c=new FinexerClient('test',async()=>new Response(JSON.stringify({data:[],paging:{next:'/providers'}})));await assert.rejects(()=>c.list('/providers'),/pagination/);const limited=new FinexerClient('test',async()=>new Response(JSON.stringify({error:{message:'Wait',code:'rate_limit'}}),{status:429,headers:{'Retry-After':'60'}}));await assert.rejects(()=>limited.request('/providers'),e=>e.status===429&&e.retryAfter==='60');});
test('reimport deduplicates identical transaction IDs and preserves pending/booked status',()=>{const a=normalizeAccount({id:'a',currency:'gbp'},[],[{id:'t',amount:-2,currency:'gbp',status:'booked'},{id:'t',amount:-2,currency:'gbp',status:'booked'},{id:'p',amount:-3,currency:'gbp',status:'pending'}]);assert.equal(a.transactions.length,2);assert.equal(a.transactions[0].amountMinor,-200);assert.equal(a.transactions[1].status,'pending');});

test('bank callback signatures and states never enter screen analytics',async()=>{const {finexerScreenParams}=await import('../../lib/banking/finexerPrivacy.ts');assert.deepEqual(finexerScreenParams('/finexer-callback',{state:'secret'}),{});assert.deepEqual(finexerScreenParams('/finexer-test',{fx_signature:'signature',bank:'test'}),{});assert.deepEqual(finexerScreenParams('/dashboard',{fx_consent:'consent'}),{});assert.deepEqual(finexerScreenParams('/dashboard',{tab:'summary'}),{tab:'summary'});});
test('native client handles offline failure and unsigned denial without importing',async()=>{
  global.__DEV__=true;process.env.EXPO_PUBLIC_FINEXER_LAB_URL='http://127.0.0.1:8787';
  const original=global.fetch;let calls=0;
  global.fetch=async()=>{calls++;throw new TypeError('Network request failed');};
  try {const lab=await import('../../lib/banking/finexerLab.ts');await assert.rejects(()=>lab.finexerLabRequest('/status'),/Imported test data is retained/);calls=0;await assert.rejects(()=>lab.finishFinexerLabCallback('stashai://finexer-callback?error=access_denied'),/No data was imported/);assert.equal(calls,0);}finally{global.fetch=original;}
});
test('release build cannot call the lab even with a configured public URL',async()=>{
  global.__DEV__=false;process.env.EXPO_PUBLIC_FINEXER_LAB_URL='http://127.0.0.1:8787';
  const lab=await import('../../lib/banking/finexerLab.ts?release');assert.equal(lab.finexerLabEnabled,false);await assert.rejects(()=>lab.finexerLabRequest('/status'),/development build/);
});
