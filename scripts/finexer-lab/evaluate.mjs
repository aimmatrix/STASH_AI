import { readFile, writeFile } from 'node:fs/promises';
import { FinexerClient, normalizeAccount } from './client.mjs';
const key = (await readFile(process.env.FINEXER_KEY_FILE || '/private/tmp/stash-finexer-sandbox-key','utf8')).trim();
if(!key.startsWith('sksb_'))throw new Error('Sandbox only');
const c=new FinexerClient(key);
const consentId=process.env.FINEXER_TEST_CONSENT;
if(!/^bc_[A-Za-z0-9]+$/.test(consentId || ''))throw new Error('FINEXER_TEST_CONSENT must identify an authorised synthetic consent');
const results=[];
async function check(name, action){const started=Date.now();try{const details=await action();results.push({name,status:'pass',ms:Date.now()-started,details});}catch(e){results.push({name,status:'fail',ms:Date.now()-started,error:e.message,httpStatus:e.status});}}
await check('Sandbox providers',async()=>{const p=await c.list('/providers?limit=1');if(p.length!==4||p.some(p=>!p.id.startsWith('sb_')))throw new Error('Unexpected environment');return p.map(p=>({id:p.id,name:p.name}));});
await check('Authenticated consent',async()=>{const b=await c.request(`/consents/${consentId}`);if(b.status!=='authorized')throw new Error(`Consent ${b.status}`);return {status:b.status,expiry:b.expiry_date,scopes:b.scopes,retro:b.retro_date};});
await check('Invalid API key rejected',async()=>{try{await new FinexerClient('invalid').request('/providers');throw new Error('Invalid key accepted');}catch(e){if(e.status!==401)throw e;return {httpStatus:e.status};}});
await check('Unknown account rejected',async()=>{try{await c.request('/bank_accounts/ba_invalid');throw new Error('Invalid account accepted');}catch(e){if(e.status!==400 && e.status!==404)throw e;return {httpStatus:e.status};}});
let accounts=[];
await check('Account pagination and no duplicate IDs',async()=>{accounts=await c.list(`/bank_accounts?customer=cus_6HNZRCQt7LKJJPXmzqSW&consent=${consentId}&limit=2`);if(!accounts.length||new Set(accounts.map(a=>a.id)).size!==accounts.length)throw new Error('Pagination mismatch');return {count:accounts.length,classes:[...new Set(accounts.map(a=>a.class))],currencies:[...new Set(accounts.map(a=>a.currency))]};});
for(const a of accounts)await check(`Data ${a.id}`,async()=>{const [b,t,p,s]=await Promise.all([c.list(`/bank_accounts/${a.id}/balance`),c.list(`/bank_accounts/${a.id}/transactions?status=booked&limit=100`),c.list(`/bank_accounts/${a.id}/transactions?status=pending&limit=100`),c.request(`/bank_accounts/${a.id}/sync`)]);const normalized=normalizeAccount(a,b,[...t,...p]);if(normalized.transactions.length!==t.length+p.length)throw new Error('Duplicate transaction ID');if(t.some(x=>x.status!=='booked')||p.some(x=>x.status!=='pending'))throw new Error('Transaction status mismatch');return {class:a.class,currency:a.currency,balanceCount:b.length,booked:t.length,pending:p.length,sync:s,balances:normalized.balances.map(b=>({type:b.type,currentMinor:b.currentMinor,availableMinor:b.availableMinor}))};});
const report={evaluatedAt:new Date().toISOString(),results,unverified:['Live banks','Production autosync','Enrichment quality','Real-bank expiry and pending-to-booked replacement']};
await writeFile(process.env.FINEXER_REPORT_FILE || '/private/tmp/finexer-api-test-results.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({passed:results.filter(r=>r.status==='pass').length,failed:results.filter(r=>r.status==='fail'),totalAccounts:accounts.length,transactionCount:results.reduce((n,r)=>n+(r.details?.booked||0)+(r.details?.pending||0),0)}));
