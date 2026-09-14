// Generates the onboarding v2 artboards (simplified pass + motion) and canvas.json.
// Run: node build.mjs   then seed with the design helper.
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

/* ------------------------------------------------------------ icons (lucide, 20px stroke 2) */
const I = {
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f2f0ea" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"></path></svg>',
  down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f2f0ea" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"></path></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"></path></svg>',
  checkDark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#04140e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"></path></svg>',
  cal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></svg>',
  plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5v14"></path></svg>',
  file: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8493a8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path></svg>',
  home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8493a8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"></path></svg>',
  phone: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8493a8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2"></rect><path d="M12 18h.01"></path></svg>',
  apple: '<svg width="18" height="18" viewBox="0 0 24 24" fill="#f2f0ea"><path d="M16.7 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.6-1-2.6-3.8zM14.3 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.2-.6 2.8-1.4z"></path></svg>',
  google: '<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z"></path><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6C4.7 19.8 8.1 22 12 22z"></path><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1C2.4 8.8 2 10.4 2 12s.4 3.2 1.1 4.6L6.4 14z"></path><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 3 14.7 2 12 2 8.1 2 4.7 4.2 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z"></path></svg>',
  mail: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f2f0ea" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-10 7L2 7"></path></svg>',
};

function stepHeader(n) {
  const bars = [1,2,3].map(i => `<div class="bar">${i <= n ? `<i style="animation-delay:${(i-1)*90}ms"></i>` : ''}</div>`).join('');
  return `<div class="header"><div class="iconBtn">${I.back}</div><div class="progress"><p class="labelMuted">${n} of 3</p><div class="bars">${bars}</div></div></div>`;
}
function timeline(ticks, endLabel) {
  const t = ticks.map(x => `<span class="tick" style="left:${x}%;animation-delay:${600 + ticks.indexOf(x)*80}ms"></span>`).join('');
  return `<div class="tl"><div class="tlRail"><div class="tlFill"></div><span class="tlToday"></span>${t}<span class="tlEnd"></span></div><div class="rowBetween"><p class="label">Today</p><p class="labelAccent">${endLabel}</p></div></div>`;
}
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
  <style>${CSS}</style>
</helmet>
${body}
</x-dc>
${script}
</body>
</html>`;
}

const boards = [];

/* 1 Welcome — three equal choices (was primary/secondary/grey: false hierarchy) */
boards.push(['Welcome', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><span></span><div class="chip" style="height: 32px; padding: 0 12px; gap: 6px;"><span class="labelPrimary">EN · £</span>${I.down}</div></div>
  <div class="content">
    <div class="stack10">
      <h1 class="h1Large rise">What would you like help with?</h1>
      <p class="body16 rise d1">Pick one. We’ll build your first plan around it.</p>
    </div>
    <div class="stack10">
      <div class="btn btnSecondary rise d2" style="justify-content: space-between; padding: 0 16px;"><span>Make my money last</span>${I.check}</div>
      <div class="btn btnGrey rise d3">Keep some money aside</div>
      <div class="btn btnGrey rise d4">Feel in control</div>
    </div>
  </div>
  <div class="footer">
    <p class="label rise d5" style="text-align: center;">Your plan first. An account later.</p>
    <p class="label rise d5" style="text-align: center;">Already have an account? <a style="font-weight: 600; text-decoration: none;">Log in</a></p>
  </div>
</div>`)]);

/* 2 Money today — one field on screen; the budget question appears after a number is typed */
boards.push(['MoneyToday', page(`
<div class="screen">
  <div class="safe"></div>
  ${stepHeader(1)}
  <div class="content">
    <div class="stack10">
      <h1 class="h1 rise">Let’s make your money last.</h1>
      <p class="body16 rise d1">Start with what you have right now.</p>
    </div>
    <div class="stack6 rise d2">
      <p class="label">Money available today</p>
      <div class="field fieldMoney fieldFocus"><span class="mono" style="font-size: 22px; line-height: 28px; color: #8493a8;">£</span><span class="mono" style="font-size: 30px; line-height: 36px;">640</span><span class="caret"></span></div>
      <p class="labelAccent" style="padding-top: 4px;">Help me add it up</p>
    </div>
    <div class="stack14 rise d4">
      <p class="bodyStrong">Do you already have a budget?</p>
      <div class="chipRow">
        <div class="chip chipOn">${I.check}Help me create one</div>
        <div class="chip">Use it all</div>
        <div class="chip">Set my own amount</div>
      </div>
    </div>
  </div>
  <div class="footer">
    <div class="btn btnPrimary rise d5">Continue</div>
  </div>
</div>`)]);

