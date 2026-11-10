// Stash Assistant prototype: simulator + control panel (/chat?user=ID).
// Phone thread, scenario buttons, and an "under the hood" view of what Stash worked out.
// All text from the server is rendered through DOM text nodes (never innerHTML).
// Money arrives as integer pence and is formatted here.

const $ = (id) => document.getElementById(id);

const params = new URLSearchParams(window.location.search);
const userId = params.get('user');
const enc = userId ? encodeURIComponent(userId) : '';

// ===================================================================
// Formatting
// ===================================================================

const LONDON = 'Europe/London';
const GROUPED = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: LONDON, year: 'numeric', weekday: 'short', day: 'numeric', month: 'short',
  hour: '2-digit', minute: '2-digit', hour12: false,
});

/** Whole pounds from £10 ('£260'), pence below ('£4.50'). Negative gets a leading minus. */
function money(p) {
  if (typeof p !== 'number' || Number.isNaN(p)) return '—';
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(Math.round(p));
  if (abs >= 1000) return `${sign}£${GROUPED.format(Math.round(abs / 100))}`;
  if (abs % 100 === 0) return `${sign}£${abs / 100}`;
  return `${sign}£${(abs / 100).toFixed(2)}`;
}

function londonParts(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const o = {};
  for (const p of PARTS.formatToParts(d)) o[p.type] = p.value;
  if (o.hour === '24') o.hour = '00';
  return o;
}

function fmtTime(iso) {
  const p = londonParts(iso);
  return p ? `${p.hour}:${p.minute}` : '';
}

function fmtDayOfIso(iso) {
  const p = londonParts(iso);
  return p ? `${p.weekday} ${p.day} ${p.month}` : '';
}

function dayKey(iso) {
  const p = londonParts(iso);
  return p ? `${p.year}-${p.month}-${p.day}` : '';
}

/** 'YYYY-MM-DD' -> 'Mon 9 Nov'. */
function fmtDay(isoDay) {
  return isoDay ? fmtDayOfIso(`${isoDay}T12:00:00Z`) : '—';
}

function fmtDayTime(iso) {
  const p = londonParts(iso);
  return p ? `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute}` : '—';
}

const words = (s) => String(s == null ? '' : s).replace(/_/g, ' ');
const perWeek = (p) => `${money(p)} a week`;

// ===================================================================
// DOM helpers (text only, so nothing can inject markup)
// ===================================================================

function h(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid); // strings become text nodes
  }
  return node;
}

/** Message text -> nodes: *bold* becomes <strong>, newlines become <br>. Escaping is by construction. */
function richText(text) {
  const frag = document.createDocumentFragment();
  String(text == null ? '' : text).split('\n').forEach((line, i) => {
    if (i > 0) frag.append(document.createElement('br'));
    const re = /\*([^*\n]+)\*/g;
    let last = 0;
    let m;
    while ((m = re.exec(line)) !== null) {
      if (m.index > last) frag.append(document.createTextNode(line.slice(last, m.index)));
      frag.append(h('strong', null, m[1]));
      last = m.index + m[0].length;
    }
    if (last < line.length) frag.append(document.createTextNode(line.slice(last)));
  });
  return frag;
}

class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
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
    throw new ApiError("Can't reach the server. Check it is running.", 0);
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    throw new ApiError((data && typeof data.error === 'string' && data.error) || 'Something went wrong. Try again.', res.status);
  }
  return data;
}

function setLine(node, message) {
  node.textContent = message || '';
  node.hidden = !message;
}

// ===================================================================
// State
// ===================================================================

const els = {
  app: $('app'), empty: $('empty'), emptyText: $('empty-text'),
  whoName: $('who-name'), reconnect: $('reconnect'),
  thread: $('thread'), composer: $('composer'), message: $('message'), messageLabel: $('message-label'),
  send: $('send'), sendError: $('send-error'),
  clockTime: $('clock-time'), clockQuiet: $('clock-quiet'),
  userPick: $('user-pick'), waToggle: $('wa-toggle'), waStatus: $('wa-status'),
  imToggle: $('im-toggle'), imStatus: $('im-status'),
  scenarios: $('scenarios'), scenarioError: $('scenario-error'),
  hood: $('hood'),
};

