// The page Plaid sends people back to after they approve a payment at their bank (GET /send/back, SEND_MONEY_ENABLED=1 only).
//
// Owner request (24 Nov 2026): it wears the stashai.co.uk look (cream, forest green, sage, the sprout logo, Bricolage Grotesque and
// DM Sans, falling leaves), not the plain link-page card. Design: claude.ai/artifact/67hnwoe7RqsRP2fGedG9QM.
//
// Rules it keeps (security run S5.3, test/sendMoneySecurity.spec.ts):
//  - The same page whatever is added to the address: it takes no token, reads no record and echoes nothing.
//  - No script at all. Its one <style> is allowed by its hash; no style="" attributes (the CSP would block them), so every rule is a class.
//  - The only outside things it loads are the two Google Fonts (sendBackPageHeaders in pageHeaders.ts). Without them it falls back to
//    the system fonts and still reads the same.
//  - It does not know whether the person texts on WhatsApp or iMessage, so it has no "open the chat" button.
//  - All motion is CSS and stops under prefers-reduced-motion. Follows the phone's dark setting (24 Nov 2026, like every themed page).

/** The fonts the page loads (stashai.co.uk uses the same two). */
export const SEND_BACK_FONTS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=DM+Sans:opsz,wght@9..40,400..700&display=swap';

export const SEND_BACK_STYLE = `
:root{--forest:#24453A;--forest-2:#2B4D3F;--forest-deep:#1B362D;--leaf:#3E7A55;--sage:#AEC8A4;--sage-soft:#E7EEDF;--mark:#D3E4C8;--cream:#F5EFE4;--paper:#FFFDF8;--ink:#1E3A31;--ink-2:#46594F;--ink-3:#5A6B62;--disp:'Bricolage Grotesque',ui-sans-serif,system-ui,sans-serif;--body:'DM Sans',ui-sans-serif,system-ui,-apple-system,sans-serif;--snap:cubic-bezier(.32,.72,0,1);--spring:cubic-bezier(.34,1.56,.64,1)}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100svh;background:var(--cream);color:var(--ink);font:400 17px/1.6 var(--body);-webkit-font-smoothing:antialiased;overflow-x:hidden}
h1,p{margin:0}
svg{display:block}
.leaves{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
.leaves svg{position:absolute}
.fall{top:0;animation:fall linear infinite}
.f1{left:70%;width:44px;animation-duration:15s;animation-delay:-1s;filter:blur(5px);opacity:.3}
.f2{left:86%;width:28px;animation-duration:19s;animation-delay:-9s;filter:blur(3px);opacity:.3}
.f3{left:6%;width:54px;animation-duration:23s;animation-delay:-14s;filter:blur(9px);opacity:.18}
.float{animation:float 7s ease-in-out infinite alternate}
.l1{right:8%;top:22%;width:40px}
.l2{left:5%;bottom:22%;width:26px;animation-duration:9s;animation-delay:-3s;opacity:.55}
.wrap{max-width:440px;min-height:100vh;min-height:100svh;margin:0 auto;padding:24px 24px 34px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:12px;font:800 25px/1 var(--disp);letter-spacing:-.03em}
main{flex:1;display:flex;flex-direction:column;justify-content:center;padding:40px 0}
.icon{position:relative;width:92px;height:92px;margin-bottom:30px;animation:grow .9s var(--spring) both}
.ring{position:absolute;inset:0;border-radius:30px;border:1.5px solid var(--sage);animation:ring 2.8s cubic-bezier(.22,1,.36,1) infinite}
.ring.r2{animation-delay:1.4s}
.tile{position:absolute;inset:0;border-radius:28px;background:var(--forest);box-shadow:0 24px 50px -24px rgba(30,58,49,.7);display:flex;align-items:center;justify-content:center}
.pill{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:var(--sage-soft);color:#2F5244;font-size:13px;font-weight:700;letter-spacing:.04em}
.pill::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--leaf)}
h1{margin-top:22px;font:800 clamp(48px,14vw,64px)/.98 var(--disp);letter-spacing:-.045em;color:var(--forest-deep)}
.mark{color:var(--leaf);background:linear-gradient(transparent 60%,var(--mark) 60%,var(--mark) 92%,transparent 92%);padding:0 .06em}
.lede{margin-top:18px;font-size:19px;line-height:1.55;color:var(--ink-2);max-width:30ch}
.card{margin-top:28px;padding:16px;border-radius:26px;background:var(--paper);box-shadow:0 1px 0 rgba(30,58,49,.06),0 24px 60px -30px rgba(30,58,49,.4);display:flex;align-items:center;gap:12px}
.who{flex:1;min-width:0}
.name{font:700 16px/1.3 var(--disp);letter-spacing:-.01em}
.status{font-size:14px;line-height:1.4;color:var(--ink-3)}
.typing{display:flex;gap:4px;padding:11px 13px;border-radius:16px 16px 16px 5px;background:var(--sage-soft)}
.typing span{width:6px;height:6px;border-radius:50%;background:var(--forest);animation:dot 1.3s ease-in-out infinite}
.typing span:nth-child(2){animation-delay:.18s}.typing span:nth-child(3){animation-delay:.36s}
.rise{animation:rise .7s var(--snap) both}
.d2{animation-delay:.1s}.d3{animation-delay:.2s}.d4{animation-delay:.3s}
.close{text-align:center;font-size:14px;color:var(--ink-3)}
@keyframes fall{0%{transform:translate3d(0,-90px,0) rotate(0deg)}25%{transform:translate3d(34px,25vh,0) rotate(70deg)}50%{transform:translate3d(-18px,50vh,0) rotate(150deg)}75%{transform:translate3d(26px,75vh,0) rotate(230deg)}100%{transform:translate3d(-8px,110vh,0) rotate(300deg)}}
@keyframes float{to{transform:translateY(-22px) rotate(14deg)}}
@keyframes grow{0%{transform:scale(.6) rotate(-14deg);opacity:0}60%{transform:scale(1.06) rotate(3deg);opacity:1}100%{transform:none;opacity:1}}
@keyframes ring{0%{transform:scale(.86);opacity:.7}100%{transform:scale(1.55);opacity:0}}
@keyframes dot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (prefers-color-scheme:dark){:root{--cream:#14211C;--paper:#1B2B25;--ink:#F2EDE3;--ink-2:#D3DBD5;--ink-3:#A9B5AD;--forest-deep:#F2EDE3;--leaf:#AEC8A4;--mark:#2F4A3C;--sage-soft:#24352E}.pill{color:#D3E4C8}.typing span{background:#AEC8A4}.card{box-shadow:none;border:1px solid #2E4038}.tile{background:#3E7A55;box-shadow:none}}
@media (prefers-reduced-motion:reduce){.fall,.float,.icon,.ring,.typing span,.rise{animation:none}.ring{display:none}}
`;

