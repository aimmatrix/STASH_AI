/** A random first-party installation identifier; never a derived fingerprint. */
export function installationIdIsValid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/** Only for a proxy verified to OVERWRITE x-real-ip. Chains fail closed. */
export function observedClientIp(headers: Headers): string | null {
  const raw = headers.get('x-real-ip')?.trim().toLowerCase();
  if (!raw || raw.length > 45 || raw.includes(',') || raw.includes('%')) return null;
  const parts = raw.split('.');
  if (parts.length === 4 && parts.every(p => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return raw;
  if (!/^[0-9a-f:]+$/.test(raw) || !raw.includes(':')) return null;
  try { return new URL(`http://[${raw}]/`).hostname.slice(1, -1); } catch { return null; }
}

export async function promoSignalHash(kind: string, value: string, secret: string): Promise<string> {
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encode.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encode.encode(`${kind}:${value}`)));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Collapse the addresses a mail provider treats as one inbox, so the
 * one-offer-per-identity signal cannot be defeated by punctuation.
 *
 * Gmail (and googlemail, the same mailbox) ignores dots in the local part and
 * everything from a '+'. Without this, a@gmail.com and a+1@gmail.com hash
 * differently, the "this identity already claimed" rule never fires, and one
 * person can take a second free month from the same phone. Deliberately limited
 * to the providers whose aliasing rules are documented: guessing at another
 * host's semantics would merge two real people's accounts, which is the far
 * worse error.
 */
export function canonicalPromoEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf('@');
  if (at <= 0) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return trimmed;
  const base = local.split('+')[0].replace(/\./g, '');
  // An address that is nothing but punctuation is not a real alias; keep it as
  // typed rather than collapsing every such account onto one empty local part.
  return base ? `${base}@gmail.com` : trimmed;
}
