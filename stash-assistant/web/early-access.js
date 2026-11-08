// stashai.co.uk/early-access: the static version of the waitlist page. The site
// has no server, so "Pay £4.99 and join" is a Stripe Payment Link: Stripe asks
// for their mobile number and email, takes the payment, keeps the receipt, and
// sends them back here with ?paid=… . Who paid lives in the Stripe dashboard.
// Built into marketing-site/early-access/ by scripts/build-early-access.mjs.

const $ = (id) => document.getElementById(id);
const payLink = $('pay-link');
const log = $('chat-log');
const BASE_LINK = payLink.href;

let scene = null; // set once the 3D phone is up
let pendingCelebration = false;

// ---- screen-reader mirror of the phone ----------------------------------
function announce(from, text) {
  const p = document.createElement('p');
  p.textContent = `${from === 'me' ? 'You' : 'Stash'}: ${text.replace(/\*/g, '')}`;
  log.append(p);
  while (log.childElementCount > 4) log.firstElementChild.remove();
}

// ---- which app the phone shows ---------------------------------------------
function startingApp() {
  const asked = new URLSearchParams(location.search).get('app');
  if (asked === 'imessage' || asked === 'whatsapp') return asked;
  try {
    const kept = sessionStorage.getItem('stash-early-access-app');
    if (kept === 'imessage' || kept === 'whatsapp') return kept;
  } catch { /* storage blocked */ }
  return 'whatsapp';
}
let app = startingApp();

/** Tell Stripe which app they had on screen (shows as the payment's client reference). */
function updatePayLink() {
  const url = new URL(BASE_LINK);
  url.searchParams.set('client_reference_id', app);
  url.searchParams.set('locale', 'en-GB');
  payLink.href = url.toString();
}

payLink.addEventListener('click', () => {
  try { sessionStorage.setItem('stash-early-access-app', app); } catch { /* private mode */ }
});

// ---- back from Stripe --------------------------------------------------------
function showPaid() {
  $('offer-action').hidden = true;
  sticky.hidden = true;
  stickyDone = true;
  const joined = $('joined');
  joined.hidden = false;
  joined.classList.add('is-in');
  $('joined-title').focus();
  if (scene) scene.celebrate();
  else pendingCelebration = true;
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
  shell.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
});

// ---- 3D phone -------------------------------------------------------------
const chips = [...document.querySelectorAll('.chip')];
const appButtons = [...document.querySelectorAll('.seg [data-app]')];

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
  updatePayLink();
  scene?.setApp(next);
}
selectApp(app);
for (const b of appButtons) {
  b.addEventListener('click', () => selectApp(b.dataset.app));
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
  import('./scene.js')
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
      if (pendingCelebration) scene.celebrate();
      setChipsBusy(true);
      await scene.ready;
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
if (new URLSearchParams(location.search).has('paid')) {
  history.replaceState(null, '', location.pathname);
  showPaid();
}
