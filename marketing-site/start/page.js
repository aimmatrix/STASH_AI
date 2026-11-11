import { mountCountryPicker, toE164 } from '../early-access/phone.js';

const $ = (id) => document.getElementById(id);
const form = $('signup');
const country = mountCountryPicker($('country'), $('cc-face'), $('phone'));
// Bank connections and subscription prices currently cover these two countries.
for (const option of [...$('country').options]) {
  if (!['GB', 'NG'].includes(option.value)) option.remove();
}
if (!$('country').value) $('country').value = 'GB';
const initialFocus = document.activeElement;
$('country').dispatchEvent(new Event('change'));
if (initialFocus === document.body) $('phone').blur();
const prices = { GB: '£4.99', NG: '₦6,000' };
const showPrice = () => { $('price').textContent = `7 days free, then ${prices[country()]} a month. Early-access members get their founder free period. No payment is taken here.`; };
$('country').addEventListener('change', showPrice);
showPrice();
const askedApp = new URLSearchParams(location.search).get('app');
if (askedApp === 'imessage') form.elements.app.value = askedApp;

function error(field, message) {
  $(`${field}-error`).textContent = message;
  const input = $(field);
  if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
}
function clearErrors() {
  for (const node of form.querySelectorAll('.error')) node.textContent = '';
  for (const node of form.querySelectorAll('[aria-invalid]')) node.removeAttribute('aria-invalid');
}
function chatLink(value, app) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    // The service supplies the destination. Never execute an arbitrary URL from a response.
    if (app === 'whatsapp' && url.protocol === 'https:' && url.hostname === 'wa.me' && /^\/\d+$/.test(url.pathname)) return url.href;
    if (app === 'imessage' && ['sms:', 'imessage:'].includes(url.protocol)) return url.href;
  } catch { /* a malformed destination is not offered */ }
  return null;
}

let submitting = false;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting) return;
  clearErrors();
  const name = $('name').value.trim();
  const email = $('email').value.trim();
  if (!name) return error('name', 'Enter your first name.');
  const number = toE164(country(), $('phone').value);
  if (number.error) return error('phone', number.error);
  const dial = country() === 'GB' ? '+44' : '+234';
  if (!number.e164.startsWith(dial)) return error('phone', 'Choose the country for this mobile number.');
  if (!email || !$('email').validity.valid) return error('email', 'Enter your email address, like sam@example.com.');
  if (!$('consent').checked) return error('consent', 'Tick the box so Stash can message you.');
  const app = form.elements.app.value;
  submitting = true;
  $('submit').disabled = true;
  $('submit').setAttribute('aria-busy', 'true');
  $('submit-label').textContent = 'Signing up…';
  $('sr-status').textContent = 'Signing up…';
  try {
    const base = document.querySelector('meta[name="stash-api"]').content;
    const response = await fetch(new URL('/api/signup', base), {
      method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email, phone: number.e164, country: country(), app, consent: true }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      if (response.status === 429) throw new Error('Too many tries. Please try again in an hour.');
      if (response.status === 400) throw new Error('Check your details and try again.');
      throw new Error('Stash could not sign you up. Please try again shortly.');
    }
    const result = await response.json();
    if (result.ok !== true || typeof result.textFirst !== 'string') throw new Error('Stash could not sign you up. Please try again shortly.');
    $('done-line').textContent = result.textFirst;
    if (typeof result.beta === 'string') {
      const note = document.createElement('p');
      note.className = 'done-note';
      note.textContent = result.beta;
      $('done-notes').replaceChildren(note);
    }
    let waitlistHref = null;
    if (result.holding === true && typeof result.waitlist === 'string') {
      try {
        const url = new URL(result.waitlist);
        if (url.protocol === 'https:' && ['stashai.co.uk', 'www.stashai.co.uk'].includes(url.hostname) && !url.username && !url.password) waitlistHref = url.href;
      } catch { /* no unsafe waiting-page link */ }
    }
    const href = result.holding === true ? waitlistHref : chatLink(result.chat?.href, app);
    if (href) {
      $('done-chat').href = href;
      $('done-chat-label').textContent = result.holding === true ? 'Join the waitlist' : app === 'whatsapp' ? 'Open WhatsApp' : 'Open Messages';
      $('done-chat').hidden = false;
      if (result.holding !== true && typeof result.chat.to === 'string') {
        $('done-to').textContent = `Stash: ${result.chat.to}`;
        $('done-to').hidden = false;
      }
    } else {
      $('done-title').textContent = 'Thanks for checking in.';
      $('done-line').textContent = result.beta || 'Messaging is not ready yet. Please check back shortly.';
      $('done-notes').replaceChildren();
    }
    if (result.holding === true) {
      $('done-title').textContent = 'Stash is opening soon.';
      $('done-line').textContent = result.beta;
      $('done-notes').replaceChildren();
    }
    form.hidden = true;
    $('done').hidden = false;
    $('done').classList.add('is-in');
    $('done-title').focus();
    $('sr-status').textContent = $('done-line').textContent;
  } catch (failure) {
    const message = failure instanceof TypeError || ['TimeoutError', 'AbortError'].includes(failure.name)
      ? 'Could not connect to Stash. Check your connection and try again. Your details are still here.'
      : failure.message;
    $('form-error').textContent = message;
    $('sr-status').textContent = message;
  } finally {
    submitting = false;
    $('submit').disabled = false;
    $('submit').removeAttribute('aria-busy');
    $('submit-label').textContent = 'Sign up';
  }
});
