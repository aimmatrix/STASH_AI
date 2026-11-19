// The split request page's one script (/s/<token>, task 11.3). Served only with SPLIT_ENABLED=1, from our own origin (CSP script-src 'self').
// The page works without it: the server renders everything and "I've paid" is a plain form. This only
//  - shows the Copy buttons (hidden in the HTML) once a clipboard is there, and copies the value on a tap;
//  - stops a second "I've paid" submit while the first is on its way (the server ignores a repeat anyway); data-sent="1" also
//    shows the button's spinner (web/split.css).
//  - shows "Share link" on a QR view (pay requests, the pay profile) where the browser can share or copy, and shares or copies it.
// No data comes in or goes out: no fetch, no storage, no third party.

export const COPIED_MS = 2000;

/** Wire the page. `doc` is the document (or a stand-in in tests); `nav` is navigator. Returns how many copy buttons it showed. */
export function boot(doc, nav, timers = { setTimeout: (fn, ms) => setTimeout(fn, ms) }) {
  const clip = nav && nav.clipboard && typeof nav.clipboard.writeText === 'function' ? nav.clipboard : null;
  let shown = 0;
  if (clip) {
    for (const button of Array.from(doc.querySelectorAll('button.copy[data-copy]'))) {
      const value = button.getAttribute('data-copy') || '';
      if (!value) continue;
      button.hidden = false;
      shown += 1;
      button.addEventListener('click', () => {
        Promise.resolve()
          .then(() => clip.writeText(value))
          .then(() => {
            button.textContent = 'Copied';
            button.setAttribute('data-copied', '1'); // web/split.css turns it green with a tick
            timers.setTimeout(() => { button.textContent = 'Copy'; button.setAttribute('data-copied', '0'); }, COPIED_MS);
          })
          .catch(() => { button.textContent = 'Copy'; button.setAttribute('data-copied', '0'); });
      });
    }
  }
  // Pay requests and the pay profile (19 Nov 2026): "Share link" on a QR view. The share sheet where the browser has one, else the link is
  // copied. Hidden in the HTML, shown only when one of the two exists.
  const share = doc.querySelector('button.share[data-share-url]');
  if (share) {
    const url = share.getAttribute('data-share-url') || '';
    const title = share.getAttribute('data-share-title') || '';
    const canShare = nav && typeof nav.share === 'function';
    if (url && (canShare || clip)) {
      share.hidden = false;
      // The label's own nodes (the icon and the words) are kept and put back: no markup is ever written from a string.
      const label = Array.from(share.childNodes);
      share.addEventListener('click', () => {
        if (canShare) { Promise.resolve().then(() => nav.share({ title, url })).catch(() => {}); return; }
        Promise.resolve()
          .then(() => clip.writeText(url))
          .then(() => {
            share.textContent = 'Link copied';
            share.setAttribute('data-copied', '1');
            timers.setTimeout(() => { share.replaceChildren(...label); share.setAttribute('data-copied', '0'); }, COPIED_MS);
          })
          .catch(() => {});
      });
    }
  }
  const form = doc.querySelector('form.paid');
  if (form) {
    form.addEventListener('submit', (event) => {
      const button = form.querySelector('button[type="submit"]');
      if (form.getAttribute('data-sent') === '1') { event.preventDefault(); return; }
      form.setAttribute('data-sent', '1');
      if (button) button.disabled = true;
    });
  }
  return shown;
}

if (typeof document !== 'undefined' && typeof navigator !== 'undefined') boot(document, navigator);
