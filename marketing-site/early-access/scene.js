// The waitlist's 3D phone: a Stash chat on a phone you can spin, with
// emerald coins orbiting it. The chat is drawn on a 2D canvas and used as the
// screen texture, so every message is real text, not a baked image.
//
// startScene() resolves to { ready, ask(id), celebrate(position), setApp('whatsapp' | 'imessage') }.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const NAME = 'Stash AI';

// ---- the example chat --------------------------------------------------------
// Illustrative figures only (the page labels it "an example chat").
// Already in the thread when the page opens, so the phone looks lived-in.
const HISTORY = [
  ['day', 'Yesterday'],
  ['stash', 'Your week: *£198 of £230* 🎉\n£32 left, 2 weeks in a row.\nNext week: *£230*, about £32 a day.'],
  ['me', 'Nice 🙌'],
  ['day', 'Today'],
];
// Then this arrives, with "typing…" first.
const MORNING = "Morning ☀️ *£32 to spend today.*\nYou've got £230 this week. Your rent is already set aside.";
const ASKS = {
  today: { me: 'What can I spend today?', stash: '*£32 to spend today.*\n£230 left for the week.' },
  lunch: { me: 'I spent £12 on lunch', stash: 'Got it, £12 on lunch.\n*£20 left for today.* £218 left this week.' },
  goal: {
    me: 'Save £400 for a holiday by March',
    stash: '£400 by 14 Mar is *£21 a week*. Your week goes from £230 to £209.\n1 Yes, start it\n2 Make it smaller',
  },
};

// ---- sizes (scene units) -------------------------------------------------------
const PHONE_W = 3;
const PHONE_H = 6.2;
const PHONE_D = 0.34;
const PHONE_R = 0.5;
const BEZEL = 0.11;
const SCREEN_W = PHONE_W - BEZEL * 2;
const SCREEN_H = PHONE_H - BEZEL * 2;
const SCREEN_R = PHONE_R - BEZEL;

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeInCubic = (t) => t * t * t;
const easeOutBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A flat rounded rectangle whose UVs run 0..1 across it (ShapeGeometry's don't). */
function roundedPlane(w, h, r) {
  const g = new THREE.ShapeGeometry(roundedRectShape(w, h, r), 24);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  return g;
}

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- the chat screen (2D canvas → texture) ------------------------------------
// One conversation, drawn as either WhatsApp or iMessage on an iPhone. Drawn in
// iOS points (360 wide: an iPhone with Display Zoom on, so text reads larger
// on a small 3D screen) so proportions match a real
// screenshot. Everything is live text, so the try-it buttons can add to it.
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
const BLUE = '#007aff';
const EM = '#10b981';
const EM_BRIGHT = '#43e5a0';
const ICON = {
  phone: new Path2D('M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z'),
  video: new Path2D('M16 10.2V7.5c0-.8-.7-1.5-1.5-1.5h-11C2.7 6 2 6.7 2 7.5v9c0 .8.7 1.5 1.5 1.5h11c.8 0 1.5-.7 1.5-1.5v-2.7l5 3.7V6.5l-5 3.7z'),
};

// -- bits both apps share ------------------------------------------------------
function statusBar(c, ink = '#000') {
  const { ctx, W } = c;
  ctx.fillStyle = ink;
  ctx.font = c.font(17, 600);
  ctx.textAlign = 'center';
  ctx.fillText('9:41', 74, 37);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.roundRect(W / 2 - 62, 11, 124, 36, 18); ctx.fill();
  ctx.fillStyle = ink;
  for (let i = 0; i < 4; i++) ctx.fillRect(W - 112 + i * 4.6, 36 - (i + 1) * 2.6, 3, (i + 1) * 2.6);
  ctx.save();
  ctx.translate(W - 78, 36);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  for (const rr of [3, 6.5, 10]) { ctx.beginPath(); ctx.arc(0, 0, rr, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(W - 60, 26, 25, 12, 3.6); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(W - 34, 30, 1.6, 4.5);
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.roundRect(W - 58, 28, 21, 8, 2); ctx.fill();
}

function stashAvatar(c, x, y, r) {
  const { ctx } = c;
  if (c.logo) {
    // The real app icon, as a round contact photo.
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    ctx.drawImage(c.logo, x - r, y - r, r * 2, r * 2);
    ctx.restore();
    return;
  }
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, EM_BRIGHT);
  g.addColorStop(1, EM);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#03291c';
  ctx.font = c.font(r * 0.95, 700);
  ctx.textAlign = 'center';
  ctx.fillText('S', x, y + r * 0.33);
  ctx.textAlign = 'left';
}

function homeIndicator(c) {
  c.ctx.fillStyle = '#000';
  c.ctx.beginPath(); c.ctx.roundRect(c.W / 2 - 67, c.H - 13, 134, 5, 2.5); c.ctx.fill();
}

function drawLines(c, L, x, y, color) {
  const { ctx } = c;
  let ly = y;
  for (const line of L.lines) {
    let lx = x;
    for (const t of line.tokens) {
      ctx.font = c.font(L.size, t.bold ? 600 : 400);
      ctx.fillStyle = color;
      ctx.fillText(t.text, lx, ly);
      lx += t.w;
    }
    ly += L.lineH;
  }
}

function caretText(c, text, x, baseline, maxW, size, now, ink) {
  const { ctx } = c;
  ctx.font = c.font(size);
  ctx.fillStyle = ink;
  let shown = text;
  while (ctx.measureText(shown).width > maxW && shown.length > 1) shown = shown.slice(1);
  ctx.fillText(shown, x, baseline);
  if (Math.floor(now / 500) % 2 === 0) {
    ctx.fillStyle = BLUE;
    ctx.fillRect(x + 1 + ctx.measureText(shown).width, baseline - size * 0.82, 2, size * 1.15);
  }
}

// -- WhatsApp for iPhone, light mode -----------------------------------------------
const WA = {
  wall: '#efeae2', doodle: 'rgba(84,101,111,0.075)', bar: '#f6f6f6', hair: 'rgba(60,60,67,0.18)',
  ink: '#111b21', meta: '#667781', inB: '#ffffff', outB: '#d9fdd3', tick: '#53bdeb', fieldLine: '#dcdcdc', chipInk: '#54656f',
};

function waWallpaper(c) {
  const k = c.k;
  const T = 132;
  const p = document.createElement('canvas');
  p.width = p.height = Math.round(T * k);
  const g = p.getContext('2d');
  g.scale(k, k);
  g.fillStyle = WA.wall;
  g.fillRect(0, 0, T, T);
  g.strokeStyle = WA.doodle;
  g.lineWidth = 1.1;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const shapes = [
    () => { g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.stroke(); },
    () => { g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(-3, -6, 0, 0); g.quadraticCurveTo(3, 6, 6, 0); g.stroke(); },
    () => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; g.lineTo(Math.cos(a) * 6, Math.sin(a) * 6); } g.closePath(); g.stroke(); },
    () => { g.beginPath(); g.roundRect(-5, -4, 10, 8, 2); g.moveTo(-2, -4); g.lineTo(-2, -6); g.lineTo(2, -6); g.lineTo(2, -4); g.stroke(); },
    () => { g.beginPath(); g.moveTo(0, 5); g.bezierCurveTo(-8, -1, -3, -7, 0, -2); g.bezierCurveTo(3, -7, 8, -1, 0, 5); g.stroke(); },
    () => { g.beginPath(); g.arc(0, 0, 6, 0.2, Math.PI - 0.2); g.moveTo(-2.4, -2); g.arc(-3, -2, 0.6, 0, TAU); g.moveTo(3.6, -2); g.arc(3, -2, 0.6, 0, TAU); g.stroke(); },
    () => { g.beginPath(); g.moveTo(-5, 5); g.lineTo(5, -5); g.moveTo(1, -5); g.lineTo(5, -5); g.lineTo(5, -1); g.stroke(); },
  ];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      g.save();
      g.translate(col * 33 + 10 + rnd() * 14, row * 33 + 10 + rnd() * 14);
      g.rotate(rnd() * TAU);
      shapes[Math.floor(rnd() * shapes.length)]();
      g.restore();
    }
  }
  const pattern = c.ctx.createPattern(p, 'repeat');
  pattern.setTransform(new DOMMatrix().scale(1 / k));
  return pattern;
}