/* 3 Date — date panel + slider; the explanatory meta line is gone, the weekly figure IS the explanation */
boards.push(['DateToReach', page(`
<div class="screen">
  <div class="safe"></div>
  ${stepHeader(2)}
  <div class="content">
    <div class="stack10">
      <h1 class="h1 rise">How long should it last?</h1>
      <p class="body16 rise d1">Until your next money arrives, or a date you’re aiming for.</p>
    </div>
    <div class="panel rise d2" style="padding: 16px 18px; display: flex; align-items: center; gap: 14px;">
      ${I.cal}
      <div class="rowFill stack6" style="gap: 2px;">
        <p class="label">Next money in</p>
        <p class="mono" style="font-size: 22px; line-height: 28px;">4 weeks</p>
        <p class="meta">Sunday 11 October</p>
      </div>
      <p class="labelAccent">Change</p>
    </div>
    <div class="stack14 rise d3">
      <div class="rowBetween"><p class="bodyStrong">Each week before bills</p><p class="mono" style="font-size: 22px; line-height: 28px; color: #34d399;">£160</p></div>
      <div style="position: relative; height: 28px; display: flex; align-items: center;">
        <div style="position: absolute; left: 0; right: 0; height: 4px; border-radius: 2px; background: rgba(148,163,184,0.18);"></div>
        <div style="position: absolute; left: 0; width: 38%; height: 4px; border-radius: 2px; background: #10b981;"></div>
        <div style="position: absolute; left: calc(38% - 14px); width: 28px; height: 28px; border-radius: 14px; background: #f5f3ee;"></div>
      </div>
      <div class="rowBetween"><p class="labelMuted">1 week</p><p class="labelMuted">12 weeks</p></div>
    </div>
    <div class="btn btnQuiet rise d4" style="justify-content: space-between; padding: 0 4px;"><span>I’m not sure</span><span class="labelMuted">Plan for 4 weeks</span></div>
  </div>
  <div class="footer">
    <div class="btn btnPrimary rise d5">Continue</div>
  </div>
</div>`)]);

/* 4 Payments — one list card, one statement row, one timeline */
boards.push(['Payments', page(`
<div class="screen">
  <div class="safe"></div>
  ${stepHeader(3)}
  <div class="content">
    <div class="stack10">
      <h1 class="h1 rise">What needs paying before then?</h1>
      <p class="body16 rise d1">Rent, bills or subscriptions due by 11 October.</p>
    </div>
    <div class="card list rise d2">
      <div class="row rowFirst">${I.home}<div class="rowFill"><p class="labelPrimary">Rent</p><p class="meta">1 Oct</p></div><span class="mono" style="font-size: 18px; line-height: 22px;">£420</span></div>
      <div class="row">${I.phone}<div class="rowFill"><p class="labelPrimary">Phone <span class="pill pillGreen" style="height: 20px; font-size: 10px; padding: 0 7px; margin-left: 6px;">STATEMENT</span></p><p class="meta">28 Sep</p></div><span class="mono" style="font-size: 18px; line-height: 22px;">£18</span></div>
      <div class="row" style="gap: 8px;">${I.plus}<p class="labelAccent">Add a payment</p></div>
    </div>
    <div class="card rise d3" style="padding: 14px 16px; display: flex; align-items: center; gap: 12px;">
      ${I.file}
      <div class="rowFill"><p class="labelPrimary">Let a statement do it</p><p class="meta">Up to 3 files · about a minute</p></div>
      <p class="labelAccent">Upload</p>
    </div>
    <div class="rise d4">${timeline([12, 58], '11 Oct')}</div>
  </div>
  <div class="footer">
    <div class="btn btnPrimary rise d5">Build my budget</div>
    <div class="btn btnQuiet rise d6">Nothing due before then</div>
  </div>
</div>`)]);