let view = null;       // UserView
let clock = null;      // { now, today, quiet }
let running = null;    // scenario id currently running
let es = null;         // EventSource

// ===================================================================
// Empty / error page states
// ===================================================================

function showEmpty(message) {
  els.app.hidden = true;
  els.empty.hidden = false;
  els.emptyText.textContent = message || 'No one here yet.';
  if (es) { es.close(); es = null; }
  document.title = 'Stash: simulator';
}

function showApp() {
  els.empty.hidden = true;
  els.app.hidden = false;
}

// ===================================================================
// Phone thread
// ===================================================================

const items = [];            // ThreadItem[] in order
const nodes = new Map();     // id -> row element
let lastDay = '';
let chipsNode = null;

function resetThread() {
  items.length = 0;
  nodes.clear();
  lastDay = '';
  chipsNode = null;
  els.thread.replaceChildren();
  showThreadEmptyNote();
}

function showThreadEmptyNote() {
  if (items.length === 0 && !els.thread.querySelector('.thread-empty')) {
    els.thread.append(h('p', { class: 'thread-empty' }, 'No messages yet. Tap Welcome to start.'));
  }
}

function tickFor(item) {
  const d = item.delivery;
  if (d && d.status === 'sending') {
    const why = 'Sending now';
    return h('span', { class: 'tick grey', title: why }, '…', h('span', { class: 'sr-only' }, why));
  }
  if (d && d.status === 'unverified') {
    const why = 'Not sent: this number has not texted Stash first';
    return h('span', { class: 'tick grey', title: why }, '…', h('span', { class: 'sr-only' }, why));
  }
  if (d && (d.channel === 'imessage' || d.channel === 'whatsapp') && d.status === 'held') {
    const why = `Waiting for them to text Stash on ${d.channel === 'imessage' ? 'iMessage' : 'WhatsApp'}`;
    return h('span', { class: 'tick grey', title: why }, '…', h('span', { class: 'sr-only' }, why));
  }
  if (d && d.channel === 'imessage' && d.status === 'queued') {
    const why = 'Queued: first iMessages go out a couple of minutes apart';
    return h('span', { class: 'tick grey', title: why }, '…', h('span', { class: 'sr-only' }, why));
  }
  if (d && d.channel === 'imessage' && d.ok) {
    return h('span', { class: 'tick blue', title: 'Delivered to iMessage' }, '✓✓', h('span', { class: 'sr-only' }, 'Delivered to iMessage'));
  }
  if (d && d.channel === 'imessage' && !d.ok) {
    const why = d.error ? `iMessage didn't deliver this: ${d.error}` : "iMessage didn't deliver this.";
    return h('span', { class: 'tick fail', title: why }, '!', h('span', { class: 'sr-only' }, why));
  }
  if (d && d.channel === 'whatsapp' && d.ok) {
    return h('span', { class: 'tick blue', title: 'Delivered to WhatsApp' }, '✓✓', h('span', { class: 'sr-only' }, 'Delivered to WhatsApp'));
  }
  if (d && d.channel === 'whatsapp' && !d.ok) {
    const why = d.error ? `WhatsApp didn't deliver this: ${d.error}` : "WhatsApp didn't deliver this.";
    return h('span', { class: 'tick fail', title: why }, '!', h('span', { class: 'sr-only' }, why));
  }
  return h('span', { class: 'tick grey', title: 'Shown here only' }, '✓', h('span', { class: 'sr-only' }, 'Shown here only'));
}

function buildRow(item) {
  const mine = item.from === 'user';
  const titleBits = [];
  if (item.kind) titleBits.push(words(item.kind));
  if (item.channel) titleBits.push(`via ${item.channel}`);
  const meta = h('div', { class: 'bubble-meta' },
    h('span', { title: titleBits.join(' · ') || null }, fmtTime(item.at)),
    mine ? null : tickFor(item));
  const bubble = h('div', { class: 'bubble' }, h('div', { class: 'bubble-text' }, richText(item.text)), meta);
  return h('div', { class: `row ${mine ? 'out' : 'in'}`, 'data-id': item.id }, bubble);
}