const WHATSAPP = {
  name: 'whatsapp',
  top: 54 + 52,
  bottom: 52 + 30,
  padBottom: 8,
  background(c) {
    c.wallpapers.whatsapp ??= waWallpaper(c);
    c.ctx.fillStyle = c.wallpapers.whatsapp;
    c.ctx.fillRect(0, 0, c.W, c.H);
  },
  measure(c, m) {
    if (m.from === 'day') return { h: 26 };
    const size = 17;
    const lineH = 22.5;
    const padX = 8;
    const maxText = c.W * 0.8 - padX * 2;
    const lines = c.wrap(m.text, maxText, size);
    const timeW = m.from === 'me' ? 56 : 38;
    const last = lines[lines.length - 1];
    const inline = last.w + timeW <= maxText;
    const textW = Math.max(...lines.map((l) => l.w), inline ? last.w + timeW : timeW);
    return { lines, size, lineH, padX, w: Math.ceil(textW + padX * 2), h: lines.length * lineH + 13 + (inline ? 0 : 14) };
  },
  gap(above, m) { return !above ? 0 : m.from === 'day' || above.from === 'day' ? 10 : above.from !== m.from ? 9 : 2; },
  drawDay(c, m, y) {
    const { ctx, W, k } = c;
    ctx.font = c.font(12.5, 500);
    const w = ctx.measureText(m.text).width + 22;
    ctx.save();
    ctx.shadowColor = 'rgba(11,20,26,0.10)';
    ctx.shadowOffsetY = 0.8 * k;
    ctx.shadowBlur = 1 * k;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, y + 1, w, 24, 7); ctx.fill();
    ctx.restore();
    ctx.fillStyle = WA.chipInk;
    ctx.textAlign = 'center';
    ctx.fillText(m.text, W / 2, y + 17.5);
    ctx.textAlign = 'left';
  },
  drawMessage(c, m, L, y, i) {
    const { ctx, W, k } = c;
    const me = m.from === 'me';
    const x = me ? W - 14 - L.w : 14;
    const above = c.messages[i - 1];
    const tail = !above || above.from !== m.from;
    ctx.save();
    ctx.shadowColor = 'rgba(11,20,26,0.13)';
    ctx.shadowOffsetY = 0.8 * k;
    ctx.shadowBlur = 0.8 * k;
    ctx.fillStyle = me ? WA.outB : WA.inB;
    ctx.beginPath();
    const r = 7.5;
    ctx.roundRect(x, y, L.w, L.h, tail ? (me ? [r, 0, r, r] : [0, r, r, r]) : r);
    if (tail) {
      // the little hook on the first bubble of a run, at the top outer corner
      const ex = me ? x + L.w : x;
      const s = me ? 1 : -1;
      ctx.moveTo(ex - s, y);
      ctx.lineTo(ex + s * 6.5, y);
      ctx.quadraticCurveTo(ex + s * 8, y + 0.6, ex + s * 6.6, y + 2);
      ctx.lineTo(ex - s, y + 11);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
    drawLines(c, L, x + L.padX, y + 6 + L.size, WA.ink);
    ctx.font = c.font(11);
    ctx.fillStyle = WA.meta;
    ctx.textAlign = 'right';
    ctx.fillText('09:41', x + L.w - L.padX - (me ? 20 : 0), y + L.h - 6);
    ctx.textAlign = 'left';
    if (me) {
      ctx.strokeStyle = WA.tick;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const bx = x + L.w - L.padX - 16;
      const by = y + L.h - 10;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 2.8, by + 2.8); ctx.lineTo(bx + 8.5, by - 3.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 5.6, by + 2.8); ctx.lineTo(bx + 12.5, by - 3.5); ctx.stroke();
    }
    return { x, w: L.w };
  },
  header(c) {
    const { ctx, W } = c;
    const bottom = this.top;
    ctx.fillStyle = WA.bar;
    ctx.fillRect(0, 0, W, bottom);
    ctx.fillStyle = WA.hair;
    ctx.fillRect(0, bottom - 0.5, W, 0.5);
    statusBar(c);
    const cy = 54 + 26;
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(19, cy - 10); ctx.lineTo(10, cy); ctx.lineTo(19, cy + 10); ctx.stroke();
    ctx.fillStyle = BLUE;
    ctx.font = c.font(17);
    ctx.fillText('3', 25, cy + 6);
    stashAvatar(c, 62, cy, 18);
    ctx.fillStyle = WA.ink;
    ctx.font = c.font(16.5, 600);
    ctx.fillText(NAME, 89, cy - 2);
    ctx.fillStyle = WA.meta;
    ctx.font = c.font(12.5);
    // WhatsApp shows typing only in the header, never as a bubble.
    ctx.fillText(c.typing ? 'typing…' : 'online', 89, cy + 14);
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 1.5;
    ctx.save(); ctx.translate(W - 98, cy - 12); ctx.stroke(ICON.video); ctx.restore();
    ctx.save(); ctx.translate(W - 46, cy - 12); ctx.stroke(ICON.phone); ctx.restore();
  },
  input(c, now) {
    const { ctx, W, H } = c;
    const top = H - this.bottom;
    ctx.fillStyle = WA.bar;
    ctx.fillRect(0, top, W, H - top);
    ctx.fillStyle = WA.hair;
    ctx.fillRect(0, top, W, 0.5);
    const cy = top + 26;
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, cy); ctx.lineTo(30, cy); ctx.moveTo(22, cy - 8); ctx.lineTo(22, cy + 8); ctx.stroke();
    const typing = c.draft !== '';
    const fieldR = typing ? W - 58 : W - 98;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = WA.fieldLine;
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.roundRect(42, cy - 17, fieldR - 42, 34, 17); ctx.fill(); ctx.stroke();
    // sticker icon inside the field
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(fieldR - 14, cy - 9); ctx.lineTo(fieldR - 24, cy - 9);
    ctx.quadraticCurveTo(fieldR - 29, cy - 9, fieldR - 29, cy - 4);
    ctx.lineTo(fieldR - 29, cy + 4); ctx.quadraticCurveTo(fieldR - 29, cy + 9, fieldR - 24, cy + 9);
    ctx.lineTo(fieldR - 19, cy + 9); ctx.lineTo(fieldR - 11, cy + 1); ctx.lineTo(fieldR - 11, cy - 6);
    ctx.quadraticCurveTo(fieldR - 11, cy - 9, fieldR - 14, cy - 9);
    ctx.moveTo(fieldR - 19, cy + 9); ctx.lineTo(fieldR - 19, cy + 4); ctx.quadraticCurveTo(fieldR - 19, cy + 1, fieldR - 16, cy + 1); ctx.lineTo(fieldR - 11, cy + 1);
    ctx.stroke();
    if (typing) {
      caretText(c, c.draft, 54, cy + 5.5, fieldR - 90, 16, now, WA.ink);
      ctx.fillStyle = BLUE;
      ctx.beginPath(); ctx.arc(W - 30, cy, 16, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(W - 38, cy - 7); ctx.lineTo(W - 20, cy); ctx.lineTo(W - 38, cy + 7); ctx.lineTo(W - 35, cy);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.roundRect(W - 86, cy - 7, 22, 16, 3.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(W - 75, cy + 1, 4.2, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W - 80, cy - 7); ctx.lineTo(W - 78, cy - 10); ctx.lineTo(W - 72, cy - 10); ctx.lineTo(W - 70, cy - 7); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(W - 34, cy - 12, 8, 14, 4); ctx.stroke();
      ctx.beginPath(); ctx.arc(W - 30, cy - 2, 7.5, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W - 30, cy + 5.5); ctx.lineTo(W - 30, cy + 10); ctx.stroke();
    }
    homeIndicator(c);
  },
};

