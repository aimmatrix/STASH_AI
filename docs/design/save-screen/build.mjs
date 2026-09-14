// Generates the save-screen redesign artboards and canvas.json.
// Run: node build.mjs   then save the canvas with the design helper.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

/* ------------------------------------------------------------ tokens (constants/designTokens.ts) */
const CSS = `
  body { margin: 0; background: #0b1220; }
  a { color: #34d399; } a:hover { color: #10b981; }
  * { box-sizing: border-box; }
  .screen { width: 390px; height: 844px; background: #0b1220; color: #f2f0ea; font-family: Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif; display: flex; flex-direction: column; overflow: hidden; -webkit-font-smoothing: antialiased; }
  .safe { height: 20px; flex: 0 0 20px; }
  .header { height: 44px; flex: 0 0 44px; padding: 0 24px; display: flex; align-items: center; justify-content: space-between; }
  .content { flex: 1 1 auto; min-height: 0; padding: 20px 24px 16px; display: flex; flex-direction: column; gap: 24px; overflow: hidden; }
  .footer { flex: 0 0 auto; padding: 12px 24px 34px; display: flex; flex-direction: column; gap: 6px; }
  .h1 { font-size: 30px; line-height: 36px; font-weight: 700; letter-spacing: -0.5px; color: #f2f0ea; margin: 0; }
  .h1Large { font-size: 34px; line-height: 40px; font-weight: 700; letter-spacing: -0.5px; color: #f2f0ea; margin: 0; }
  .body16 { font-size: 15px; line-height: 22px; font-weight: 400; color: #8493a8; margin: 0; }
  .bodyStrong { font-size: 15px; line-height: 22px; font-weight: 600; color: #f2f0ea; margin: 0; }
  .label { font-size: 13px; line-height: 18px; font-weight: 500; color: #8493a8; margin: 0; }
  .labelPrimary { font-size: 13px; line-height: 18px; font-weight: 500; color: #f2f0ea; margin: 0; }
  .labelMuted { font-size: 13px; line-height: 18px; font-weight: 500; color: #7c8aa0; margin: 0; }
  .labelAccent { font-size: 13px; line-height: 18px; font-weight: 600; color: #34d399; margin: 0; }
  .labelAmber { font-size: 13px; line-height: 18px; font-weight: 500; color: #fbbf24; margin: 0; }
  .meta { font-size: 11px; line-height: 16px; font-weight: 500; color: #7c8aa0; margin: 0; }
  .mono { font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace; font-weight: 700; color: #f5f3ee; }
  .stack10 { display: flex; flex-direction: column; gap: 10px; }
  .stack14 { display: flex; flex-direction: column; gap: 14px; }
  .stack6 { display: flex; flex-direction: column; gap: 6px; }
  .rowBetween { display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; }
  .card { background: #121b2c; border: 1px solid rgba(148,163,184,0.10); border-radius: 20px; }
  .panel { background: #101b2a; border: 1px solid rgba(16,185,129,0.16); border-radius: 20px; }
  .btn { height: 52px; width: 100%; border-radius: 14px; border: 1px solid transparent; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 16px; line-height: 22px; font-weight: 600; }
  .btnPrimary { background: #10b981; color: #04140e; }
  .btnSecondary { background: rgba(16,185,129,0.07); border-color: rgba(16,185,129,0.20); color: #34d399; }
  .btnGrey { background: rgba(148,163,184,0.07); border-color: rgba(148,163,184,0.10); color: #f2f0ea; }
  .btnQuiet { background: transparent; height: 44px; color: #8493a8; font-weight: 500; }
  .btnOff { opacity: 0.45; }
  .iconBtn { width: 44px; height: 44px; border-radius: 22px; background: rgba(148,163,184,0.07); display: flex; align-items: center; justify-content: center; }
  .progress { display: flex; align-items: center; gap: 10px; }
  .bars { display: flex; gap: 4px; }
  .bar { width: 18px; height: 3px; border-radius: 2px; background: rgba(148,163,184,0.18); overflow: hidden; }
  .bar i { display: block; height: 100%; width: 100%; background: #10b981; transform-origin: left; animation: fill 420ms cubic-bezier(.2,.8,.2,1) both; }
  .field { height: 52px; border-radius: 14px; padding: 0 16px; background: #121b2c; border: 1px solid rgba(148,163,184,0.10); display: flex; align-items: center; gap: 10px; color: #f5f3ee; }
  .fieldMoney { height: 64px; padding: 0 18px; }
  .fieldFocus { border-color: rgba(16,185,129,0.6); animation: glow 1800ms ease-in-out infinite; }
  .chipRow { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { height: 40px; padding: 0 14px; border-radius: 14px; background: rgba(148,163,184,0.07); border: 1px solid rgba(148,163,184,0.10); display: flex; align-items: center; gap: 6px; font-size: 13px; line-height: 18px; font-weight: 500; color: #f2f0ea; }
  .chipOn { background: rgba(16,185,129,0.12); border-color: rgba(16,185,129,0.35); color: #34d399; animation: pop 260ms cubic-bezier(.2,.8,.2,1) 1; }
  .list { padding: 4px 16px; }
  .row { display: flex; align-items: center; gap: 12px; padding: 14px 0; border-top: 1px solid rgba(148,163,184,0.09); }
  .rowFirst { border-top: 0; }
  .rowFill { flex: 1 1 auto; min-width: 0; }
  .pill { height: 24px; padding: 0 10px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; line-height: 16px; font-weight: 600; letter-spacing: 0.3px; align-self: flex-start; }
  .pillGreen { background: rgba(16,185,129,0.12); color: #34d399; }
  .pillAmber { background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.30); color: #fbbf24; }
  .caret { display: inline-block; width: 2px; height: 30px; background: #34d399; margin-left: 2px; animation: blink 1s steps(1) infinite; vertical-align: middle; }
  /* timeline */
  .tl { display: flex; flex-direction: column; gap: 8px; }
  .tlRail { position: relative; height: 4px; border-radius: 2px; background: rgba(148,163,184,0.12); overflow: visible; }
  .tlFill { position: absolute; left: 0; top: 0; height: 100%; width: 100%; border-radius: 2px; background: rgba(16,185,129,0.35); transform-origin: left; animation: fill 700ms cubic-bezier(.2,.8,.2,1) 300ms both; }
  .tlToday { position: absolute; left: 0; top: -4px; width: 12px; height: 12px; border-radius: 6px; background: #10b981; }
  .tlEnd { position: absolute; right: 0; top: -4px; width: 12px; height: 12px; border-radius: 6px; background: #121b2c; border: 2px solid rgba(148,163,184,0.35); }
  .tick { position: absolute; top: -3px; width: 2px; height: 10px; border-radius: 1px; background: #f59e0b; animation: tick 240ms ease-out both; }
  /* motion */
  .rise { animation: rise 240ms ease-out both; }
  .d1 { animation-delay: 60ms; } .d2 { animation-delay: 120ms; } .d3 { animation-delay: 180ms; } .d4 { animation-delay: 240ms; } .d5 { animation-delay: 300ms; } .d6 { animation-delay: 360ms; } .d7 { animation-delay: 420ms; }
  @keyframes rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  @keyframes pop { 0% { transform: scale(1); } 50% { transform: scale(1.04); } 100% { transform: scale(1); } }
  @keyframes blink { 50% { opacity: 0; } }
  @keyframes glow { 0%,100% { border-color: rgba(16,185,129,0.45); } 50% { border-color: rgba(16,185,129,0.85); } }
  @keyframes tick { from { transform: scaleY(0); } to { transform: scaleY(1); } }
  @media (prefers-reduced-motion: reduce) { .rise, .bar i, .tlFill, .tick { animation: none; opacity: 1; transform: none; } .chipOn, .fieldFocus { animation: none; } }
`;