function nearBottom() {
  const t = els.thread;
  return t.scrollHeight - t.scrollTop - t.clientHeight < 220;
}

function scrollToEnd() {
  els.thread.scrollTop = els.thread.scrollHeight;
}

/** Numbered options ('1 Yes' lines, counting up from 1) in a Stash message. */
function parseOptions(text) {
  const out = [];
  let expect = 1;
  for (const raw of String(text || '').split('\n')) {
    const m = /^\s*(\d{1,2})\s+(\S.*)$/.exec(raw);
    if (m && Number(m[1]) === expect) {
      out.push({ key: m[1], label: m[2].trim() });
      expect += 1;
    }
  }
  return out.length >= 2 ? out : [];
}

/** Quick-reply chips sit under the newest message, and only while it is the last thing in the thread. */
function refreshChips() {
  if (chipsNode) { chipsNode.remove(); chipsNode = null; }
  const last = items[items.length - 1];
  if (!last || last.from !== 'stash') return;
  const opts = parseOptions(last.text);
  const row = nodes.get(last.id);
  if (!opts.length || !row) return;
  chipsNode = h('div', { class: 'chips', role: 'group', 'aria-label': 'Quick replies' },
    opts.map((o) => h('button', {
      type: 'button',
      class: 'chip-reply',
      onclick: (ev) => {
        const group = ev.currentTarget.parentElement;
        group.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        sendText(o.key).then((ok) => {
          if (!ok) group.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        });
      },
    }, `${o.key} ${o.label}`)));
  row.append(chipsNode);
}

function addItem(item) {
  if (!item || !item.id) return;
  const wasNear = nearBottom();
  const existing = nodes.get(item.id);

  if (existing) {
    const i = items.findIndex((x) => x.id === item.id);
    if (i >= 0) items[i] = item;
    const fresh = buildRow(item);
    existing.replaceWith(fresh);
    nodes.set(item.id, fresh);
  } else {
    const note = els.thread.querySelector('.thread-empty');
    if (note) note.remove();
    const key = dayKey(item.at);
    if (key && key !== lastDay) {
      els.thread.append(h('div', { class: 'day' }, fmtDayOfIso(item.at)));
      lastDay = key;
    }
    const row = buildRow(item);
    els.thread.append(row);
    nodes.set(item.id, row);
    items.push(item);
  }
  refreshChips();
  if (wasNear || item.from === 'user') scrollToEnd();
}

function renderThread(list) {
  resetThread();
  const note = els.thread.querySelector('.thread-empty');
  if (note && list.length) note.remove();
  for (const item of list) addItem(item);
  scrollToEnd();
}

async function loadThread() {
  const data = await api('GET', `/api/users/${enc}/thread`);
  renderThread(Array.isArray(data && data.items) ? data.items : []);
}

// ---- sending as the user ----

let sending = false;

async function sendText(text) {
  const t = String(text || '').trim();
  if (!t || sending) return false;
  sending = true;
  els.send.disabled = true;
  setLine(els.sendError, '');
  try {
    await api('POST', '/api/sim/inbound', { userId, text: t });
    return true;
  } catch (err) {
    setLine(els.sendError, err.message);
    return false;
  } finally {
    sending = false;
    els.send.disabled = false;
  }
}

els.composer.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const text = els.message.value;
  if (!text.trim()) return;
  els.message.value = '';
  const ok = await sendText(text);
  if (!ok && !els.message.value) els.message.value = text; // give it back so nothing is lost
  els.message.focus();
});

// ===================================================================
// Clock, user picker, WhatsApp, scenarios
// ===================================================================

function renderClock() {
  const iso = (clock && clock.now) || (view && view.now);
  els.clockTime.textContent = iso ? fmtDayTime(iso) : '—';
  els.clockQuiet.hidden = !(clock && clock.quiet);
}

async function loadClock() {
  try {
    clock = await api('GET', '/api/clock');
  } catch { /* keep the old value; the next event refreshes it */ }
  renderClock();
}

let clockTimer = null;
function scheduleClock() {
  clearTimeout(clockTimer);
  clockTimer = setTimeout(loadClock, 100);
}