// -- iMessage (Messages on iOS) ----------------------------------------------------
const IM = { inB: '#e9e9eb', grey: '#8e8e93', line: '#c7c7cc', bar: 'rgba(246,246,246,0.96)', hair: 'rgba(60,60,67,0.2)' };

/** The classic tail at a bubble's bottom outer corner. */
function imTail(ctx, x, y, w, h, me) {
  const s = me ? 1 : -1;
  const ex = me ? x + w : x;
  const b = y + h;
  ctx.moveTo(ex - s * 4, b - 17);
  ctx.quadraticCurveTo(ex - s * 1, b - 3, ex + s * 6, b);
  ctx.quadraticCurveTo(ex - s * 5, b + 1.5, ex - s * 12, b - 4);
  ctx.closePath();
}

const IMESSAGE = {
  name: 'imessage',
  top: 54 + 96,
  bottom: 52 + 30,
  padBottom: 6,
  background(c) {
    c.ctx.fillStyle = '#ffffff';
    c.ctx.fillRect(0, 0, c.W, c.H);
  },
  measure(c, m, i) {
    if (m.from === 'day') return { h: c.messages.findIndex((x) => x.from === 'day') === i ? 32 : 16 };
    const size = 18;
    const lineH = 23.5;
    const padX = 12;
    const lines = c.wrap(m.text, c.W * 0.72 - padX * 2, size);
    const textW = Math.max(...lines.map((l) => l.w));
    return { lines, size, lineH, padX, w: Math.ceil(Math.max(textW, 12) + padX * 2), h: lines.length * lineH + 14 };
  },
  gap(above, m) { return !above ? 0 : m.from === 'day' || above.from === 'day' ? 12 : above.from !== m.from ? 10 : 2; },
  /** "Delivered" sits under your latest message while it's the last thing in the chat. */
  after(c, i) { return i === c.messages.length - 1 && c.messages[i].from === 'me' && !c.typing ? 16 : 0; },
  drawAfter(c, y) {
    const { ctx, W } = c;
    ctx.font = c.font(11, 500);
    ctx.fillStyle = IM.grey;
    ctx.textAlign = 'right';
    ctx.fillText('Delivered', W - 18, y + 13);
    ctx.textAlign = 'left';
  },
  drawDay(c, m, y, L) {
    const { ctx, W } = c;
    ctx.fillStyle = IM.grey;
    ctx.textAlign = 'center';
    if (L.h > 20) {
      ctx.font = c.font(11, 600);
      ctx.fillText('iMessage', W / 2, y + 11);
    }
    const ly = y + L.h - 4;
    ctx.font = c.font(11, 600);
    const day = m.text;
    const rest = ' 09:41';
    const dw = ctx.measureText(day).width;
    ctx.font = c.font(11);
    const rw = ctx.measureText(rest).width;
    const left = W / 2 - (dw + rw) / 2;
    ctx.textAlign = 'left';
    ctx.font = c.font(11, 600);
    ctx.fillText(day, left, ly);
    ctx.font = c.font(11);
    ctx.fillText(rest, left + dw, ly);
  },
  drawMessage(c, m, L, y, i) {
    const { ctx, W } = c;
    const me = m.from === 'me';
    const x = me ? W - 16 - L.w : 16;
    const below = c.messages[i + 1];
    const tail = !below || below.from !== m.from;
    ctx.fillStyle = me ? BLUE : IM.inB;
    ctx.beginPath();
    ctx.roundRect(x, y, L.w, L.h, 18);
    if (tail) imTail(ctx, x, y, L.w, L.h, me);
    ctx.fill();
    drawLines(c, L, x + L.padX, y + 7 + L.size * 0.92, me ? '#ffffff' : '#000000');
    return { x, w: L.w };
  },
  typingBubble: { h: 38 },
  drawTyping(c, y, now) {
    const { ctx } = c;
    const x = 16;
    ctx.fillStyle = IM.inB;
    ctx.beginPath(); ctx.roundRect(x, y, 62, 38, 19); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 2, y + 34, 6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 3, y + 40, 3, 0, TAU); ctx.fill();
    for (let d = 0; d < 3; d++) {
      const on = Math.max(0, Math.sin(now / 1000 * TAU * 1.2 - d * 0.8));
      ctx.fillStyle = `rgba(142,142,147,${0.45 + 0.55 * on})`;
      ctx.beginPath(); ctx.arc(x + 19 + d * 12, y + 19, 4.4, 0, TAU); ctx.fill();
    }
  },
  header(c) {
    const { ctx, W } = c;
    const bottom = this.top;
    ctx.fillStyle = IM.bar;
    ctx.fillRect(0, 0, W, bottom);
    ctx.fillStyle = IM.hair;
    ctx.fillRect(0, bottom - 0.5, W, 0.5);
    statusBar(c);
    const cy = 54 + 30;
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(22, cy - 11); ctx.lineTo(12, cy); ctx.lineTo(22, cy + 11); ctx.stroke();
    ctx.fillStyle = BLUE;
    ctx.beginPath(); ctx.roundRect(28, cy - 10, 22, 20, 10); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = c.font(13, 600);
    ctx.textAlign = 'center';
    ctx.fillText('3', 39, cy + 4.5);
    stashAvatar(c, W / 2, cy, 27);
    ctx.fillStyle = '#000';
    ctx.font = c.font(12);
    const name = NAME;
    const nw = ctx.measureText(name).width;
    ctx.fillText(name, W / 2 - 4, cy + 46);
    ctx.textAlign = 'left';
    ctx.strokeStyle = IM.grey;
    ctx.lineWidth = 1.4;
    const gx = W / 2 - 4 + nw / 2 + 5;
    ctx.beginPath(); ctx.moveTo(gx, cy + 37.5); ctx.lineTo(gx + 3.5, cy + 41.5); ctx.lineTo(gx, cy + 45.5); ctx.stroke();
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 1.6;
    ctx.save(); ctx.translate(W - 48, cy - 12); ctx.scale(1.1, 1.1); ctx.stroke(ICON.video); ctx.restore();
  },
  input(c, now) {
    const { ctx, W, H } = c;
    const top = H - this.bottom;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, top, W, H - top);
    const cy = top + 24;
    ctx.fillStyle = '#e9e9eb';
    ctx.beginPath(); ctx.arc(28, cy, 17, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#7c7c80';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(21, cy); ctx.lineTo(35, cy); ctx.moveTo(28, cy - 7); ctx.lineTo(28, cy + 7); ctx.stroke();
    ctx.strokeStyle = IM.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(54, cy - 18, W - 66, 36, 18); ctx.stroke();
    if (c.draft) {
      caretText(c, c.draft, 68, cy + 6, W - 140, 17, now, '#000');
      ctx.fillStyle = BLUE;
      ctx.beginPath(); ctx.arc(W - 30, cy, 14, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(W - 30, cy + 7); ctx.lineTo(W - 30, cy - 7); ctx.moveTo(W - 36, cy - 1); ctx.lineTo(W - 30, cy - 7); ctx.lineTo(W - 24, cy - 1); ctx.stroke();
    } else {
      ctx.font = c.font(17);
      ctx.fillStyle = IM.line;
      ctx.fillText('iMessage', 68, cy + 6);
      ctx.strokeStyle = IM.grey;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(W - 35, cy - 10, 8, 13, 4); ctx.stroke();
      ctx.beginPath(); ctx.arc(W - 31, cy - 1, 7, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W - 31, cy + 6); ctx.lineTo(W - 31, cy + 10); ctx.stroke();
    }
    homeIndicator(c);
  },
};

