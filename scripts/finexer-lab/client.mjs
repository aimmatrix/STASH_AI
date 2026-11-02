import { createHmac, timingSafeEqual } from 'node:crypto';
export class FinexerClient {
  constructor(key, transport = fetch) { this.key = key; this.transport = transport; }
  async request(path, fields) {
    const url = new URL(path, 'https://api.finexer.com');
    if (url.origin !== 'https://api.finexer.com' || url.username || url.password) throw new Error('Unsafe API URL');
    const response = await this.transport(url, { method: fields ? 'POST' : 'GET', headers: { Authorization: `Basic ${Buffer.from(`${this.key}:`).toString('base64')}`, ...(fields ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, ...(fields ? { body: new URLSearchParams(fields) } : {}), signal: AbortSignal.timeout(30000), redirect: 'error' });
    const body = await response.json();
    if (!response.ok) { const error = new Error(body.error?.message || `Finexer HTTP ${response.status}`); error.status = response.status; error.code = body.error?.code; error.retryAfter = response.headers.get('retry-after'); throw error; }
    return body;
  }
  async list(path) {
    const result = [], visited = new Set();
    while (path) {
      if (visited.has(path) || visited.size >= 1000) throw new Error('Invalid pagination');
      visited.add(path);
      const page = await this.request(path);
      if (!Array.isArray(page.data)) throw new Error('Invalid list response');
      result.push(...page.data); path = page.paging?.next;
    }
    return result;
  }
}
export function verifyCallback(rawUrl, key, expected, now = Date.now()) {
  const url = new URL(rawUrl);
  for (const field of ['state', 'fx_consent', 'fx_timestamp', 'fx_signature']) if (url.searchParams.getAll(field).length !== 1) throw new Error(`Invalid ${field}`);
  if (url.hash || (url.pathname && url.pathname !== '/') || url.origin !== 'null' || url.protocol !== 'stashai:' || url.hostname !== 'finexer-callback') throw new Error('Invalid callback destination');
  if (url.searchParams.get('state') !== expected.state || url.searchParams.get('fx_consent') !== expected.consent) throw new Error('Callback state mismatch');
  const stamp = url.searchParams.get('fx_timestamp');
  if (!/^\d+$/.test(stamp) || Math.abs(now / 1000 - Number(stamp)) > 300 || now > expected.expiresAt) throw new Error('Expired callback');
  const signature = url.searchParams.get('fx_signature');
  if (!/^[a-f0-9]{64}$/i.test(signature)) throw new Error('Invalid callback signature');
  // Remove only the signature parameter; preserve the bytes/order of all others.
  const [prefix, query] = rawUrl.split('?');
  const unsigned = `${prefix}?${query.split('&').filter(p => p.split('=')[0] !== 'fx_signature').join('&')}`;
  const digest = createHmac('sha256', key).update(unsigned).digest();
  if (!timingSafeEqual(digest, Buffer.from(signature, 'hex'))) throw new Error('Invalid callback signature');
  if (expected.used) throw new Error('Callback already consumed');
  return url.searchParams.get('fx_consent');
}
export function minorUnits(amount, currency) {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() }).resolvedOptions().maximumFractionDigits;
  const text = String(amount);
  if (!/^-?\d+(\.\d+)?$/.test(text)) throw new Error('Invalid money');
  const [whole, fraction = ''] = text.replace('-', '').split('.');
  if (fraction.length > digits && /[1-9]/.test(fraction.slice(digits))) throw new Error('Excess money precision');
  const units = Number(whole) * 10 ** digits + Number(fraction.slice(0, digits).padEnd(digits, '0'));
  if (!Number.isSafeInteger(units)) throw new Error('Unsafe money');
  return text.startsWith('-') ? -units : units;
}
export function normalizeAccount(account, balances, transactions) {
  return { id: account.id, fingerprint: account.fingerprint, provider: account.provider, name: account.nickname || account.holder_name || account.class, class: account.class, currency: account.currency, masked: String(account.identification?.account_number || account.identification?.iban || '').slice(-4), balances: balances.map(b => ({ ...b, currentMinor: minorUnits(b.current, b.currency), availableMinor: minorUnits(b.available, b.currency) })), transactions: [...new Map(transactions.map(t => [t.id, { ...t, amountMinor: minorUnits(t.amount, t.currency) }])).values()] };
}