const LEAF = '<path d="M4 36C4 18 16 6 36 4C36 22 24 34 4 36Z"';
const SPROUT = (rx: number) => `<rect width="100" height="100" rx="${rx}" fill="#2B4D3F"/><path d="M47 57C45 45 36 37 21 36C23 51 33 57 47 57Z" fill="#AEC8A4"/>`
  + '<path d="M52 53C52 36 62 25 79 24C79 42 68 52 52 53Z" fill="#F5EFE4"/><line x1="49.5" y1="54" x2="49.5" y2="80" stroke="#F5EFE4" stroke-width="7" stroke-linecap="round"/>';

/** The whole page. The same text every time (nothing from the request goes in). */
export function sendBackPage(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#F5EFE4" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#14211C" media="(prefers-color-scheme: dark)">
<title>Back to Stash</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${SEND_BACK_FONTS.replace(/&/g, '&amp;')}">
<style>${SEND_BACK_STYLE}</style></head>
<body>
<div class="leaves" aria-hidden="true">
<svg class="fall f1" viewBox="0 0 40 40">${LEAF} fill="#3E7A55"/></svg>
<svg class="fall f2" viewBox="0 0 40 40">${LEAF} fill="#8FB386"/></svg>
<svg class="fall f3" viewBox="0 0 40 40">${LEAF} fill="#2B4D3F"/></svg>
<svg class="float l1" viewBox="0 0 40 40">${LEAF} fill="#AEC8A4"/></svg>
<svg class="float l2" viewBox="0 0 40 40">${LEAF} fill="#3E7A55"/></svg>
</div>
<div class="wrap">
<div class="brand"><svg width="40" height="40" viewBox="0 0 100 100" aria-hidden="true">${SPROUT(26)}</svg><span>Stash</span></div>
<main>
<div class="icon" aria-hidden="true"><div class="ring"></div><div class="ring r2"></div>
<div class="tile"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#F5EFE4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></div></div>
<p class="pill rise d2">Over to your bank</p>
<h1 class="rise d2">Back to <span class="mark">Stash.</span></h1>
<p class="lede rise d3">Head back to your chat with Stash. I'll tell you there when your bank says how the payment went.</p>
<div class="card rise d4"><svg width="40" height="40" viewBox="0 0 100 100" aria-hidden="true">${SPROUT(50)}</svg>
<div class="who"><p class="name">Stash</p><p class="status">Waiting on your bank</p></div>
<div class="typing" role="img" aria-label="Stash is waiting to message you"><span></span><span></span><span></span></div></div>
</main>
<p class="close">You can close this page.</p>
</div>
</body></html>`;
}
