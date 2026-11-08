// Where early access is open (the UK, the EU, Canada and the US) and how to
// turn "country + the number as people type it" into one E.164 number.
// Shared by the prototype page (waitlist.js) and the live static page
// (early-access.js); the build copies it to marketing-site/early-access/phone.js.

/** iso, name, dial code. The UK, US and Canada first, then the EU A to Z. */
export const COUNTRIES = [
  ['GB', 'United Kingdom', '44'],
  ['US', 'United States', '1'],
  ['CA', 'Canada', '1'],
  ['AT', 'Austria', '43'],
  ['BE', 'Belgium', '32'],
  ['BG', 'Bulgaria', '359'],
  ['HR', 'Croatia', '385'],
  ['CY', 'Cyprus', '357'],
  ['CZ', 'Czechia', '420'],
  ['DK', 'Denmark', '45'],
  ['EE', 'Estonia', '372'],
  ['FI', 'Finland', '358'],
  ['FR', 'France', '33'],
  ['DE', 'Germany', '49'],
  ['GR', 'Greece', '30'],
  ['HU', 'Hungary', '36'],
  ['IE', 'Ireland', '353'],
  ['IT', 'Italy', '39'],
  ['LV', 'Latvia', '371'],
  ['LT', 'Lithuania', '370'],
  ['LU', 'Luxembourg', '352'],
  ['MT', 'Malta', '356'],
  ['NL', 'Netherlands', '31'],
  ['PL', 'Poland', '48'],
  ['PT', 'Portugal', '351'],
  ['RO', 'Romania', '40'],
  ['SK', 'Slovakia', '421'],
  ['SI', 'Slovenia', '386'],
  ['ES', 'Spain', '34'],
  ['SE', 'Sweden', '46'],
].map(([iso, name, dial]) => ({ iso, name, dial }));

const byIso = new Map(COUNTRIES.map((c) => [c.iso, c]));
// Longest dial codes first, so +353 (Ireland) isn't read as +35…
const byDial = [...new Set(COUNTRIES.map((c) => c.dial))].sort((a, b) => b.length - a.length);

/** Example number to show as the placeholder. */
export function example(iso) {
  return { GB: '07700 900123', US: '(201) 555-0123', CA: '(416) 555-0123', FR: '06 12 34 56 78', DE: '0151 23456789', IE: '085 012 3456', ES: '612 34 56 78', IT: '312 345 6789', NL: '06 12345678' }[iso] ?? 'Your mobile number';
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
 * international one ("+33 6 12 34 56 78", "0033…") typed into the box.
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
    if (!found) return { error: 'Early access is for UK, EU, Canadian and US numbers.' };
    dial = found;
    digits = digits.slice(found.length);
  } else if (dial === '1' && digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1); // 1 201 555 0123
  }
  // The trunk 0 ("07700", "+44 (0)7700", "06 12…") isn't dialled from abroad; Italian numbers keep theirs.
  if (dial !== '39' && digits.startsWith('0')) digits = digits.slice(1);

  const ok = dial === '44' ? /^7\d{9}$/.test(digits)        // UK mobiles: 07xxx xxxxxx
    : dial === '1' ? /^[2-9]\d{9}$/.test(digits)            // US and Canada: 10 digits
    : /^\d{6,12}$/.test(digits) && dial.length + digits.length <= 15;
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