function renderUsers(users) {
  const list = Array.isArray(users) ? users.slice() : [];
  if (view && !list.some((u) => u.userId === userId)) {
    list.unshift({ userId, name: view.profile.name, personaId: view.profile.personaId });
  }
  els.userPick.replaceChildren(...list.map((u) => {
    const label = u.personaId ? `${u.name} (${u.personaId})` : String(u.name);
    return h('option', { value: u.userId, selected: u.userId === userId }, label);
  }));
  els.userPick.value = userId;
}

els.userPick.addEventListener('change', () => {
  window.location.search = `?user=${encodeURIComponent(els.userPick.value)}`;
});

function renderWhatsApp() {
  if (!view) return;
  const w = view.whatsapp || {};
  let status;
  if (!w.configured) status = 'WhatsApp not set up: messages show here only';
  else if (!w.allowed) status = "This number isn't on the allow-list";
  else if (w.sessionOpen) status = 'WhatsApp session: open';
  else status = 'WhatsApp session: closed (text the sandbox to reopen)';
  els.waStatus.textContent = status;
  els.waToggle.checked = !!w.enabled;
  els.waToggle.disabled = !(w.configured && w.allowed);
  renderIMessage();
}

function renderIMessage() {
  if (!view) return;
  const m = view.imessage || {};
  let status;
  if (!m.configured) status = 'iMessage not set up: messages show here only';
  else if (!m.allowed) status = "This number isn't on the iMessage allow-list";
  else if (!m.started) status = "Waiting for them to text Stash on iMessage";
  else status = view.channel === 'imessage' ? 'iMessage: Stash answers here' : 'iMessage: they last texted on WhatsApp';
  els.imStatus.textContent = status;
  els.imToggle.checked = !!m.enabled;
  els.imToggle.disabled = !(m.configured && m.allowed);
}

els.imToggle.addEventListener('change', async () => {
  const on = els.imToggle.checked;
  els.imToggle.disabled = true;
  setLine(els.scenarioError, '');
  try {
    const r = await api('POST', `/api/users/${enc}/imessage`, { on });
    const enabled = r && typeof r.enabled === 'boolean' ? r.enabled : on;
    if (view) view.imessage = { ...view.imessage, enabled };
  } catch (err) {
    setLine(els.scenarioError, err.message);
    if (view) view.imessage = { ...view.imessage, enabled: !on };
  }
  renderIMessage();
  scheduleState();
});

els.waToggle.addEventListener('change', async () => {
  const on = els.waToggle.checked;
  els.waToggle.disabled = true;
  setLine(els.scenarioError, '');
  try {
    const r = await api('POST', `/api/users/${enc}/whatsapp`, { on });
    const enabled = r && typeof r.enabled === 'boolean' ? r.enabled : on;
    if (view) view.whatsapp = { ...view.whatsapp, enabled };
  } catch (err) {
    setLine(els.scenarioError, err.message);
    if (view) view.whatsapp = { ...view.whatsapp, enabled: !on };
  }
  renderWhatsApp();
  scheduleState();
});

const GROUPS = [
  ['Start', ['welcome', 'answer_for_me']],
  ['A day', ['normal_day', 'go_over_today', 'end_of_day', 'morning']],
  ['A week', ['under_budget_week', 'over_budget_week', 'blow_the_week', 'end_of_week']],
  ['Money in & bills', ['payday', 'pay_lower', 'bill_coming_up', 'new_subscription', 'price_rise', 'mystery_money']],
  ['Talk to Stash', ['set_goal', 'log_cash', 'ask_question', 'daily_on', 'daily_off']],
  ['Controls', ['pause', 'resume', 'plus_day', 'plus_week', 'reset']],
];

const scenarioButtons = new Map(); // id -> { button, label, hint }

