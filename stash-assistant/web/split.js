// The split request page's one script (/s/<token>, task 11.3). Served only with SPLIT_ENABLED=1, from our own origin (CSP script-src 'self').
// The page works without it: the server renders everything and "I've paid" is a plain form. This only
//  - shows the Copy buttons (hidden in the HTML) once a clipboard is there, and copies the value on a tap;
//  - stops a second "I've paid" submit while the first is on its way (the server ignores a repeat anyway); data-sent="1" also
//    shows the button's spinner (web/split.css).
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
