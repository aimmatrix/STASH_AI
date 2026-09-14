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