export const APPS = { whatsapp: WHATSAPP, imessage: IMESSAGE };

class ChatScreen {
  constructor(maxAniso, app = 'whatsapp') {
    this.W = 360;
    this.H = Math.round(360 * (SCREEN_H / SCREEN_W));
    this.k = 2.4;
    this.logo = null; // the app icon, once loaded
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(this.W * this.k);
    this.canvas.height = Math.round(this.H * this.k);
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAniso;
    this.skin = APPS[app] ?? WHATSAPP;
    this.wallpapers = {};
    this.messages = [];
    this.typing = false;
    this.draft = '';
    this.dirty = true;
    this.lastChange = 0;
    this.instant = false;
  }

  setApp(app) {
    this.skin = APPS[app] ?? WHATSAPP;
    this.touch();
  }

  font(size, weight = 400) { return `${weight} ${size}px ${FONT}`; }

  /** Split "*bold* plain\nnext" into lines of styled tokens that fit maxW. */
  wrap(text, maxW, size) {
    const ctx = this.ctx;
    const lines = [];
    for (const para of text.split('\n')) {
      const tokens = [];
      para.split(/(\*[^*]+\*)/).filter(Boolean).forEach((part) => {
        const bold = part.startsWith('*') && part.endsWith('*');
        const body = bold ? part.slice(1, -1) : part;
        for (const word of body.split(/(\s+)/).filter(Boolean)) tokens.push({ text: word, bold });
      });
      let line = [];
      let w = 0;
      for (const t of tokens) {
        ctx.font = this.font(size, t.bold ? 600 : 400);
        t.w = ctx.measureText(t.text).width;
        const space = /^\s+$/.test(t.text);
        if (!space && line.length && w + t.w > maxW) {
          while (line.length && /^\s+$/.test(line[line.length - 1].text)) w -= line.pop().w;
          lines.push({ tokens: line, w });
          line = [];
          w = 0;
        }
        if (space && !line.length) continue;
        line.push(t);
        w += t.w;
      }
      lines.push({ tokens: line, w });
    }
    return lines;
  }