function renderScenarios(list) {
  scenarioButtons.clear();
  const byId = new Map(list.map((s) => [s.id, s]));
  const placed = new Set();
  const groups = GROUPS.map(([title, ids]) => {
    const members = ids.filter((id) => byId.has(id)).map((id) => { placed.add(id); return byId.get(id); });
    return [title, members];
  });
  const rest = list.filter((s) => !placed.has(s.id));
  if (rest.length) groups.push(['More', rest]);

  els.scenarios.replaceChildren(...groups.filter(([, m]) => m.length).map(([title, members]) => {
    const headingId = `g-${title.replace(/\W+/g, '-').toLowerCase()}`;
    return h('div', { class: 'group', role: 'group', 'aria-labelledby': headingId },
      h('h3', { id: headingId }, title),
      h('div', { class: 'sgrid' }, members.map((s) => {
        const label = h('span', { class: 's-label' }, s.label);
        const hint = h('span', { class: 's-hint' }, s.hint || '');
        const button = h('button', {
          type: 'button',
          class: `sbtn${s.id === 'reset' ? ' danger' : ''}`,
          title: s.hint || null,
          onclick: () => runScenario(s.id),
        }, label, hint);
        scenarioButtons.set(s.id, { button, label, hint, text: s.label, hintText: s.hint || '' });
        return button;
      })));
  }));
  updateScenarioButtons();
}

function updateScenarioButtons() {
  for (const [id, b] of scenarioButtons) {
    const isRunning = running === id;
    b.button.disabled = running !== null;
    b.button.classList.toggle('busy', isRunning);
    if (isRunning) b.button.setAttribute('aria-busy', 'true'); else b.button.removeAttribute('aria-busy');
    b.label.replaceChildren(...(isRunning ? [h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'Working…'] : [b.text]));
    b.hint.textContent = isRunning ? '' : b.hintText;
  }
}

async function runScenario(id) {
  if (running) return;
  setLine(els.scenarioError, '');

  if (id === 'reset') {
    const who = view ? view.profile.name : 'this person';
    if (!window.confirm(`Wipe ${who} and start again? This can't be undone.`)) return;
  }

  running = id;
  updateScenarioButtons();
  let wiped = false;
  try {
    if (id === 'reset') {
      await api('POST', '/api/reset', { userId });
      wiped = true;
    } else {
      const res = await api('POST', '/api/scenario', { userId, scenario: id });
      if (res && res.note) setLine(els.scenarioError, res.note);
    }
  } catch (err) {
    setLine(els.scenarioError, err.message);
  }
  running = null;
  updateScenarioButtons();

  if (wiped) {
    window.location.href = '/';
    return;
  }
  scheduleState();
  scheduleClock();
}

// ===================================================================
// Under the hood
// ===================================================================

const openSections = new Set(['week', 'today', 'income', 'questions']);
let lastViewJson = '';

function chip(text, tone) {
  return h('span', { class: `chip chip-${tone}` }, text);
}

function confBar(c) {
  let pct = typeof c === 'number' ? (c > 1 ? c : c * 100) : 0;
  pct = Math.max(0, Math.min(100, Math.round(pct)));
  return h('div', { class: 'conf' },
    h('div', { class: 'conf-bar', role: 'img', 'aria-label': `Confidence ${pct} percent` }, h('span', { style: `width:${pct}%` })),
    h('span', { class: 'conf-num', 'aria-hidden': 'true' }, `${pct}%`));
}

function statusChips(item) {
  const out = [item.counted ? chip('Counted', 'ok') : chip('Not counted', 'muted')];
  if (item.status === 'needs_answer') out.push(chip('Needs answer', 'warn'));
  else if (item.status === 'assumed') out.push(chip('Assumed', 'muted'));
  else if (item.status === 'confirmed') out.push(chip('Confirmed', 'ok'));
  else if (item.status === 'excluded') out.push(chip('Excluded', 'muted'));
  return out;
}

function reasonList(reasons) {
  return reasons && reasons.length ? h('ul', null, reasons.map((r) => h('li', null, r))) : null;
}

function kv(label, value, note) {
  return h('div', { class: 'kv' }, h('dt', null, label), h('dd', null, value, note ? h('span', { class: 'note' }, note) : null));
}

function yesNo(b, bad = true) {
  return b ? chip('Yes', bad ? 'warn' : 'ok') : 'No';
}

