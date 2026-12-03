// The stashai.co.uk look for the small server-rendered pages (owner, 24 Nov 2026: "make all the Stash screens on the site better, in the
// Stash assistant logo and theme"). Design: claude.ai/artifact/SLLTuRruFiA2uiKmyvL3cq.
//
// Cream page, forest green actions, sage accents, the sprout logo, Bricolage Grotesque headings over DM Sans, a few falling leaves.
// Used by the link / re-link / pay / billing pages (linkRoutes.ts), the Face ID page (verifyRoutes.ts) and the dead-link page
// (deadLink.ts). /send/back keeps its own copy of the same look (sendBackPage.ts); the request and split pages use web/split.css.
//
// Rules every page here keeps:
//  - No script from this file. The one <style> is THEME_STYLE, allowed by its hash; there are no style="" attributes (the hash-only CSP
//    would block them), so every rule is a class.
//  - The only outside things are the two Google Fonts (THEME_FONTS). Blocked or offline, the pages fall back to the system fonts.
//  - Follows the phone's light or dark setting, like the request and split pages (web/split.css): cream by day, deep forest by night.
//  - All motion is CSS and stops under prefers-reduced-motion.

/** The fonts the pages load (stashai.co.uk and /send/back use the same two). */
export const THEME_FONTS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&family=DM+Sans:opsz,wght@9..40,400..700&display=swap';

