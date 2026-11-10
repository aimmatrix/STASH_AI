// Where early access is open (the UK, Canada, the US and Nigeria; not the EU yet: it
// needs EU VAT registration first) and how to
// turn "country + the number as people type it" into one E.164 number.
// Shared by the prototype page (waitlist.js) and the live static page
// (early-access.js); the build copies it to marketing-site/early-access/phone.js.

/** iso, name, dial code. */
export const COUNTRIES = [
  ['GB', 'United Kingdom', '44'],
  ['US', 'United States', '1'],
  ['CA', 'Canada', '1'],
  ['NG', 'Nigeria', '234'],
].map(([iso, name, dial]) => ({ iso, name, dial }));

const byIso = new Map(COUNTRIES.map((c) => [c.iso, c]));
const byDial = [...new Set(COUNTRIES.map((c) => c.dial))];

/** Example number to show as the placeholder. */
export function example(iso) {
  return { GB: '07700 900123', US: '(201) 555-0123', CA: '(416) 555-0123', NG: '0803 123 4567' }[iso] ?? 'Your mobile number';
}

/** The visitor's likely country from their browser languages (en-US → US), else the UK. */
export function guessCountry(languages = (typeof navigator !== 'undefined' && navigator.languages) || []) {
  for (const lang of languages) {
    const region = String(lang).split('-')[1]?.toUpperCase();
    if (region && byIso.has(region)) return region;
    if (region === 'UK') return 'GB';
  }
  return 'GB';
}

export function flag(iso) {
  return String.fromCodePoint(...[...iso].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/**
 * The number as E.164 ("+447700900123"), or { error } in plain words.
 * Accepts the national form ("07700 900123", "(201) 555-0123") or a full
 * international one ("+44 7700 900123", "0044…") typed into the box.
 */
export function toE164(iso, typed) {
  const country = byIso.get(iso);
  if (!country) return { error: 'Pick your country.' };
  const raw = String(typed ?? '').trim();
  let digits = raw.replace(/\D/g, '');
  if (!digits) return { error: 'Enter your mobile number.' };

  let dial = country.dial;
  if (raw.startsWith('+') || digits.startsWith('00')) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    const found = byDial.find((d) => digits.startsWith(d));
    if (!found) return { error: 'Early access is for UK, Canadian, US and Nigerian numbers.' };
    dial = found;
    digits = digits.slice(found.length);
  } else if (dial === '1' && digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1); // 1 201 555 0123
  }
  // The trunk 0 ("07700", "+44 (0)7700") isn't dialled from abroad.
  if (digits.startsWith('0')) digits = digits.slice(1);

  const ok = dial === '44' ? /^7\d{9}$/.test(digits)        // UK mobiles: 07xxx xxxxxx
    : dial === '1' ? /^[2-9]\d{9}$/.test(digits)            // US and Canada: 10 digits
    : dial === '234' ? /^[789][01]\d{8}$/.test(digits)      // Nigerian mobiles: 0803 123 4567
    : false;
  if (!ok) {
    const like = dial === country.dial && example(iso) !== 'Your mobile number' ? ` Try it like ${example(iso)}.` : '';
    return { error: `That doesn't look like a mobile number.${like}` };
  }
  return { e164: `+${dial}${digits}` };
}

/**
 * Fills the country <select>, keeps its compact "flag +44" face and the
 * placeholder in step, and remembers the choice for this visit.
 * Returns () => the chosen ISO code.
 */
export function mountCountryPicker(select, face, input) {
  for (const c of COUNTRIES) select.add(new Option(`${flag(c.iso)} ${c.name} (+${c.dial})`, c.iso));
  let start = guessCountry();
  try { start = sessionStorage.getItem('stash-phone-country') || start; } catch { /* storage blocked */ }
  select.value = byIso.has(start) ? start : 'GB';
  const sync = () => {
    const c = byIso.get(select.value);
    face.textContent = `${flag(c.iso)} +${c.dial}`;
    input.placeholder = example(c.iso);
    try { sessionStorage.setItem('stash-phone-country', c.iso); } catch { /* private mode */ }
  };
  select.addEventListener('change', () => { sync(); input.focus(); });
  sync();
  return () => select.value;
}