function section(id, title, count, body) {
  const details = h('details', { class: 'sect', 'data-id': id },
    h('summary', null, h('span', { class: 'sect-title' }, title), count == null ? null : h('span', { class: 'sect-count' }, String(count))),
    h('div', { class: 'sect-body' }, body));
  if (openSections.has(id)) details.open = true;
  details.addEventListener('toggle', () => {
    if (details.open) openSections.add(id); else openSections.delete(id);
  });
  return details;
}

const emptyLine = (text) => h('p', { class: 'empty-line' }, text);

function weekSection(v) {
  const p = v.plan;
  const rows = [
    kv('Week', `${fmtDay(p.weekStart)} to ${fmtDay(p.weekEnd)}`),
    kv('Budget', money(p.budget), 'the full week'),
    kv('Available', money(p.available), p.prorated ? `prorated, counting from ${fmtDay(p.countFrom)}` : null),
    kv('Money in a week', money(p.incomeWeekly)),
    kv('Set aside for bills', money(p.obligationsWeekly)),
    kv('Set aside for goals', money(p.goalsWeekly)),
    kv('Buffer', money(p.buffer)),
    kv('Usual spending a week', money(v.usualWeek)),
    kv('Tight week', yesNo(p.tight)),
    kv('Shortfall', yesNo(p.shortfall)),
  ];
  const parts = [h('dl', { class: 'kvs' }, rows)];
  parts.push(h('div', { class: 'sub-title' }, 'Bills this week'));
  parts.push(p.billsThisWeek && p.billsThisWeek.length
    ? h('dl', { class: 'kvs' }, p.billsThisWeek.map((b) => kv(b.label, money(b.amount), `due ${fmtDay(b.due)}`)))
    : emptyLine('No bills this week.'));
  if (p.notCounted && p.notCounted.length) {
    parts.push(h('div', { class: 'sub-title' }, 'Not counted'));
    parts.push(h('dl', { class: 'kvs' }, p.notCounted.map((n) => kv(n.label, money(n.amount), n.why))));
  }
  return section('week', 'This week', money(p.available), parts);
}

function todaySection(v) {
  const d = v.day;
  const tomorrow = v.tomorrow
    ? `${money(v.tomorrow.amount)} a day for ${v.tomorrow.days} ${v.tomorrow.days === 1 ? 'day' : 'days'}`
    : '—';
  return section('today', 'Today', money(d.allowanceToday), h('dl', { class: 'kvs' }, [
    kv('Date', fmtDay(d.date)),
    kv("Today's amount", money(d.allowanceToday)),
    kv('Spent today', money(d.spentToday)),
    kv('Spent earlier this week', money(d.spentBeforeToday)),
    kv('Left this week', money(d.remainingWeek)),
    kv('Days left (with today)', String(d.daysLeftIncludingToday)),
    kv('Over today', yesNo(d.overToday)),
    kv('Over the week', yesNo(d.overWeek)),
    kv("Tomorrow's amount", tomorrow),
  ]));
}

function incomeSection(v) {
  const body = v.incomes.length
    ? v.incomes.map((s) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, s.label),
          h('div', { class: 'item-chips' }, statusChips(s))),
        h('div', { class: 'item-meta' }, `${words(s.cadence)} · ${s.pattern} · ${words(s.kind)}`),
        h('div', { class: 'item-line' }, `Typical ${money(s.typicalAmount)} a payment, about ${perWeek(s.weeklyEstimate)}`),
        s.nextExpected ? h('div', { class: 'item-meta' }, `Next expected ${fmtDay(s.nextExpected)}`) : null,
        confBar(s.confidence),
        reasonList(s.reasons)))
    : emptyLine('No money in found yet.');
  return section('income', 'Money in', v.incomes.length, body);
}

function billsSection(v) {
  const body = v.obligations.length
    ? v.obligations.map((o) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, o.label),
          h('div', { class: 'item-chips' }, statusChips(o))),
        h('div', { class: 'item-meta' }, `${words(o.cadence)} · ${words(o.kind)} · ${o.category}`),
        h('div', { class: 'item-line' }, `${money(o.amount)} a payment, about ${perWeek(o.weeklyEquivalent)}`),
        o.nextDue ? h('div', { class: 'item-meta' }, `Next due ${fmtDay(o.nextDue)}`) : null,
        confBar(o.confidence),
        reasonList(o.reasons)))
    : emptyLine('No bills found yet.');
  return section('bills', 'Bills', v.obligations.length, body);
}