  layout(m, i) {
    if (!m.layout || m.layout.skin !== this.skin.name || m.layout.i !== i) {
      m.layout = { ...this.skin.measure(this, m, i), skin: this.skin.name, i };
    }
    return m.layout;
  }

  addDay(text, instant = false) {
    this.messages.push({ from: 'day', text, born: instant || this.instant ? -1e9 : performance.now() });
    this.touch();
  }

  add(from, text, instant = false) {
    this.messages.push({ from, text, born: instant || this.instant ? -1e9 : performance.now() });
    if (this.messages.length > 16) this.messages.shift();
    this.touch();
  }

  setTyping(on) { this.typing = on; this.touch(); }
  setDraft(text) { this.draft = text; this.touch(); }
  touch() { this.dirty = true; this.lastChange = performance.now(); }

  needsDraw(now) {
    return this.dirty || this.draft !== '' || (this.typing && this.skin.typingBubble) || now - this.lastChange < 700;
  }

  draw(now) {
    const { ctx, W, H, k, skin: S } = this;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    S.background(this);
    const areaTop = S.top;
    const areaBottom = H - S.bottom;

    // messages, anchored to the bottom like the real apps
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, areaTop, W, areaBottom - areaTop);
    ctx.clip();
    let y = areaBottom - S.padBottom;
    if (this.typing && S.typingBubble) {
      y -= S.typingBubble.h;
      S.drawTyping(this, y, now);
      y -= 10;
    }
    const last = this.messages.length - 1;
    for (let i = last; i >= 0 && y > areaTop - 300; i--) {
      const m = this.messages[i];
      const L = this.layout(m, i);
      const e = easeOutCubic(clamp((now - m.born) / 420, 0, 1));
      const extra = S.after?.(this, i) ?? 0;
      if (extra) { y -= extra; S.drawAfter(this, y); }
      y -= L.h * (i === last ? e : 1);
      if (m.from === 'day') S.drawDay(this, m, y, L);
      else {
        ctx.save();
        ctx.globalAlpha = e;
        const me = m.from === 'me';
        const ox = me ? W - 14 : 14;
        ctx.translate(ox, y + L.h);
        ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e);
        ctx.translate(-ox, -(y + L.h));
        S.drawMessage(this, m, L, y, i);
        ctx.restore();
      }
      y -= S.gap(this.messages[i - 1], m);
    }
    ctx.restore();

    S.header(this, now);
    S.input(this, now);
    this.texture.needsUpdate = true;
    this.dirty = false;
  }
}

