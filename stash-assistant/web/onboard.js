// Stash Assistant prototype: sign-up page (/).
// Step 1: name, phone, which app (iMessage or WhatsApp), consent -> "Link your bank".
// Step 2: demo bank personas -> "Start" -> POST /api/onboard.
// Step 3: when that app is set up, "Text Stash to start" (Stash can't text first
// on iMessage, so the person sends the first message); otherwise /chat?user=<id>.
// Every piece of server text is rendered with textContent / createTextNode, never as HTML.

const $ = (id) => document.getElementById(id);

const els = {
  title: $('title'),
  details: $('details'),
  bank: $('bank'),
  bankTitle: $('bank-title'),
  name: $('name'),
  phone: $('phone'),
  email: $('email'),
  consent: $('consent'),
  personas: $('personas'),
  personasNote: $('personas-note'),
  bankError: $('bank-error'),
  start: $('start'),
  back: $('back'),
  channels: Array.from(document.querySelectorAll('input[name="channel"]')),
  consentLabel: $('consent-label'),
};
const startEls = {
  section: $('start-step'),
  title: $('start-title'),
  hint: $('start-hint'),
  open: $('start-open'),
  demo: $('start-demo'),
};

const APP_NAME = { imessage: 'iMessage', whatsapp: 'WhatsApp' };
let startLinks = null; // { whatsapp: {href,to,text}|null, imessage: ... } once loaded

const FIELD_ERRORS = {
  name: $('name-error'),
  phone: $('phone-error'),
  email: $('email-error'),
  consent: $('consent-error'),
  channel: $('channel-error'),
};

let personas = null;        // loaded list, or null when not loaded yet
let personasState = 'idle'; // idle | loading | ready | failed
let busy = false;

// ---------------------------------------------------------------- helpers

function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) {
    if (kid == null || kid === false) continue;
    node.append(kid);
  }
  return node;
}

async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const err = new Error("Can't reach Stash. Check the server is running, then try again.");
    err.status = 0;
    throw err;
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const err = new Error((data && typeof data.error === 'string' && data.error) || 'Something went wrong. Try again.');
    err.status = res.status;
    throw err;
  }
  return data;
}

/** '+44 7700 900123' / '07700 900123' / '0044 7700 900123' -> '+447700900123', or null. */
function normalisePhone(raw) {
  let s = String(raw || '').replace(/[\s\-().]/g, '');
  if (/^00\d/.test(s)) s = '+' + s.slice(2);
  else if (/^07\d{9}$/.test(s)) s = '+44' + s.slice(1);
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

// ------------------------------------------------------- step 1 validation

function clearFieldErrors() {
  for (const [key, node] of Object.entries(FIELD_ERRORS)) {
    node.hidden = true;
    node.textContent = '';
    if (key !== 'consent' && key !== 'channel') els[key].removeAttribute('aria-invalid');
  }
  els.consent.removeAttribute('aria-invalid');
}

function selectedChannel() {
  const c = els.channels.find((x) => x.checked);
  return c ? c.value : null;
}

function updateConsentLabel() {
  els.consentLabel.textContent = `Send my messages on ${APP_NAME[selectedChannel() || 'whatsapp']}`;
}

/** Shows ONE problem, under the field that has it, and moves focus there. */
function fail(key, message) {
  clearFieldErrors();
  FIELD_ERRORS[key].textContent = message;
  FIELD_ERRORS[key].hidden = false;
  const target = key === 'channel' ? els.channels[0] : els[key];
  target.setAttribute('aria-invalid', 'true');
  target.focus();
  return null;
}

function validateDetails() {
  const name = els.name.value.trim();
  if (!name) return fail('name', 'Tell me what to call you.');
  const phone = normalisePhone(els.phone.value);
  if (!phone) return fail('phone', 'Enter your number like +44 7700 900123.');
  const email = els.email.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[a-z]{2,}$/.test(email)) return fail('email', 'Enter your email, like sam@example.com.');
  const channel = selectedChannel();
  if (!channel) return fail('channel', 'Choose iMessage or WhatsApp.');
  if (!els.consent.checked) return fail('consent', `Tick the box so I can text you on ${APP_NAME[channel]}.`);
  clearFieldErrors();
  return { name, phone, email, channel };
}

for (const key of ['name', 'phone', 'email']) {
  els[key].addEventListener('input', () => {
    FIELD_ERRORS[key].hidden = true;
    els[key].removeAttribute('aria-invalid');
  });
}
for (const input of els.channels) {
  input.addEventListener('change', () => {
    FIELD_ERRORS.channel.hidden = true;
    els.channels.forEach((x) => x.removeAttribute('aria-invalid'));
    updateConsentLabel();
  });
}

els.consent.addEventListener('change', () => {
  FIELD_ERRORS.consent.hidden = true;
  els.consent.removeAttribute('aria-invalid');
});

// --------------------------------------------------------------- step 2

function showStep(step) {
  const toBank = step === 'bank';
  els.details.hidden = toBank;
  els.bank.hidden = !toBank;
  (toBank ? els.bankTitle : els.name).focus();
}

function setBankError(message) {
  els.bankError.textContent = message || '';
  els.bankError.hidden = !message;
}