function spendingSection(v) {
  const body = v.spending.length
    ? v.spending.map((c) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, c.category),
          h('div', { class: 'item-chips' }, chip(`${Math.round((c.share || 0) * 100)}%`, 'muted'))),
        h('div', { class: 'item-line' }, `${perWeek(c.weeklyAverage)} on average`),
        c.topMerchants && c.topMerchants.length
          ? h('ul', null, c.topMerchants.map((m) => h('li', null, `${m.label}: ${perWeek(m.weeklyAverage)}`)))
          : null))
    : emptyLine('No spending found yet.');
  return section('spending', 'Where it goes', v.spending.length, body);
}

const QUESTION_TONE = { queued: 'muted', asked: 'warn', answered: 'ok', skipped: 'muted' };

function questionsSection(v) {
  const body = v.questions.length
    ? v.questions.map((q) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, q.prompt),
          h('div', { class: 'item-chips' }, chip(q.status, QUESTION_TONE[q.status] || 'muted'))),
        h('div', { class: 'item-meta' }, `${words(q.kind)} · could move the week by ${money(q.impactWeekly)}`),
        q.answer ? h('div', { class: 'item-line' }, `Answer: ${q.answer}`) : null))
    : emptyLine('No questions yet.');
  return section('questions', 'Questions', v.questions.length, body);
}

const GOAL_TONE = { active: 'ok', pending_confirm: 'warn', paused: 'muted', done: 'ok' };

function goalsSection(v) {
  const body = v.goals.length
    ? v.goals.map((g) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, g.name),
          h('div', { class: 'item-chips' }, chip(words(g.status), GOAL_TONE[g.status] || 'muted'))),
        h('div', { class: 'item-line' }, `${money(g.saved)} saved of ${money(g.target)}`),
        h('div', { class: 'item-meta' }, `${perWeek(g.weeklyContribution)}${g.targetDate ? `, by ${fmtDay(g.targetDate)}` : ''}`)))
    : emptyLine('No goals yet.');
  return section('goals', 'Goals', v.goals.length, body);
}

function rulesSection(v) {
  const body = v.rules.length
    ? v.rules.map((r) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, r.key),
          h('div', { class: 'item-chips' }, chip(words(r.meaning), 'muted'))),
        r.category || r.weeklyEstimate != null
          ? h('div', { class: 'item-meta' }, [r.category, r.weeklyEstimate != null ? perWeek(r.weeklyEstimate) : null].filter(Boolean).join(' · '))
          : null))
    : emptyLine('Nothing learned yet.');
  return section('rules', 'Learned rules', v.rules.length, body);
}

function guardSection(v) {
  const log = v.guardLog || [];
  const body = log.length
    ? log.slice().reverse().map((g) => h('div', { class: 'item' },
        h('div', { class: 'item-head' },
          h('div', { class: 'item-title' }, g.reason),
          h('div', { class: 'item-chips' }, chip(fmtDayTime(g.at), 'muted'))),
        h('blockquote', null, g.reply)))
    : emptyLine('Nothing rejected.');
  return section('guard', 'Guard rejections', log.length, body);
}

function flowSection(v) {
  const parts = [h('dl', { class: 'kvs' }, [
    kv('Daily reminders', v.profile.dailyReminders ? 'On' : 'Off'),
    kv('Paused', yesNo(v.profile.paused)),
    kv('Weeks under budget in a row', String(v.flags.streak == null ? 0 : v.flags.streak)),
    kv('Questions asked at sign-up', String(v.flags.onboardingQuestionsAsked == null ? 0 : v.flags.onboardingQuestionsAsked)),
  ])];
  parts.push(h('div', { class: 'sub-title' }, 'Current conversation'));
  parts.push(v.flow ? h('pre', { class: 'flow' }, JSON.stringify(v.flow, null, 2)) : emptyLine('No conversation in progress.'));
  return section('flow', 'Flow', v.flow ? words(v.flow.type) : null, parts);
}