export const THEME_STYLE = `
:root{--forest:#24453A;--forest-deep:#1B362D;--leaf:#3E7A55;--sage:#AEC8A4;--sage-soft:#E7EEDF;--mark:#D3E4C8;--cream:#F5EFE4;--paper:#FFFDF8;--line:#ECE5D8;--ink:#1E3A31;--ink-2:#46594F;--ink-3:#5A6B62;--clay-bg:#F1DFC8;--clay-soft:#F6E4CF;--clay:#7A4313;--disp:'Bricolage Grotesque',ui-sans-serif,system-ui,sans-serif;--body:'DM Sans',ui-sans-serif,system-ui,-apple-system,sans-serif;--spring:cubic-bezier(.34,1.56,.64,1)}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100svh;background:var(--cream);color:var(--ink);font:400 17px/1.55 var(--body);-webkit-font-smoothing:antialiased;overflow-x:hidden}
h1,h2,p{margin:0}
svg{display:block}
[hidden]{display:none!important}
a{color:#2F5244}
.leaves{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
.leaves svg{position:absolute}
.fall{top:0;animation:fall linear infinite}
.f1{left:72%;width:40px;animation-duration:17s;animation-delay:-2s;filter:blur(4px);opacity:.3}
.f2{left:7%;width:52px;animation-duration:24s;animation-delay:-12s;filter:blur(8px);opacity:.18}
.float{right:8%;top:20%;width:34px;animation:float 7s ease-in-out infinite alternate}
.wrap{max-width:440px;min-height:100vh;min-height:100svh;margin:0 auto;padding:18px 24px 30px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:10px;min-height:44px;font:800 22px/1 var(--disp);letter-spacing:-.03em;color:var(--forest-deep)}
main{flex:1;display:flex;flex-direction:column;justify-content:center;padding:32px 0}
.foot{display:flex;flex-direction:column;gap:4px}
.icon{position:relative;width:88px;height:88px;margin-bottom:28px;animation:grow .9s var(--spring) both}
.tile{position:absolute;inset:0;border-radius:28px;background:var(--forest);display:flex;align-items:center;justify-content:center;box-shadow:0 24px 50px -24px rgba(30,58,49,.7)}
.ring{position:absolute;inset:0;border-radius:30px;border:1.5px solid var(--sage);animation:ring 2.8s cubic-bezier(.22,1,.36,1) infinite}
.r2{animation-delay:1.4s}
.icon.warn,.icon.calm{animation:none}
.warn .tile{background:var(--clay-bg);box-shadow:none}
.calm .tile{background:var(--sage-soft);box-shadow:none}
.pill{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;margin-bottom:18px;padding:6px 13px;border-radius:999px;background:var(--sage-soft);color:#2F5244;font-size:13px;font-weight:700;letter-spacing:.03em}
.pill::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--leaf)}
.pill.warn{background:var(--clay-soft);color:var(--clay)}
.pill.warn::before{background:#C27A3A}
h1{font:800 clamp(40px,12vw,52px)/1 var(--disp);letter-spacing:-.045em;color:var(--forest-deep)}
.mark{color:var(--leaf);background:linear-gradient(transparent 60%,var(--mark) 60%,var(--mark) 92%,transparent 92%);padding:0 .05em}
main>p{margin-top:14px;font-size:18px;line-height:1.5;color:var(--ink-2);max-width:32ch}
main>p+p{margin-top:8px;font-size:16px;color:var(--ink-3)}
.card{margin-top:26px;padding:14px 16px;border-radius:24px;background:var(--paper);box-shadow:0 1px 0 rgba(30,58,49,.06),0 22px 50px -28px rgba(30,58,49,.45);display:flex;align-items:center;gap:12px}
.card p{font-size:15px;line-height:1.45;color:var(--ink-2)}
.who{flex:1;min-width:0}
.who .name{font:700 16px/1.3 var(--disp);color:var(--forest-deep)}
.who .status{font-size:14px;color:var(--ink-3)}
.typing{display:flex;gap:4px;padding:11px 13px;border-radius:16px 16px 16px 5px;background:var(--sage-soft)}
.typing span{width:6px;height:6px;border-radius:50%;background:var(--forest);animation:dot 1.3s ease-in-out infinite}
.typing span:nth-child(2){animation-delay:.18s}.typing span:nth-child(3){animation-delay:.36s}
.note{margin-top:20px;font-size:14px;line-height:1.45;color:var(--ink-3);text-align:center}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:56px;margin-top:24px;padding:14px 20px;border:0;border-radius:999px;background:var(--forest);color:var(--cream);font:700 17px/1.2 var(--body);text-align:center;text-decoration:none;cursor:pointer;box-shadow:0 14px 30px -16px rgba(27,54,45,.8)}
.btn:hover{background:var(--forest-deep);color:var(--cream)}
.btn:focus-visible,.choice:focus-visible,.quiet:focus-visible{outline:3px solid var(--leaf);outline-offset:3px}
.foot .btn{margin-top:0}
.quiet{display:flex;align-items:center;justify-content:center;min-height:44px;font-size:15px;font-weight:600;color:#2F5244;text-decoration:underline;text-underline-offset:3px}
.choice{display:flex;align-items:center;gap:12px;margin-top:10px;min-height:56px;padding:12px 16px;border-radius:18px;background:var(--paper);color:var(--ink);font-weight:700;text-decoration:none;box-shadow:0 1px 0 rgba(30,58,49,.06),0 14px 30px -22px rgba(30,58,49,.45)}
.choice span{display:block;font-weight:400;color:var(--ink-3);font-size:15px}
.choice::after{content:"";flex:none;margin-left:auto;width:9px;height:9px;border-top:2.2px solid var(--forest);border-right:2.2px solid var(--forest);transform:rotate(45deg)}
.foot .choice{justify-content:center;margin-top:0;min-height:44px;padding:0;background:none;box-shadow:none;font-size:15px;font-weight:600;color:#2F5244;text-decoration:underline;text-underline-offset:3px}
.foot .choice::after{display:none}
.more{margin-top:18px}.more summary{display:flex;align-items:center;min-height:44px;cursor:pointer;font-weight:600;color:#2F5244}
.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.find{display:flex;gap:8px;margin-top:24px;margin-bottom:4px}
.find input{flex:1;min-width:0;min-height:52px;padding:0 16px;border:1.5px solid var(--line);border-radius:16px;background:var(--paper);color:var(--ink);font:400 17px/1.2 var(--body);-webkit-appearance:none;appearance:none}
.find input::placeholder{color:var(--ink-3)}
.find input:focus-visible{outline:3px solid var(--leaf);outline-offset:2px;border-color:var(--leaf)}
.find button{flex:none;min-height:52px;padding:0 18px;border:0;border-radius:16px;background:var(--forest);color:var(--cream);font:700 16px/1 var(--body);cursor:pointer}
.find button:focus-visible{outline:3px solid var(--leaf);outline-offset:3px}
.none{margin-top:16px;font-size:16px;line-height:1.5;color:var(--ink-2)}
main>.quiet{margin-top:14px}
@keyframes fall{0%{transform:translate3d(0,-90px,0) rotate(0deg)}50%{transform:translate3d(-18px,50vh,0) rotate(150deg)}100%{transform:translate3d(-8px,110vh,0) rotate(300deg)}}
@keyframes float{to{transform:translateY(-18px) rotate(14deg)}}
@keyframes grow{0%{transform:scale(.6) rotate(-14deg);opacity:0}60%{transform:scale(1.06) rotate(3deg);opacity:1}100%{transform:none;opacity:1}}
@keyframes ring{0%{transform:scale(.86);opacity:.7}100%{transform:scale(1.55);opacity:0}}
@keyframes dot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@media (prefers-color-scheme:dark){
:root{--cream:#14211C;--paper:#1B2B25;--line:#2E4038;--ink:#F2EDE3;--ink-2:#D3DBD5;--ink-3:#A9B5AD;--forest-deep:#F2EDE3;--leaf:#AEC8A4;--mark:#2F4A3C;--sage-soft:#24352E}
a{color:#C2D8B8}
.pill{color:#D3E4C8}
.btn{background:#AEC8A4;color:#14211C;box-shadow:none}
.btn:hover{background:#C2D8B8;color:#14211C}
.find button{background:#AEC8A4;color:#14211C}
.btn:focus-visible,.choice:focus-visible,.quiet:focus-visible{outline-color:#AEC8A4}
.quiet,.foot .choice{color:#C2D8B8}
.choice::after{border-color:#AEC8A4}
.typing span{background:#AEC8A4}
.calm .tile{background:#E7EEDF}
.ok .tile{background:#3E7A55;box-shadow:none}
.card,.choice{box-shadow:none;border:1px solid var(--line)}
.foot .choice{border:0}
}
@media (prefers-reduced-motion:reduce){.fall,.float,.icon,.ring,.typing span{animation:none}.ring{display:none}}
`;