/* 5 Build budget (only after "Help me create one") */
const cats = [['Food', 60], ['Travel', 25], ['Going out', 40], ['Everything else', 35]];
boards.push(['BuildBudget', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content">
    <div class="stack10">
      <h1 class="h1 rise">Here’s a budget to start with.</h1>
      <p class="body16 rise d1">For today to 11 October. Change anything to make it yours.</p>
    </div>
    <div class="card list rise d2">
      <div class="row rowFirst"><div class="rowFill"><p class="labelPrimary">Bills</p><p class="meta">Rent, Phone</p></div><span class="mono" style="font-size: 18px; line-height: 22px;">£438</span></div>
      <div class="row"><div class="rowFill"><p class="labelPrimary">Kept aside</p><p class="meta">Optional</p></div><span class="mono" style="font-size: 18px; line-height: 22px; color: #8493a8;">£0</span></div>
    </div>
    <div class="stack6">
      <p class="label rise d3">Each week</p>
      <div class="card list">
        ${cats.map(([n, v], i) => `<div class="row ${i === 0 ? 'rowFirst' : ''} rise d${i + 3}"><div class="rowFill"><p class="labelPrimary">${n}</p></div><div class="field" style="height: 40px; width: 104px; padding: 0 12px; justify-content: flex-end;"><span class="mono" style="font-size: 17px; line-height: 22px;">£${v}</span></div></div>`).join('')}
      </div>
    </div>
  </div>
  <div class="footer">
    <div class="btn btnPrimary rise d7">Use this budget</div>
  </div>
</div>`)]);

/* 6 Reveal — the number counts up, the timeline draws in, the breakdown rises after */
boards.push(['Reveal', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content">
    <h1 class="h1 rise">Here’s your week.</h1>
    <div class="panel rise d1" style="padding: 22px 20px; display: flex; flex-direction: column; gap: 14px;">
      <div style="display: flex; align-items: baseline; gap: 8px;"><span class="mono" style="font-size: 52px; line-height: 58px;">£{{hero}}</span><span class="label" style="font-size: 15px;">/ week</span></div>
      <div class="stack6" style="gap: 2px;"><p class="bodyStrong">Estimated weekly spending money</p><p class="label">Until 11 October · 4 weeks</p></div>
      ${timeline([12, 58], '11 Oct')}
    </div>
    <div class="card list rise d4">
      <div class="row rowFirst"><p class="label rowFill">Your money</p><span class="mono" style="font-size: 17px; line-height: 22px;">£640</span></div>
      <div class="row"><p class="label rowFill">Upcoming payments</p><span class="mono" style="font-size: 17px; line-height: 22px;">−£438</span></div>
      <div class="row"><p class="labelPrimary rowFill">Left for 4 weeks</p><span class="mono" style="font-size: 17px; line-height: 22px; color: #34d399;">£202</span></div>
    </div>
  </div>
  <div class="footer">
    <div class="btn btnPrimary rise d5">Save my plan</div>
    <div class="btn btnQuiet rise d6">Edit my answers</div>
  </div>
</div>`, `<script data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
  constructor(props) { super(props); this.state = { n: 0 }; }
  componentDidMount() {
    const target = 50, start = performance.now(), dur = 900;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { this.setState({ n: target }); return; }
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      this.setState({ n: Math.round(target * e) });
      if (k < 1) requestAnimationFrame(step);
    };
    setTimeout(() => requestAnimationFrame(step), 200);
  }
  renderVals() { return { hero: String(this.state.n) }; }
}
</script>`)]);

/* 7 Save — summary strip + three sign-in choices; age + terms are one line of consent */
boards.push(['SavePlan', page(`
<div class="screen">
  <div class="safe"></div>
  <div class="header"><div class="iconBtn">${I.back}</div><span></span></div>
  <div class="content">
    <div class="panel rise" style="padding: 12px 16px; display: flex; align-items: center; gap: 12px;">
      <div class="rowFill"><p class="label">Your plan · not saved yet</p><div style="display: flex; align-items: baseline; gap: 6px;"><span class="mono" style="font-size: 22px; line-height: 28px;">£50</span><span class="label">/ week until 11 Oct</span></div></div>
      <p class="labelAccent">View</p>
    </div>
    <div class="stack10">
      <h1 class="h1 rise d1">Keep your week in view.</h1>
      <p class="body16 rise d2">Create an account so your plan is saved and updates as you go.</p>
    </div>
    <div class="stack10">
      <div class="btn btnGrey rise d3" style="height: 48px;">${I.apple}Continue with Apple</div>
      <div class="btn btnGrey rise d4" style="height: 48px;">${I.google}Continue with Google</div>
      <div class="btn btnGrey rise d5" style="height: 48px;">${I.mail}Continue with email</div>
    </div>
    <p class="meta rise d6" style="text-align: center; padding: 0 12px;">By continuing you confirm you’re 13 or over and agree to the <a style="text-decoration: none;">Terms</a> and <a style="text-decoration: none;">Privacy Policy</a>.</p>
  </div>
  <div class="footer">
    <p class="label rise d7" style="text-align: center;">Already have an account? <a style="font-weight: 600; text-decoration: none;">Log in</a></p>
  </div>
</div>`)]);

