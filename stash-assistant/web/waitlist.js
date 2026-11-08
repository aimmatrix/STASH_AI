// Waitlist page: the form (works with or without 3D) and the bridge to the
// 3D phone in waitlist-scene.js. The scene is optional: if WebGL or the CDN
// fails, the page is still a working sign-up and the phone column goes away.

import { mountCountryPicker, toE164 } from './phone-countries.js';

const $ = (id) => document.getElementById(id);
const form = $('join');
const input = $('phone');
const country = mountCountryPicker($('country'), $('cc-face'), input);
const errorEl = $('phone-error');
const button = $('join-btn');
const label = $('join-label');
const log = $('chat-log');

let scene = null; // set once the 3D phone is up

// ---- screen-reader mirror of the phone ----------------------------------
function announce(from, text) {
  const p = document.createElement('p');
  p.textContent = `${from === 'me' ? 'You' : 'Stash'}: ${text.replace(/\*/g, '')}`;
  log.append(p);
  while (log.childElementCount > 4) log.firstElementChild.remove();
}

// ---- form: pay £4.99 through Stripe Checkout -------------------------------
const PAY_LABEL = label.textContent;
const noteEl = $('phone-note');
let pendingCelebration = null; // a payment confirmed before the phone was ready

function showError(message) {
  noteEl.hidden = true;
  errorEl.textContent = message;
  errorEl.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  input.focus();
}

function showNote(message) {
  errorEl.hidden = true;
  input.removeAttribute('aria-invalid');
  noteEl.textContent = message;
  noteEl.hidden = false;
}

function clearMessages() {
  errorEl.hidden = true;
  noteEl.hidden = true;
  input.removeAttribute('aria-invalid');
}

function setBusy(busy, text = PAY_LABEL) {
  button.disabled = busy;
  if (busy) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
  label.textContent = text;
}

input.addEventListener('input', () => { if (!errorEl.hidden) clearMessages(); });
// Coming back from Stripe with the browser's Back button restores the page as it was left.
window.addEventListener('pageshow', (e) => { if (e.persisted) setBusy(false); });

async function api(url, init) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'That didn’t go through. Try again.');
  return body;
}

const friendly = (err) => (err instanceof TypeError ? 'You look offline. Check your connection and try again.' : err.message);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { e164: phone, error } = toE164(country(), input.value);
  if (error) return showError(error);

  clearMessages();
  setBusy(true, 'Opening checkout…');
  try {
    const body = await api('/api/waitlist/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, channel: app }),
    });
    if (body.already) {
      setBusy(false);
      return showNote('This number already has early access. Nothing more to pay.');
    }
    // Come back from Stripe to the same app on the phone.
    try { sessionStorage.setItem('stash-waitlist-app', app); } catch { /* private mode: falls back to the default */ }
    window.location.assign(body.url);
  } catch (err) {
    setBusy(false);
    showError(friendly(err));
  }
});

function showPaid(position) {
  sticky.hidden = true;
  stickyDone = true;
  $('joined-number').textContent = `#${position}`;
  form.hidden = true;
  $('confirming').hidden = true;
  const joined = $('joined');
  joined.hidden = false;
  joined.classList.add('is-in');
  $('joined-title').focus();
  if (scene) scene.celebrate(position);
  else pendingCelebration = position;
}

/** Back from Stripe: ?paid=<session> or ?cancelled=1. */
async function handleReturn() {
  const params = new URLSearchParams(location.search);
  const sessionId = params.get('paid');
  if (params.has('cancelled')) {
    history.replaceState(null, '', location.pathname);
    showNote('Payment cancelled. Nothing was taken.');
    return;
  }
  if (!sessionId) return;

  form.hidden = true;
  $('confirming').hidden = false;
  // Stripe usually tells us within a second or two; ask a few times before giving up.
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const body = await api(`/api/waitlist/checkout/${encodeURIComponent(sessionId)}`);
      if (body.status === 'paid') {
        history.replaceState(null, '', location.pathname);
        return showPaid(body.position);
      }
      if (body.status === 'expired' || body.status === 'refunded') break;
    } catch (err) {
      if (!(err instanceof TypeError) && attempt > 0) break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  $('confirming').textContent = 'We couldn’t confirm your payment yet. Refresh this page in a minute to check again.';
}


// ---- phones: a bar that brings the offer up ---------------------------------
const sticky = $('sticky-cta');
const shell = document.querySelector('.shell');
let stickyDone = false;
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    sticky.hidden = stickyDone || entry.isIntersecting;
  }, { threshold: 0.15 }).observe(shell);
}
$('sticky-btn').addEventListener('click', () => {
  // Focus inside the tap so iOS opens the keyboard, then bring the offer into view.
  if (!form.hidden) input.focus({ preventScroll: true });
  shell.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
});

// ---- 3D phone -------------------------------------------------------------
const chips = [...document.querySelectorAll('.chip')];
const appButtons = [...document.querySelectorAll('.seg [data-app]')];
function startingApp() {
  const asked = new URLSearchParams(location.search).get('app');
  if (asked === 'imessage' || asked === 'whatsapp') return asked;
  try {
    const kept = sessionStorage.getItem('stash-waitlist-app');
    if (kept === 'imessage' || kept === 'whatsapp') return kept;
  } catch { /* storage blocked */ }
  return 'whatsapp';
}
let app = startingApp();

function setChipsBusy(busy) {
  for (const chip of chips) chip.disabled = busy;
}

for (const chip of chips) {
  chip.addEventListener('click', async () => {
    if (!scene) return;
    setChipsBusy(true);
    await scene.ask(chip.dataset.ask);
    setChipsBusy(false);
  });
}

function selectApp(next, focus = false) {
  app = next;
  for (const b of appButtons) {
    const on = b.dataset.app === next;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  }
  scene?.setApp(next);
}
selectApp(app);
for (const b of appButtons) {
  b.addEventListener('click', () => selectApp(b.dataset.app));
  // Radio-group keys: arrows move between WhatsApp and iMessage.
  b.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const i = appButtons.indexOf(b);
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    selectApp(appButtons[(i + step + appButtons.length) % appButtons.length].dataset.app, true);
  });
}

function webglWorks() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function without3d() {
  $('scene')?.remove();
  document.body.classList.add('no-3d');
}

if (webglWorks()) {
  import('./waitlist-scene.js')
    .then(async (m) => {
      scene = await m.startScene({
        canvas: $('scene'),
        stage: $('stage'),
        onMessage: announce,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        app,
        logoUrl: document.querySelector('.logo img')?.currentSrc ?? '',
      });
      $('try').classList.remove('is-waiting');
      performance.mark('stash-phone-ready');
      if (pendingCelebration !== null) scene.celebrate(pendingCelebration);
      setChipsBusy(true);
      await scene.ready; // the opening message
      setChipsBusy(false);
    })
    .catch((err) => {
      console.warn('3D phone unavailable:', err);
      without3d();
    });
} else {
  without3d();
}

// ---- "Terms" links open the early access terms -------------------------------
function openTerms() {
  const el = location.hash === '#terms' && document.getElementById('terms');
  if (el && !el.open) { el.open = true; el.scrollIntoView({ block: 'start' }); }
}
window.addEventListener('hashchange', openTerms);
openTerms();

// Last, so everything it touches is set up.
handleReturn();