/* ------------------------------------ extra surfaces this screen needs (components/auth/AuthUI.tsx) */
const CSS2 = `
  .authField { height: 52px; border-radius: 14px; padding: 0 14px; background: #121b2c; border: 1px solid rgba(148,163,184,0.10); display: flex; align-items: center; gap: 10px; font-size: 15px; color: #7c8aa0; }
  .social { height: 48px; width: 100%; border-radius: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 16px; font-weight: 600; }
  .socialApple { background: #f5f3ee; color: #0b1220; }
  .socialGrey { background: rgba(148,163,184,0.07); border: 1px solid rgba(148,163,184,0.10); color: #f2f0ea; }
  .drawer { display: flex; flex-direction: column; gap: 14px; }
  .linkRow { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 44px; }
  .strike { color: #7c8aa0; }
  .before { border-color: rgba(239,68,68,0.30); }
  .after { border-color: rgba(16,185,129,0.30); }
`;

const I = {
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f2f0ea" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"></path></svg>',
  chevD: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8493a8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"></path></svg>',
  chevU: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"></path></svg>',
  giftOn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"></rect><path d="M12 8v13M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"></path><path d="M12 8H7.5a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8zM12 8h4.5a2.5 2.5 0 0 0 0-5C13 3 12 8 12 8z"></path></svg>',
  gift: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7c8aa0" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"></rect><path d="M12 8v13M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"></path><path d="M12 8H7.5a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8zM12 8h4.5a2.5 2.5 0 0 0 0-5C13 3 12 8 12 8z"></path></svg>',
  mail: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7c8aa0" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-10 7L2 7"></path></svg>',
  mailW: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f2f0ea" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-10 7L2 7"></path></svg>',
  apple: '<svg width="18" height="18" viewBox="0 0 24 24" fill="#0b1220"><path d="M16.7 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.6-1-2.6-3.8zM14.3 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.2-.6 2.8-1.4z"></path></svg>',
  google: '<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z"></path><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6C4.7 19.8 8.1 22 12 22z"></path><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1C2.4 8.8 2 10.4 2 12s.4 3.2 1.1 4.6L6.4 14z"></path><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 3 14.7 2 12 2 8.1 2 4.7 4.2 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z"></path></svg>',
};