/* Motion spec — a single reference board */
const motion = [
  ['Screen enter', 'Every block rises 10px → 0 and fades in over 240ms ease-out, staggered 60ms in reading order. Already exists on Reveal (Rise); extend to all screens via the same component.'],
  ['Step bars', 'The bar for the current step fills left → right over 420ms on enter. Bars for earlier steps are already full.'],
  ['Money field', 'Focus = border colour only (no shadow — iOS keyboard bug). While focused the emerald border breathes between 0.45 and 0.85 alpha over 1.8s.'],
  ['Budget question', 'Hidden until the balance parses; then rises in below the field with the same 240ms rise.'],
  ['Chips', 'On select: scale 1 → 1.04 → 1 over 260ms; fill and border switch at the start.'],
  ['Weekly figure (Date)', 'Value re-renders as the slider moves; no tween needed, the slider is the animation.'],
  ['Timeline', 'Rail fills left → right over 700ms starting 300ms after enter; each amber tick scales up over 240ms, staggered 80ms, after the rail.'],
  ['Reveal number', 'Counts 0 → value over 900ms with cubic ease-out, starting 200ms after enter. Timeline and breakdown follow.'],
  ['Reduce Motion', 'All of the above collapse to instant final state (the flow already reads useReducedMotion).'],
];
boards.push(['Motion', page(`
<div style="width: 560px; min-height: 844px; background: #0b1220; color: #f2f0ea; font-family: Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif; padding: 32px; display: flex; flex-direction: column; gap: 20px; -webkit-font-smoothing: antialiased;">
  <div class="stack10"><h1 class="h1">Motion spec</h1><p class="body16">Nine rules. Anything not listed here does not animate.</p></div>
  <div class="card list">
    ${motion.map(([k, v], i) => `<div class="row ${i === 0 ? 'rowFirst' : ''}" style="align-items: flex-start;"><p class="labelAccent" style="width: 132px; flex: 0 0 132px; padding-top: 2px;">${k}</p><p class="label rowFill" style="color: #f2f0ea; font-weight: 400;">${v}</p></div>`).join('')}
  </div>
  <div class="stack10"><p class="bodyStrong">What was removed, and why</p>
    <p class="label">Welcome: the three choices are now equal (grey rows with a check on the picked one) instead of primary / secondary / grey, which implied a ranking that isn’t there.</p>
    <p class="label">Money today: the timeline is gone from this screen (it returns on Payments and Reveal) and the budget question waits until a number is typed.</p>
    <p class="label">Date: the “your date and weekly amount update as you slide” hint is gone. If it needs explaining it failed — the live weekly figure is the explanation.</p>
    <p class="label">Payments: statement upload is one row, not a panel. “I’ll add these later” folds into “Nothing due before then”.</p>
    <p class="label">Save: age gate, terms checkbox and invite code become one consent line and three sign-in buttons. The email form opens on tap, not inline. Invite code moves to Profile after sign-up.</p>
  </div>
</div>`)]);

/* write files + canvas.json */
const W = 390, H = 844, GX = 470;
const titles = { Welcome: '1 · Welcome', MoneyToday: '2 · Money today (1 of 3)', DateToReach: '3 · How long (2 of 3)', Payments: '4 · Payments (3 of 3)', BuildBudget: '5 · Build budget (only if asked)', Reveal: '6 · Your week', SavePlan: '7 · Save the plan', Motion: 'Motion spec + what was cut' };
const artboards = [];
boards.forEach(([name, html], i) => {
  const file = (name === 'Welcome' ? 'Main' : name) + '.dc.html';
  writeFileSync(join(here, file), html);
  if (name === 'Motion') artboards.push({ file, title: titles[name], x: 0, y: H + 160, w: 560, h: 980, print: 'flow' });
  else artboards.push({ file, title: titles[name], x: i * GX, y: 0, w: W, h: H, is_interactive: name === 'Reveal' });
});
const canvas = {
  artboards,
  annotations: [
    { id: 'brief', x: 0, y: -260, w: 420, text: 'Onboarding v2 — same seven steps, fewer things on each screen, one reveal per screen.\nDark-only, tokens from constants/designTokens.ts. Numbers are sample values.' },
  ],
  launch: { view: 'canvas' },
};
writeFileSync(join(here, 'canvas.json'), JSON.stringify(canvas, null, 2));
console.log('wrote', artboards.length, 'artboards');