function selectedPersona() {
  const checked = els.personas.querySelector('input[name="persona"]:checked');
  return checked ? checked.value : null;
}

function updateStart() {
  els.start.disabled = busy || !selectedPersona();
}

function renderPersonas() {
  els.personas.querySelectorAll('.persona, .persona-retry').forEach((n) => n.remove());
  els.personasNote.hidden = true;

  if (personasState === 'loading') {
    els.personasNote.textContent = 'Loading the demo banks…';
    els.personasNote.hidden = false;
  } else if (personasState === 'failed') {
    els.personasNote.textContent = "Couldn't load the demo banks.";
    els.personasNote.hidden = false;
    els.personas.append(el('button', { class: 'link-button persona-retry', type: 'button' }, 'Try again'));
    els.personas.querySelector('.persona-retry').addEventListener('click', loadPersonas);
  } else if (personasState === 'ready' && personas.length === 0) {
    els.personasNote.textContent = 'No demo banks yet.';
    els.personasNote.hidden = false;
  } else if (personasState === 'ready') {
    // The launch flow: no demo bank here, Stash texts a link to a real (sandbox) bank.
    const choices = [{ id: 'bank', name: 'Link my bank in the chat', age: '', blurb: 'The launch flow: Stash texts you a bank link (UK or Nigeria sandbox, or a demo bank)' }, ...personas];
    for (const p of choices) {
      const input = el('input', { type: 'radio', name: 'persona', value: p.id, required: true });
      input.addEventListener('change', () => { setBankError(''); updateStart(); });
      els.personas.append(
        el('label', { class: 'persona' },
          input,
          el('div', { class: 'persona-card' },
            el('div', { class: 'persona-text' },
              el('div', { class: 'persona-name' }, String(p.name), ...(p.age === '' ? [] : [' ', el('span', { class: 'persona-age' }, `${p.age}`)])),
              el('div', { class: 'persona-blurb' }, String(p.blurb || ''))),
            el('span', { class: 'persona-dot', 'aria-hidden': 'true' }))));
    }
  }
  updateStart();
}

async function loadPersonas() {
  personasState = 'loading';
  renderPersonas();
  try {
    const data = await api('GET', '/api/personas');
    personas = Array.isArray(data && data.personas) ? data.personas : [];
    personasState = 'ready';
  } catch {
    personasState = 'failed';
  }
  renderPersonas();
}

// ---------------------------------------------------------------- events

let details = null;

els.details.addEventListener('submit', (event) => {
  event.preventDefault();
  const valid = validateDetails();
  if (!valid) return;
  details = valid;
  setBankError('');
  showStep('bank');
  if (personasState !== 'ready' && personasState !== 'loading') loadPersonas();
});

els.back.addEventListener('click', () => {
  if (busy) return;
  showStep('details');
});

els.bank.addEventListener('submit', async (event) => {
  event.preventDefault();
  const personaId = selectedPersona();
  if (busy || !details || !personaId) return;

  busy = true;
  setBankError('');
  els.start.setAttribute('aria-busy', 'true');
  els.start.replaceChildren(el('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Starting…');
  els.start.disabled = true;
  els.back.hidden = true; // secondary actions hide while the primary one is pending

  try {
    const data = await api('POST', '/api/onboard', {
      name: details.name,
      phone: details.phone,
      email: details.email,
      personaId,
      consent: true,
      channel: details.channel,
    });
    if (!data || !data.userId) throw new Error('Something went wrong. Try again.');
    const chat = `/chat?user=${encodeURIComponent(data.userId)}`;
    const link = startLinks && startLinks[details.channel];
    if (link && link.href) {
      showStart(details.channel, link, chat, data.textFirst);
      return;
    }
    window.location.href = chat;
    return; // leave the loading state on while the browser navigates
  } catch (err) {
    setBankError(err.message);
  }

  busy = false;
  els.start.removeAttribute('aria-busy');
  els.start.replaceChildren('Start');
  els.back.hidden = false;
  updateStart();
});

// ---------------------------------------------------------------- step 3

function showStart(channel, link, chatHref, textFirst) {
  els.details.hidden = true;
  els.bank.hidden = true;
  startEls.section.hidden = false;
  startEls.open.href = link.href;
  startEls.open.textContent = `Open ${APP_NAME[channel]}`;
  // On a laptop the button may do nothing, so say exactly what to send and where.
  const how = `Or send “${link.text}” to ${link.to} on ${APP_NAME[channel]} from your phone.`;
  // The server's one line: Stash only texts a number after that number has texted it first.
  startEls.hint.textContent = textFirst ? `${textFirst} ${how}` : how;
  startEls.demo.href = chatHref;
  startEls.title.focus();
}

async function loadStartLinks() {
  try { startLinks = await api('GET', '/api/start-links'); } catch { startLinks = null; }
}

// iPhone, iPad and Mac people get iMessage picked for them; everyone else WhatsApp.
const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const preset = els.channels.find((x) => x.value === (apple ? 'imessage' : 'whatsapp'));
if (preset) preset.checked = true;
updateConsentLabel();

// Warm the persona list (and the start links) so the next steps open instantly.
loadPersonas();
loadStartLinks();
els.name.focus();