function page(body, script = '') {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=JetBrains+Mono:wght@500;700&amp;display=swap">
  <style>${CSS}${CSS2}</style>
</helmet>
${body}
</x-dc>
${script}
</body>
</html>`;
}

/* The pieces every save-screen artboard shares, so a change to one cannot
   drift from the others. */
const planStrip = `
    <div class="panel rise" style="padding: 12px 16px; display: flex; align-items: center; gap: 12px;">
      <div class="rowFill"><p class="label">Your plan · not saved yet</p><div style="display: flex; align-items: baseline; gap: 6px;"><span class="mono" style="font-size: 22px; line-height: 28px;">£160</span><span class="label">/ week until 12 October</span></div></div>
      <p class="labelAccent">View</p>
    </div>`;

const heading = (sub) => `
    <div class="stack10">
      <h1 class="h1 rise d1">Keep your week in view.</h1>
      <p class="body16 rise d2">${sub}</p>
    </div>`;

const signIn = (d) => `
    <div class="stack10">
      <div class="social socialApple rise ${d[0]}">${I.apple}Continue with Apple</div>
      <div class="social socialGrey rise ${d[1]}">${I.google}Continue with Google</div>
      <div class="social socialGrey rise ${d[2]}">${I.mailW}Continue with email</div>
    </div>`;

const consent = (d) => `
    <p class="meta rise ${d}" style="text-align: center; padding: 0 8px;">By continuing you confirm you’re 13 or over and agree to the <a style="text-decoration: none;">Terms of Service</a> and <a style="text-decoration: none;">Privacy Policy</a>.</p>`;

const footerLinks = `
  <div class="footer">
    <p class="label rise d7" style="text-align: center;">Not 13 yet? <a style="font-weight: 600; text-decoration: none;">Read why you can’t sign up</a></p>
    <p class="label rise d7" style="text-align: center;">Already have an account? <a style="font-weight: 600; text-decoration: none;">Log in</a></p>
  </div>`;

const boards = [];

/* ---------------------------------------------------------------- Main */
boards.push(['Main', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content" style="gap: 20px;">
    ${planStrip}
    ${heading('Create an account to save your plan and update it as you go.')}
    <div class="linkRow rise d3" style="gap: 12px;">
      ${I.gift}
      <div class="rowFill"><p class="labelPrimary">Have a code?</p><p class="meta">From a friend, or a creator</p></div>
      ${I.chevD}
    </div>
    ${signIn(['d4', 'd5', 'd6'])}
    ${consent('d6')}
    <div class="btn btnQuiet rise d7">I’m under 13</div>
  </div>
  <div class="footer">
    <p class="label rise d7" style="text-align: center;">Already have an account? <a style="font-weight: 600; text-decoration: none;">Log in</a></p>
  </div>
</div>`)]);