function renderHood() {
  if (!view) return;
  const json = JSON.stringify(view);
  if (json === lastViewJson) return;
  lastViewJson = json;
  const keep = els.hood.parentElement.scrollTop;
  els.hood.replaceChildren(
    weekSection(view), todaySection(view), incomeSection(view), billsSection(view),
    spendingSection(view), questionsSection(view), goalsSection(view),
    rulesSection(view), guardSection(view), flowSection(view));
  els.hood.parentElement.scrollTop = keep;
}

// ===================================================================
// Loading state, live updates
// ===================================================================

function renderView() {
  if (!view) return;
  els.whoName.textContent = view.profile.name;
  els.messageLabel.textContent = `Message as ${view.profile.name}`;
  document.title = `Stash: ${view.profile.name}`;
  renderClock();
  renderWhatsApp();
  renderHood();
}

async function loadState() {
  try {
    view = await api('GET', `/api/users/${enc}/state`);
  } catch (err) {
    if (err.status >= 400 && err.status < 500) { showEmpty('No one here yet.'); return false; }
    return true; // server hiccup: keep what we have
  }
  renderView();
  return true;
}

let stateTimer = null;
function scheduleState() {
  clearTimeout(stateTimer);
  stateTimer = setTimeout(loadState, 150);
}

let downTimer = null;
let wasDown = false;
let ready = false;
let queue = [];

function setReconnecting(on) {
  els.reconnect.hidden = !on;
}

function handle(type, data) {
  if (data && data.userId && data.userId !== userId && type !== 'clock') return;
  switch (type) {
    case 'message':
    case 'inbound':
      addItem(data);
      break;
    case 'state':
      scheduleState();
      break;
    case 'clock':
      scheduleClock();
      break;
    case 'reset':
      if (!data || !data.userId || data.userId === userId) resync();
      break;
    default:
  }
}

async function resync() {
  if (!(await loadState())) return;
  try { await loadThread(); } catch { /* the next event will retry */ }
  scheduleClock();
}

function connect() {
  es = new EventSource(`/api/stream?userId=${enc}`);

  es.onopen = () => {
    clearTimeout(downTimer);
    downTimer = null;
    setReconnecting(false);
    if (wasDown) { wasDown = false; resync(); }
  };

  es.onerror = () => {
    wasDown = true;
    if (!downTimer) downTimer = setTimeout(() => setReconnecting(true), 3000);
    // A closed stream (not just a dropped one) will not retry by itself.
    if (es && es.readyState === EventSource.CLOSED) {
      const old = es;
      setTimeout(() => { if (es === old) { old.close(); connect(); } }, 3000);
    }
  };

  for (const type of ['message', 'inbound', 'state', 'clock', 'reset']) {
    es.addEventListener(type, (ev) => {
      let data = null;
      try { data = JSON.parse(ev.data); } catch { return; }
      if (!ready) queue.push([type, data]); else handle(type, data);
    });
  }
}

async function init() {
  if (!userId) { showEmpty('No one here yet.'); return; }

  connect(); // listen first; events queue up until the first load is on screen

  try {
    view = await api('GET', `/api/users/${enc}/state`);
  } catch (err) {
    if (err.status >= 400 && err.status < 500) showEmpty('No one here yet.');
    else showEmpty("Can't reach the server. Check it is running, then reload.");
    return;
  }

  showApp();
  renderView();

  const [thread, scenarios, users] = await Promise.all([
    api('GET', `/api/users/${enc}/thread`).catch(() => ({ items: [] })),
    api('GET', '/api/scenarios').catch(() => ({ scenarios: [] })),
    api('GET', '/api/users').catch(() => ({ users: [] })),
  ]);
  renderThread(Array.isArray(thread.items) ? thread.items : []);
  renderUsers(users.users);
  if (scenarios.scenarios && scenarios.scenarios.length) renderScenarios(scenarios.scenarios);
  else els.scenarios.replaceChildren(emptyLine('No scenarios available.'));
  await loadClock();

  ready = true;
  for (const [type, data] of queue) handle(type, data);
  queue = [];
}

init();