const LEAF = '<path d="M4 36C4 18 16 6 36 4C36 22 24 34 4 36Z"';

/** The sprout logo: a rounded square (rx 26) for the brand mark, a circle (rx 50) for Stash's chat avatar. */
export function sprout(size: number, rx: 26 | 50 = 26): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="${rx}" fill="#2B4D3F"/>`
    + '<path d="M47 57C45 45 36 37 21 36C23 51 33 57 47 57Z" fill="#AEC8A4"/><path d="M52 53C52 36 62 25 79 24C79 42 68 52 52 53Z" fill="#F5EFE4"/>'
    + '<line x1="49.5" y1="54" x2="49.5" y2="80" stroke="#F5EFE4" stroke-width="7" stroke-linecap="round"/></svg>';
}

const stroke = (d: string, colour: string, size = 40, width = 2.3) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

/** The big icons above a page's heading. */
export const ICON = {
  check: stroke('<path d="M5 12.5 10 17.5 19 7"/>', '#F5EFE4', 40, 2.4),
  shield: stroke('<path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>', '#F5EFE4', 42, 2.2),
  broken: stroke('<path d="M9 15 15 9"/><path d="M11 6.5 12.5 5a4.2 4.2 0 0 1 6 6L17 12.5"/><path d="M13 17.5 11.5 19a4.2 4.2 0 0 1-6-6L7 11.5"/><path d="M4 4l2 2M20 20l-2-2"/>', '#8A4C18', 40, 2.2),
  clock: stroke('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', '#24453A', 40, 2.1),
  bank: stroke('<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>', '#24453A', 40, 2),
  card: stroke('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>', '#F5EFE4', 40, 2),
  face: stroke('<path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M3 17v2a2 2 0 0 0 2 2h2"/><path d="M9 9v1M15 9v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0"/>', '#24453A', 44, 1.8),
} as const;

/** The small icon inside a button. */
export const BTN_ICON = {
  chat: stroke('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12Z"/>', 'currentColor', 22, 2),
  face: stroke('<path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M3 17v2a2 2 0 0 0 2 2h2"/><path d="M9 9v1M15 9v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0"/>', 'currentColor', 22, 2),
} as const;

export type IconTone = 'ok' | 'warn' | 'calm';

/** The icon tile above the heading. 'ok' grows in with two rings; 'warn' (clay) and 'calm' (sage) sit still. */
export function iconTile(svg: string, tone: IconTone = 'ok'): string {
  const rings = tone === 'ok' ? '<div class="ring"></div><div class="ring r2"></div>' : '';
  return `<div class="icon ${tone}" aria-hidden="true">${rings}<div class="tile">${svg}</div></div>`;
}

/** The small label over the heading. */
export const pill = (text: string, tone: 'ok' | 'warn' = 'ok') => `<p class="pill${tone === 'warn' ? ' warn' : ''}">${text}</p>`;

/** A heading whose last words wear the sage highlight: heading('You’re', 'in.'). Both parts must already be escaped. */
export const heading = (lead: string, marked: string) => `<h1>${lead ? `${lead} ` : ''}<span class="mark">${marked}</span></h1>`;

/** Stash's chat row: the round sprout, "Stash", a status line, and (when typing) the three moving dots. `status` must be escaped. */
export function chatCard(status: string, typing = true): string {
  return `<div class="card">${sprout(40, 50)}<div class="who"><p class="name">Stash</p><p class="status">${status}</p></div>`
    + (typing ? '<div class="typing" role="img" aria-label="Stash is typing"><span></span><span></span><span></span></div>' : '') + '</div>';
}

/** A note card with the round sprout: "I've texted you a fresh link". `text` must be escaped. */
export const noteCard = (text: string) => `<div class="card">${sprout(36, 50)}<p>${text}</p></div>`;

const LEAVES = '<div class="leaves" aria-hidden="true">'
  + `<svg class="fall f1" viewBox="0 0 40 40">${LEAF} fill="#3E7A55"/></svg>`
  + `<svg class="fall f2" viewBox="0 0 40 40">${LEAF} fill="#2B4D3F"/></svg>`
  + `<svg class="float" viewBox="0 0 40 40">${LEAF} fill="#AEC8A4"/></svg></div>`;

const escTitle = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export interface ThemedPage {
  /** Plain text; escaped here. */
  title: string;
  /** The middle of the page (already-escaped HTML): icon, pill, h1, paragraphs, cards. */
  body: string;
  /** The buttons at the bottom (already-escaped HTML), or '' for none. */
  foot?: string;
  /** Extra <head> lines (already-escaped HTML). */
  head?: string;
  /** Extra tail after main, inside the column (e.g. a script tag on the Face ID page). */
  tail?: string;
}

/** One whole page in the Stash look. */
export function themedPage(p: ThemedPage): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#F5EFE4" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#14211C" media="(prefers-color-scheme: dark)">${p.head ?? ''}
<title>${escTitle(p.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${THEME_FONTS.replace(/&/g, '&amp;')}">
<style>${THEME_STYLE}</style></head>
<body>${LEAVES}
<div class="wrap">
<header class="brand">${sprout(34)}<span>Stash</span></header>
<main>${p.body}</main>${p.foot ? `\n<div class="foot">${p.foot}</div>` : ''}${p.tail ?? ''}
</div>
</body></html>`;
}