/* -------------------------------------------------------- Codes opened */
boards.push(['CodesOpen', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content" style="gap: 20px;">
    ${planStrip}
    ${heading('Create an account to save your plan and update it as you go.')}
    <div class="linkRow" style="gap: 12px;">
      ${I.giftOn}
      <p class="labelAccent rowFill">Have a code?</p>
      ${I.chevU}
    </div>
    <div class="drawer rise" style="gap: 8px;">
      <p class="label">Your code</p>
      <div class="authField">${I.gift}<span>e.g. CREATOR01</span></div>
      <p class="meta">A friend’s invite code, or a creator code for a free month of Pro. We’ll work out which it is and keep it with your plan while you create your account.</p>
    </div>
    ${signIn(['d4', 'd5', 'd6'])}
    ${consent('d6')}
    <div class="btn btnQuiet">I’m under 13</div>
  </div>
</div>`)]);

/* ------------------------------------------------------------- Under 13 */
boards.push(['UnderAge', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content" style="gap: 20px;">
    ${planStrip}
    <div class="card rise d1" style="padding: 18px; display: flex; flex-direction: column; gap: 10px;">
      <p class="bodyStrong">Stash is for people aged 13 and over.</p>
      <p class="label">You can’t create an account yet. Your week stays on the previous screen for as long as you keep the app open.</p>
      <div class="btn btnGrey" style="margin-top: 4px;">Back to my week</div>
      <div class="btn btnQuiet">I’m 13 or over after all</div>
    </div>
  </div>
</div>`)]);