// ---- the scene -----------------------------------------------------------------
export async function startScene({ canvas, stage, onMessage = () => {}, reducedMotion = false, app = 'whatsapp', logoUrl = '' }) {
  // Nothing waits on fonts or images: the phone draws at once and fills in the logo when it lands.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  // Full sharpness on phones too (the canvas there only covers the phone area, see the page CSS).
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 20);

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(5, 7, 9);
  scene.add(key);
  const rim = new THREE.PointLight(0x43e5a0, 60, 30, 2);
  rim.position.set(-5, -2, -4);
  scene.add(rim);
  const rim2 = new THREE.PointLight(0x10b981, 40, 30, 2);
  rim2.position.set(6, 4, -3);
  scene.add(rim2);

  // anchor (placed over #stage) → spin (drag + parallax) → bob (idle float) → phone
  const anchor = new THREE.Group();
  const spinner = new THREE.Group();
  const bob = new THREE.Group();
  anchor.add(spinner);
  spinner.add(bob);
  scene.add(anchor);

  // phone body
  const bodyShape = roundedRectShape(PHONE_W - 0.12, PHONE_H - 0.12, PHONE_R - 0.06);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: PHONE_D - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 8, curveSegments: 40,
  });
  bodyGeo.translate(0, 0, -(PHONE_D - 0.12) / 2);
  const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x33463f, metalness: 1, roughness: 0.26, clearcoat: 0.5, envMapIntensity: 1.3 });
  const backMat = new THREE.MeshPhysicalMaterial({ color: 0x0c1814, metalness: 0.2, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 });
  const body = new THREE.Mesh(bodyGeo, [backMat, frameMat]);
  bob.add(body);

  const front = new THREE.Mesh(
    roundedPlane(PHONE_W - 0.02, PHONE_H - 0.02, PHONE_R - 0.01),
    new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.08, metalness: 0, clearcoat: 1 }),
  );
  front.position.z = PHONE_D / 2 + 0.002;
  bob.add(front);

  const chat = new ChatScreen(renderer.capabilities.getMaxAnisotropy(), app);
  chat.instant = reducedMotion;
  const screen = new THREE.Mesh(
    roundedPlane(SCREEN_W, SCREEN_H, SCREEN_R),
    new THREE.MeshBasicMaterial({ map: chat.texture, toneMapped: false }),
  );
  screen.position.z = PHONE_D / 2 + 0.004;
  bob.add(screen);

  // a soft glare that slides across the glass as the phone turns
  const glareTex = canvasTexture(256, (g, s) => {
    const grad = g.createLinearGradient(0, s, s, 0);
    grad.addColorStop(0.0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.42, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.58, 'rgba(255,255,255,0)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
  glareTex.wrapS = THREE.ClampToEdgeWrapping;
  const glare = new THREE.Mesh(
    roundedPlane(SCREEN_W, SCREEN_H, SCREEN_R),
    new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glare.position.z = PHONE_D / 2 + 0.006;
  bob.add(glare);

  // side buttons
  const btnGeo = new THREE.BoxGeometry(0.06, 1, 0.14);
  const addBtn = (x, y, h) => {
    const b = new THREE.Mesh(btnGeo, frameMat);
    b.scale.y = h;
    b.position.set(x, y, 0);
    bob.add(b);
  };
  addBtn(-PHONE_W / 2 - 0.015, 1.9, 0.32);
  addBtn(-PHONE_W / 2 - 0.015, 1.2, 0.55);
  addBtn(-PHONE_W / 2 - 0.015, 0.5, 0.55);
  addBtn(PHONE_W / 2 + 0.015, 1.25, 0.9);

  // back: camera bump and logo
  const bump = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(1.25, 1.25, 0.34), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 24 }),
    [backMat, frameMat],
  );
  bump.position.set(-0.68, PHONE_H / 2 - 0.86, -PHONE_D / 2 - 0.05);
  bob.add(bump);
  const lensGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 40);
  lensGeo.rotateX(Math.PI / 2);
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x050807, metalness: 0.5, roughness: 0.05, clearcoat: 1 });
  for (const [lx, ly] of [[-0.26, 0.26], [-0.26, -0.26], [0.27, 0]]) {
    const lens = new THREE.Mesh(lensGeo, [frameMat, lensMat, lensMat]);
    lens.position.set(-0.68 + lx, PHONE_H / 2 - 0.86 + ly, -PHONE_D / 2 - 0.1);
    bob.add(lens);
  }
  // The app icon on the back of the phone (and as the chat's contact photo).
  const logoMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1611, metalness: 0.3, roughness: 0.3, clearcoat: 1 });
  const logo = new THREE.Mesh(roundedPlane(1.05, 1.05, 0.26), logoMat);
  if (logoUrl) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      chat.logo = img;
      chat.touch();
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      logoMat.map = t;
      logoMat.color.set(0xffffff);
      logoMat.needsUpdate = true;
    };
    img.src = logoUrl;
  }
  logo.position.set(0, -0.2, -PHONE_D / 2 - 0.002);
  logo.rotation.y = Math.PI;
  bob.add(logo);

  // glow behind the phone
  const glowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(256, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(16,185,129,0.85)');
      grad.addColorStop(0.35, 'rgba(16,185,129,0.25)');
      grad.addColorStop(1, 'rgba(16,185,129,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    }),
    transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(11, 13), glowMat);
  glow.position.z = -2.5;
  anchor.add(glow);

  // coins: minted, not painted. Each coin is a turned rim (raised lip and
  // rounded bevels), a reeded edge, and two struck faces whose relief (the £,
  // a beaded border) lives in a normal map baked from a height map below.
  const COIN_R = 0.42;
  const FIELD_Z = 0.034; // the faces sit below the rim's lip
  const coinGeos = (() => {
    // Rim profile, bottom to top, in (radius, height); the lathe turns it about Y.
    const pts = [];
    const arc = (cx, cy, r, a0, a1, n) => {
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
    };
    pts.push(new THREE.Vector2(0.371, -FIELD_Z));
    arc(0.392, -0.034, 0.021, Math.PI, Math.PI * 1.5, 6); // inner wall up to the lip
    arc(0.402, -0.037, 0.018, -Math.PI / 2, 0, 8); // outer bevel
    arc(0.402, 0.037, 0.018, 0, Math.PI / 2, 8);
    arc(0.392, 0.034, 0.021, Math.PI / 2, Math.PI, 6);
    pts.push(new THREE.Vector2(0.371, FIELD_Z));
    for (const p of pts) p.x = Math.min(p.x, COIN_R - 0.002); // the reeded band covers the straight edge
    const rim = new THREE.LatheGeometry(pts, 96);
    rim.rotateX(Math.PI / 2); // coin axis along Z, like the phone's facing
    const edge = new THREE.CylinderGeometry(COIN_R, COIN_R, 0.074, 128, 1, true);
    edge.rotateX(Math.PI / 2);
    const front = new THREE.CircleGeometry(0.374, 96);
    front.translate(0, 0, FIELD_Z);
    const back = new THREE.CircleGeometry(0.374, 96);
    back.rotateY(Math.PI); // seen from behind, the £ still reads upright
    back.translate(0, 0, -FIELD_Z);
    return { rim, edge, front, back };
  })();

  // The struck face: one height map → normal, colour and roughness maps.
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const coinFaceMaps = (() => {
    const S = 512;
    const c = S / 2;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    // beaded border and a fine inner ring
    g.filter = `blur(${S * 0.003}px)`;
    g.fillStyle = '#fff';
    const BEADS = 72;
    for (let i = 0; i < BEADS; i++) {
      const a = (i / BEADS) * TAU;
      g.beginPath();
      g.arc(c + Math.cos(a) * c * 0.9, c + Math.sin(a) * c * 0.9, S * 0.0125, 0, TAU);
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = S * 0.007;
    g.beginPath(); g.arc(c, c, c * 0.82, 0, TAU); g.stroke();
    // the £: a soft shoulder, then a crisp raised top
    g.font = `800 ${S * 0.56}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.filter = `blur(${S * 0.014}px)`;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillText('£', c, c + S * 0.025);
    g.filter = `blur(${S * 0.0035}px)`;
    g.fillStyle = '#fff';
    g.fillText('£', c, c + S * 0.025);
    g.filter = 'none';
    const src = g.getImageData(0, 0, S, S).data;
    const h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) h[i] = src[i * 4] / 255;

    const make = () => { const d = document.createElement('canvas'); d.width = d.height = S; return d; };
    const nCv = make(); const aCv = make(); const rCv = make();
    const nCtx = nCv.getContext('2d'); const aCtx = aCv.getContext('2d'); const rCtx = rCv.getContext('2d');
    const nImg = nCtx.createImageData(S, S); const aImg = aCtx.createImageData(S, S); const rImg = rCtx.createImageData(S, S);
    const at = (x, y) => h[clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)];
    const K = 3.2; // relief steepness
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const o = i * 4;
        // Canvas rows run down; texture v runs up, so the y slope flips sign.
        let nx = -(at(x + 1, y) - at(x - 1, y)) * K;
        let ny = (at(x, y + 1) - at(x, y - 1)) * K;
        const len = Math.hypot(nx, ny, 1);
        nImg.data[o] = ((nx / len) * 0.5 + 0.5) * 255;
        nImg.data[o + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        nImg.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        nImg.data[o + 3] = 255;
        // colour: raised metal a touch brighter, the field's foot a touch darker
        const hv = h[i];
        const r = Math.hypot(x - c, y - c) / c;
        const a = 0.72 + 0.28 * hv - 0.08 * clamp((r - 0.93) / 0.07, 0, 1);
        aImg.data[o] = aImg.data[o + 1] = aImg.data[o + 2] = a * 255;
        aImg.data[o + 3] = 255;
        // roughness: a mirror field with fine turning lines, frosted relief (a proof finish)
        const lines = 0.05 * Math.sin(r * 420 + Math.sin(r * 37) * 3) + (rand() - 0.5) * 0.04;
        const rough = hv > 0.35 ? 0.4 + (rand() - 0.5) * 0.08 : 0.14 + lines;
        rImg.data[o] = rImg.data[o + 1] = rImg.data[o + 2] = clamp(rough, 0.04, 1) * 255;
        rImg.data[o + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    aCtx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const tex = (cvs, srgb) => {
      const t = new THREE.CanvasTexture(cvs);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      return t;
    };
    return { normal: tex(nCv), albedo: tex(aCv, true), rough: tex(rCv) };
  })();

  // Reeded (milled) edge: one ridge per texel period, repeated round the coin.
  const reedNormal = (() => {
    const W = 32;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = 4;
    const g = cv.getContext('2d');
    const img = g.createImageData(W, 4);
    for (let x = 0; x < W; x++) {
      const nx = Math.sin((x / W) * TAU) * 0.85;
      const len = Math.hypot(nx, 1);
      for (let y = 0; y < 4; y++) {
        const o = (y * W + x) * 4;
        img.data[o] = ((nx / len) * 0.5 + 0.5) * 255;
        img.data[o + 1] = 128;
        img.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(120, 1);
    t.anisotropy = aniso;
    return t;
  })();

  const coinKinds = [
    { color: 0x12b07c, coat: 0.3 }, // emerald, lacquered
    { color: 0xeef4f1, coat: 0 }, // silver
  ];
  const coinMats = coinKinds.map((k) => ({
    face: new THREE.MeshPhysicalMaterial({
      color: k.color, map: coinFaceMaps.albedo, normalMap: coinFaceMaps.normal, normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: coinFaceMaps.rough, roughness: 1, metalness: 1, envMapIntensity: 1.6,
      clearcoat: k.coat, clearcoatRoughness: 0.06,
    }),
    rim: new THREE.MeshPhysicalMaterial({
      color: k.color, metalness: 1, roughness: 0.12, envMapIntensity: 1.8, clearcoat: k.coat, clearcoatRoughness: 0.05,
    }),
    edge: new THREE.MeshPhysicalMaterial({
      color: k.color, metalness: 1, roughness: 0.26, normalMap: reedNormal, envMapIntensity: 1.5,
    }),
  }));
  const makeCoin = (m) => {
    const coin = new THREE.Group();
    coin.add(
      new THREE.Mesh(coinGeos.rim, m.rim),
      new THREE.Mesh(coinGeos.edge, m.edge),
      new THREE.Mesh(coinGeos.front, m.face),
      new THREE.Mesh(coinGeos.back, m.face),
    );
    return coin;
  };
  const small = window.innerWidth < 700;
  const COIN_COUNT = small ? 9 : 13;
  const coins = [];
  for (let i = 0; i < COIN_COUNT; i++) {
    const mesh = makeCoin(coinMats[i % 3 === 2 ? 1 : 0]);
    // Each coin rides a steep ring, so when it swings to the front it passes
    // above or below the phone, never across the chat.
    const c = {
      mesh,
      angle: (i / COIN_COUNT) * TAU * 2.3,
      radius: 3.5 + ((i * 37) % 9) / 11,
      speed: (0.12 + ((i * 13) % 7) / 70) * (i % 4 === 0 ? -1 : 1),
      flip: i % 2 ? 1 : -1,
      yaw: (((i * 7) % 5) - 2) * 0.09,
      lift: (((i * 11) % 5) - 2) * 0.12,
      spin: 0.6 + ((i * 17) % 5) / 5,
      size: 0.75 + ((i * 29) % 6) / 10,
      push: new THREE.Vector3(),
      boost: 0,
      rush: -1,
      home: new THREE.Vector3(),
    };
    mesh.scale.setScalar(c.size);
    // Upright-ish, spinning on their vertical axis, so the £ reads the right way up.
    c.tiltX = (Math.random() - 0.5) * 0.7;
    mesh.rotation.set(c.tiltX, Math.random() * TAU, 0);
    anchor.add(mesh);
    coins.push(c);
  }

  // dust
  const DUST = small ? 140 : 260;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    const r = 4 + Math.random() * 6;
    const a = Math.random() * TAU;
    const z = (Math.random() - 0.5) * 8;
    dustPos.set([Math.cos(a) * r, (Math.random() - 0.5) * 11, Math.sin(a) * r * 0.5 + z * 0.2], i * 3);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    size: 0.07,
    map: canvasTexture(64, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(180,255,220,1)');
      grad.addColorStop(1, 'rgba(67,229,160,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    }),
    transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  anchor.add(dust);

  // ---- layout: keep the phone over #stage, at the stage's height --------------
  let baseYaw = 0;
  function layout() {
    const r = canvas.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const halfW = halfH * camera.aspect;
    const nx = ((s.left + s.width / 2 - r.left) / r.width) * 2 - 1;
    const ny = -(((s.top + s.height / 2 - r.top) / r.height) * 2 - 1);
    anchor.position.set(nx * halfW, ny * halfH, 0);
    const perPx = (2 * halfH) / r.height;
    const fill = s.width < 560 ? 0.92 : 0.86; // phones: let the phone take more of its space
    const scale = Math.min((s.height * fill * perPx) / PHONE_H, (s.width * 0.66 * perPx) / PHONE_W);
    anchor.scale.setScalar(scale);
    baseYaw = -nx * 0.32; // turn slightly toward the middle of the page
    chat.touch();
  }
  const ro = new ResizeObserver(layout);
  ro.observe(canvas);
  ro.observe(stage);
  layout();

  // ---- pointer: parallax, coin push, drag to spin -----------------------------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const pointerLocal = new THREE.Vector3(999, 999, 0);
  let parX = 0;
  let parY = 0;
  let spin = 0;
  let spinVel = 0;
  let tiltDrag = 0;
  let drag = null;

  function setPointer(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) pointerLocal.copy(hit).sub(anchor.position).divideScalar(anchor.scale.x);
  }
  const overPhone = () => ray.intersectObject(body, false).length > 0 || ray.intersectObject(screen, false).length > 0;

  window.addEventListener('pointermove', (e) => {
    setPointer(e);
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      spin += dx * 0.011;
      spinVel = dx * 0.011;
      tiltDrag = clamp(tiltDrag + dy * 0.004, -0.45, 0.45);
      return;
    }
    if (e.pointerType === 'mouse') canvas.style.cursor = overPhone() ? 'grab' : '';
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ndc.set(9, 9); pointerLocal.set(999, 999, 0); });

  canvas.addEventListener('pointerdown', (e) => {
    setPointer(e);
    if (!overPhone()) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    canvas.style.cursor = e.pointerType === 'mouse' ? 'grab' : '';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---- loop ----------------------------------------------------------------------
  let running = true;
  let visible = true;
  let glowBoost = 0;
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3();
  const center = new THREE.Vector3(0, 0, 0.6);

  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const now = performance.now();
    const motion = reducedMotion ? 0 : 1;

    // parallax toward the pointer, only when it's on the canvas
    const tx = Math.abs(ndc.x) <= 1 ? ndc.x : 0;
    const ty = Math.abs(ndc.y) <= 1 ? ndc.y : 0;
    parY += ((tx * 0.22) - parY) * 0.06;
    parX += ((-ty * 0.14) - parX) * 0.06;

    if (!drag) {
      spinVel *= 0.95;
      spin += spinVel;
      if (Math.abs(spinVel) < 0.004) {
        const home = Math.round(spin / TAU) * TAU;
        spin += (home - spin) * 0.06;
      }
      tiltDrag *= 0.93;
    }
    spinner.rotation.y = baseYaw + parY + spin + Math.sin(t * 0.5) * 0.06 * motion;
    spinner.rotation.x = parX + tiltDrag + Math.sin(t * 0.37) * 0.025 * motion;
    bob.position.y = Math.sin(t * 0.9) * 0.14 * motion;
    bob.rotation.z = Math.sin(t * 0.6) * 0.018 * motion;
    glareTex.offset.x = -(spinner.rotation.y * 0.5) % 1;

    glowBoost *= 0.96;
    glowMat.opacity = 0.42 + Math.sin(t * 1.4) * 0.05 * motion + glowBoost;
    glow.scale.setScalar(1 + glowBoost * 0.4);

    for (const c of coins) {
      c.angle += c.speed * dt * motion;
      const rx = Math.cos(c.angle) * c.radius;
      const rz = Math.sin(c.angle) * c.radius * 0.44;
      c.home.set(
        rx * Math.cos(c.yaw) + rz * Math.sin(c.yaw),
        // In front of the phone, lift a little further so coins clear its top and bottom edges.
        c.flip * (Math.sin(c.angle) * c.radius * 0.9 + 0.6 * Math.max(0, Math.sin(c.angle))) + c.lift + Math.sin(t * 0.8 + c.radius) * 0.12 * motion,
        -rx * Math.sin(c.yaw) + rz * Math.cos(c.yaw),
      );
      // pointer pushes coins out of the way
      const dx = c.home.x + c.push.x - pointerLocal.x;
      const dy = c.home.y + c.push.y - pointerLocal.y;
      const d = Math.hypot(dx, dy);
      if (d < 1.5 && d > 0.001 && motion) {
        const f = (1.5 - d) / 1.5;
        c.push.x += (dx / d) * f * 0.16;
        c.push.y += (dy / d) * f * 0.16;
        c.boost = Math.min(8, c.boost + f * 0.6);
      }
      c.push.multiplyScalar(0.94);
      c.boost *= 0.96;
      tmp.copy(c.home).add(c.push);
      let s = c.size;
      if (c.rush >= 0) {
        const k = (now - c.rush) / 1500;
        if (k >= 1) c.rush = -1;
        else if (k > 0) {
          const b = k < 0.38 ? easeInCubic(k / 0.38) : 1 - easeOutBack((k - 0.38) / 0.62);
          tmp.lerp(center, b);
          s *= 1 - 0.7 * clamp(b, 0, 1);
          c.boost = 10;
        }
      }
      c.mesh.position.copy(tmp);
      c.mesh.scale.setScalar(s);
      c.mesh.rotation.y += (c.spin + c.boost) * dt * (motion || 0);
      c.mesh.rotation.x = c.tiltX + Math.sin(t * 0.7 + c.radius) * 0.18 * motion;
    }
    dust.rotation.y += dt * 0.02 * motion;

    if (chat.needsDraw(now)) chat.draw(now);
    renderer.render(scene, camera);
  }

  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0 });
  io.observe(canvas);
  chat.draw(performance.now());
  renderer.render(scene, camera);
  requestAnimationFrame(() => canvas.classList.add('is-ready'));
  frame();

  // ---- the conversation ----------------------------------------------------------
  let queue = Promise.resolve();
  const later = (fn) => (queue = queue.then(fn).catch((e) => console.warn(e)));
  const pause = (ms) => sleep(reducedMotion ? Math.min(ms, 150) : ms);

  async function stashSays(text, think = 900) {
    chat.setTyping(true);
    await pause(think);
    chat.setTyping(false);
    chat.add('stash', text);
    onMessage('stash', text);
    glowBoost = Math.max(glowBoost, 0.12);
  }

  async function userSays(text) {
    if (!reducedMotion) {
      for (let i = 1; i <= text.length; i++) {
        chat.setDraft(text.slice(0, i));
        await sleep(26 + Math.random() * 30);
      }
      await sleep(220);
    }
    chat.setDraft('');
    chat.add('me', text);
    onMessage('me', text);
  }

  for (const [from, text] of HISTORY) {
    if (from === 'day') chat.addDay(text, true);
    else chat.add(from, text, true);
  }
  const ready = later(async () => {
    await pause(700);
    await stashSays(MORNING, 1300);
  });

  return {
    ready,
    ask(id) {
      const a = ASKS[id];
      if (!a) return Promise.resolve();
      return later(async () => {
        await userSays(a.me);
        await pause(300);
        await stashSays(a.stash, 1000);
      });
    },
    celebrate(position) {
      return later(async () => {
        spinVel = reducedMotion ? 0 : 0.42; // one full turn, then it settles to face you
        glowBoost = 0.45;
        if (!reducedMotion) for (const [i, c] of coins.entries()) c.rush = performance.now() + i * 35;
        await pause(900);
        await userSays('I just paid for early access');
        await pause(300);
        // The static site (Stripe Payment Link) has no place number; the prototype server does.
        const place = Number.isInteger(position) && position > 0 ? ` You're #${position}.` : '';
        await stashSays(`*You're in* 🎉${place}\nI'll message you here when the beta opens. Your 3 months free start when I launch.`, 1000);
      });
    },
    /** Show the same chat in the other app: a half turn, swap the screen while it faces away. */
    setApp(next) {
      if (!APPS[next] || chat.skin.name === next) return;
      if (reducedMotion) { chat.setApp(next); return; }
      spinVel = 0.24;
      glowBoost = Math.max(glowBoost, 0.2);
      setTimeout(() => chat.setApp(next), 260);
    },
    dispose() {
      running = false;
      ro.disconnect();
      io.disconnect();
      renderer.dispose();
    },
  };
}