boards.push(['Current', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content" style="gap: 20px; overflow: hidden;">
    ${planStrip}
    <div class="stack10">
      <h1 class="h1">Keep your week in view.</h1>
      <p class="body16">Create an account to save your plan and update it as you go.</p>
    </div>
    <div class="panel" style="padding: 18px; display: flex; flex-direction: column; gap: 14px;">
      <p class="bodyStrong">Have a creator code?</p>
      <p class="label">Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.</p>
      <div class="stack6">
        <p class="label">Creator code (optional)</p>
        <div class="authField">${I.gift}<span>e.g. CREATOR01</span></div>
      </div>
      <p class="meta">Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.</p>
      <p class="meta">We’ll keep this code with your plan while you create your account.</p>
    </div>
    <p class="labelAccent">Have an invite code?</p>
    <div class="social socialApple">${I.apple}Continue with Apple</div>
    <div class="social socialGrey">${I.google}Continue with Google</div>
  </div>
</div>`)]);

/* ------------------------------------------------------------------ Notes */
const cut = [
  ['Two code asks became one', 'The screen asked "Have a creator code?" in a 5-part panel AND "Have an invite code?" as a link, 40px apart. One row now opens a drawer holding both. Neither code does anything until the account exists, so neither earns space before it.'],
  ['Four paragraphs became one', 'The creator panel carried an offer pitch, an eligibility disclaimer, a "does not start a subscription" line and a "we\'ll keep this code" line. The drawer states the offer and the store check in one sentence each; the rest belongs on the screen where redemption actually happens, after sign-up.'],
  ['Sign-in is above the fold', 'The panel pushed all three buttons past the bottom of a 390×844 screen. The one thing 100% of people are here to do now sits directly under the headline.'],
  ['The age line moved to the footer', '"I\'m under 13" sat between the buttons and the email form as a full-width quiet button, reading like a fourth sign-in option. It is a footer link beside "Log in" now, and still opens the same blocking card.'],
];
const risks = [
  ['One field, two kinds of code', 'Nothing can verify either code before an account exists, so the typed string is tried both ways after sign-up: the referral store takes it only if it matches the invite alphabet (6-16 chars, no 0/1/I/L/O), and whatever is left reaches the creator card, where the store is the only thing that can check it.'],
  ['Invite codes stay clear of the offer gate', 'A code the referral store claims is cleared from the creator field, so someone who typed a friend\'s invite never meets a creator offer gate they never asked for.'],
  ['The one real risk', 'A creator code that happens to fit the invite alphabet would be routed to referrals and never reach the store. Today\'s codes do not (JSMCC is 5 characters; CREATOR01 carries 0 and 1), but a future code like BRIGHT42 would. Worth checking against the real creator code list before more are issued.'],
];
boards.push(['Notes', page(`
<div style="width: 620px; min-height: 900px; background: #0b1220; color: #f2f0ea; font-family: Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif; padding: 32px; display: flex; flex-direction: column; gap: 22px; -webkit-font-smoothing: antialiased;">
  <div class="stack10">
    <h1 class="h1">What changed, and what it costs</h1>
    <p class="body16">The screen had one job — make an account so the plan survives — and four things competing for it.</p>
  </div>
  <div class="stack10">
    <p class="bodyStrong">Changes</p>
    <div class="card list">
      ${cut.map(([k, v], i) => `<div class="row ${i === 0 ? 'rowFirst' : ''}" style="align-items: flex-start;"><p class="labelAccent" style="width: 168px; flex: 0 0 168px; padding-top: 2px;">${k}</p><p class="label rowFill" style="color: #f2f0ea; font-weight: 400;">${v}</p></div>`).join('')}
    </div>
  </div>
  <div class="stack10">
    <p class="bodyStrong">How one field holds two kinds of code</p>
    <div class="card list">
      ${risks.map(([k, v], i) => `<div class="row ${i === 0 ? 'rowFirst' : ''}" style="align-items: flex-start;"><p class="labelAccent" style="width: 120px; flex: 0 0 120px; padding-top: 2px;">${k}</p><p class="label rowFill" style="color: #f2f0ea; font-weight: 400;">${v}</p></div>`).join('')}
    </div>
  </div>
  <div class="stack10">
    <p class="bodyStrong">Left alone on purpose</p>
    <p class="label">The signed-in creator card — the version with Check creator code, the live renewal terms and Start your free month — is untouched. All of that only renders once there is an account, and it is the part the store rules care about. Only the signed-out version, which does nothing but hold a string, is redesigned here.</p>
    <p class="label">Wording of the eligibility and renewal sentences is shortened, not reinterpreted. Worth a second read before it ships, since store promo copy is the kind of thing review looks at.</p>
  </div>
</div>`)]);

/* ------------------------------------------------------- write + manifest */
const W = 390, H = 844, GX = 470;
const titles = {
  Main: 'Shipped · one code row, closed',
  CodesOpen: 'Shipped · code drawer open',
  UnderAge: 'Under 13',
  Current: 'Before (clipped, as it was)',
  Notes: 'What changed, and what it costs',
};
const order = ['Main', 'CodesOpen', 'UnderAge'];
const artboards = [];
boards.forEach(([name, html]) => {
  writeFileSync(join(here, name + '.dc.html'), html);
});
order.forEach((name, i) => {
  artboards.push({ file: name + '.dc.html', title: titles[name], x: i * GX, y: 0, w: W, h: H });
});
artboards.push({ file: 'Current.dc.html', title: titles.Current, x: 0, y: H + 170, w: W, h: H });
artboards.push({ file: 'Notes.dc.html', title: titles.Notes, x: GX, y: H + 170, w: 620, h: 1000, print: 'flow' });

writeFileSync(join(here, 'canvas.json'), JSON.stringify({
  artboards,
  annotations: [
    { id: 'brief', x: 0, y: -160, w: 440, text: 'Save screen — the one the flow ends on. BUILT.\nTop row: the shipped screen, its open drawer, and the under-13 state.\nBottom row: what it replaced, beside the changes and what they cost.\nThe two alternate directions were dropped once Direction C was picked.' },
  ],
  launch: { view: 'canvas' },
}, null, 2));
console.log('wrote', artboards.length, 'artboards');
