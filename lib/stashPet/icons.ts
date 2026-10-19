// Shop icons for Stash's wearables, drawn in a 40 x 32 view box (from the playground).
// Rendered with react-native-svg's SvgXml. Shell, light and face tiles are drawn
// live, not from here.

const TEE = 'M12 4 L4 10 L8 16 L12 14 L12 30 L28 30 L28 14 L32 16 L36 10 L28 4 C26 8 14 8 12 4 Z';
const DOT = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
const P = (d: string, f: string) => `<path d="${d}" fill="${f}"/>`;
const ICON: Record<string, string> = {
  bow: P('M20 16 L6 6 L6 26 Z M20 16 L34 6 L34 26 Z', '#f472b6') + P(DOT(20, 16, 4), '#db2777'),
  beanie: P('M6 24 C6 4 34 4 34 24 Z', '#f97316') + P('M4 20 h32 v8 h-32 Z', '#c2410c') + P(DOT(20, 4, 3.5), '#fdba74'),
  cap: P('M4 22 C4 6 28 6 28 22 Z', '#2563eb') + P('M24 18 h14 v4 h-14 Z', '#1e3a8a'),
  bucket: P('M10 20 L13 6 L27 6 L30 20 Z', '#84cc16') + P('M3 19 h34 v6 h-34 Z', '#4d7c0f'),
  headphones: P('M5 22 C5 0 35 0 35 22 L31 22 C31 5 9 5 9 22 Z', '#1f2937') + P('M2 15 h9 v13 h-9 Z M29 15 h9 v13 h-9 Z', '#f43f5e'),
  crown: P('M6 26 L8 6 L15 15 L20 3 L25 15 L32 6 L34 26 Z', '#fbbf24') + P(DOT(20, 20, 2.6), '#ef4444'),
  tee: P(TEE, '#10b981') + P(DOT(20, 17, 3.5), '#fbbf24'),
  stripes: P(TEE, '#f8fafc') + P('M12 13 h16 v3 h-16 Z M12 19 h16 v3 h-16 Z M12 25 h16 v3 h-16 Z', '#1e3a8a'),
  hawaiian: P(TEE, '#f97316') + P(DOT(16, 16, 2.5) + ' ' + DOT(24, 22, 2.5) + ' ' + DOT(17, 26, 2), '#fde68a'),
  hoodie: P(TEE, '#64748b') + P('M14 20 h12 v7 h-12 Z', '#475569'),
  varsity: P(TEE, '#1e3a8a') + P('M12 27 h16 v3 h-16 Z', '#f8fafc'),
  suit: P(TEE, '#111827') + P('M18 8 h4 l1 14 l-3 4 l-3 -4 Z', '#dc2626'),
  bowtie: P('M20 16 L6 8 L6 24 Z M20 16 L34 8 L34 24 Z', '#f43f5e') + P(DOT(20, 16, 3.5), '#be123c'),
  scarf: P('M4 8 C14 14 26 14 36 8 L36 16 C26 22 14 22 4 16 Z', '#10b981') + P('M24 16 h7 v14 h-7 Z', '#047857'),
  chain: P('M4 4 C10 22 30 22 36 4 L33 4 C28 18 12 18 7 4 Z', '#fbbf24') + P(DOT(20, 23, 5), '#fbbf24'),
  chain67: '<path d="M5 3 C9 18 31 18 35 3" fill="none" stroke="#e5e7eb" stroke-width="2.4" stroke-dasharray="2.2 1.3"/><rect x="10.5" y="14" width="19" height="15" rx="3.5" fill="#fbbf24"/><text x="20" y="25.6" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="11" fill="#78350f">67</text>',
  matcha: '<rect x="10" y="5" width="20" height="4" rx="2" fill="#cbd5e1"/><path d="M12 9 h16 l-.8 6 h-14.4 Z" fill="#e2e8f0" opacity=".7"/><path d="M12.8 15 h14.4 l-.9 8 h-12.6 Z" fill="#84cc16"/><path d="M13.7 23 h12.6 l-.8 7 h-11 Z" fill="#f4f1e6"/><path d="M22 6 L27 0" stroke="#34d399" stroke-width="2.6" stroke-linecap="round"/>',
  boba: '<rect x="10" y="5" width="20" height="4" rx="2" fill="#cbd5e1"/><path d="M12 9 h16 l-2.2 21 h-11.6 Z" fill="#c08457"/><circle cx="16" cy="27" r="1.8" fill="#1f1308"/><circle cx="20" cy="26" r="1.8" fill="#1f1308"/><circle cx="24" cy="27" r="1.8" fill="#1f1308"/><circle cx="18" cy="23.5" r="1.8" fill="#1f1308"/><circle cx="22.5" cy="23.5" r="1.8" fill="#1f1308"/><path d="M22 6 L26 0" stroke="#f472b6" stroke-width="3.4" stroke-linecap="round"/>',
  coin: '<circle cx="20" cy="16" r="12" fill="#fbbf24"/><circle cx="20" cy="16" r="8.5" fill="none" stroke="#b45309" stroke-width="1.6"/><text x="20" y="20.6" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="12" fill="#92400e">£</text>',
  balloon: '<ellipse cx="20" cy="12" rx="9" ry="10.5" fill="#fb7185"/><path d="M18.5 22.5 h3 l-1.5 2.5 Z" fill="#e11d48"/><path d="M20 25 C17 28 23 29 20 32" fill="none" stroke="#cbd5e1" stroke-width="1.4"/>',
  backpack: P('M10 4 h20 a6 6 0 0 1 6 6 v20 h-32 v-20 a6 6 0 0 1 6 -6 Z', '#f59e0b') + P('M12 18 h16 v8 h-16 Z', '#b45309'),
  cape: P('M12 4 L28 4 L36 28 C26 31 14 31 4 28 Z', '#8b5cf6'),
  wings: P('M20 16 C10 2 0 6 2 16 C4 24 14 22 20 18 Z M20 16 C30 2 40 6 38 16 C36 24 26 22 20 18 Z', '#bae6fd'),
  jetpack: P('M6 3 h10 v22 h-10 Z M24 3 h10 v22 h-10 Z', '#94a3b8') + P('M7 25 L11 31 L15 25 Z M25 25 L29 31 L33 25 Z', '#f97316'),
  bumbag: P('M0 15 h40 v4 h-40 Z', '#1f2937') + P('M10 10 h20 a4 4 0 0 1 4 4 v8 a4 4 0 0 1 -4 4 h-20 a4 4 0 0 1 -4 -4 v-8 a4 4 0 0 1 4 -4 Z', '#ec4899'),
  crossbody: P('M4 2 L30 18 L28 21 L2 5 Z', '#7c2d12') + P('M20 15 h18 v15 h-18 Z', '#a16207'),
  moneysack: P('M8 24 C8 14 14 10 20 10 C26 10 32 14 32 24 C32 32 8 32 8 24 Z', '#d6b37a') + P('M15 10 h10 l-2 -6 h-6 Z', '#a16207') + '<text x="20" y="27" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="10" fill="#78350f">£</text>',
  round: '<circle cx="10" cy="16" r="6.5" fill="none" stroke="#f59e0b" stroke-width="2.4"/><circle cx="30" cy="16" r="6.5" fill="none" stroke="#f59e0b" stroke-width="2.4"/><path d="M16.5 15 h7" stroke="#f59e0b" stroke-width="2"/>',
  star: P('M10 7 L12.5 13 L18 13 L13.5 16.5 L15.5 22.5 L10 19 L4.5 22.5 L6.5 16.5 L2 13 L7.5 13 Z M30 7 L32.5 13 L38 13 L33.5 16.5 L35.5 22.5 L30 19 L24.5 22.5 L26.5 16.5 L22 13 L27.5 13 Z', '#f472b6'),
  shades: P('M2 10 h15 v11 h-15 Z M23 10 h15 v11 h-15 Z M17 13 h6 v2 h-6 Z', '#111827'),
  visor: P('M2 11 h36 v10 h-36 Z', '#22d3ee') + P('M6 13 h10 v2 h-10 Z', '#ffffff'),
  // the Pro set (free for Pro users)
  halo: '<ellipse cx="20" cy="16" rx="16" ry="6" fill="none" stroke="#fbbf24" stroke-width="3.4"/><ellipse cx="20" cy="16" rx="16" ry="6" fill="none" stroke="#fde68a" stroke-width="1.2"/>',
  wizard: P('M8 26 L22 2 L30 26 Z', '#6d28d9') + P('M3 25 h34 v5 h-34 Z', '#3b0764') + P('M8 22 h22 v3 h-22 Z', '#fbbf24') + P(DOT(18, 15, 1.6) + ' ' + DOT(23, 9, 1.3) + ' ' + DOT(14, 20, 1.2), '#fde047'),
  viking: P('M6 24 C6 8 34 8 34 24 Z', '#cbd5e1') + P('M5 21 h30 v4 h-30 Z', '#c08a0c') + P('M7 18 C2 16 1 8 3 3 C5 9 8 12 11 14 Z M33 18 C38 16 39 8 37 3 C35 9 32 12 29 14 Z', '#f5ecd7'),
  cowboy: P('M12 20 C12 6 28 6 28 20 Z', '#7a4a22') + P('M12 17 h16 v3 h-16 Z', '#3f2a14') + P('M1 18 C8 26 32 26 39 18 C33 22 7 22 1 18 Z', '#7a4a22'),
  aviators: '<path d="M3 11 h14 c0 7 -3 11 -8 11 c-4 0 -6 -5 -6 -11 Z M23 11 h14 c0 6 -2 11 -6 11 c-5 0 -8 -4 -8 -11 Z" fill="#9a3412" stroke="#e9b949" stroke-width="1.8"/><path d="M17 12 h6 M17 15 h6" stroke="#e9b949" stroke-width="1.6"/>',
  galaxy: P(TEE, '#2e1065') + P(DOT(15, 14, 1.2) + ' ' + DOT(25, 20, 1.1) + ' ' + DOT(18, 25, 1) + ' ' + DOT(27, 12, 1), '#ffffff') + P('M20 13 L21.5 17 L25.5 17 L22.3 19.4 L23.5 23.5 L20 21 L16.5 23.5 L17.7 19.4 L14.5 17 L18.5 17 Z', '#fde047'),
  tracksuit: P(TEE, '#111827') + P('M12 14 h2 v16 h-2 Z M26 14 h2 v16 h-2 Z M19.5 8 h1 v22 h-1 Z', '#c9a227'),
  icechain: '<path d="M4 3 C8 20 32 20 36 3" fill="none" stroke="#e5e7eb" stroke-width="2.6" stroke-dasharray="2.4 1.2"/><circle cx="20" cy="23" r="6.5" fill="none" stroke="#e5e7eb" stroke-width="2"/><path d="M20 18 L24 23 L20 28 L16 23 Z" fill="#bae6fd"/>',
  trophy: P('M11 3 h18 v6 c0 6 -4 9 -9 9 c-5 0 -9 -3 -9 -9 Z', '#f5c542') + P('M18 18 h4 v6 h-4 Z M13 25 h14 v4 h-14 Z', '#d4a017') + '<path d="M11 5 h-5 c0 5 3 7 6 7 M29 5 h5 c0 5 -3 7 -6 7" fill="none" stroke="#f5c542" stroke-width="2"/>',
  goldpack: P('M10 4 h20 a6 6 0 0 1 6 6 v20 h-32 v-20 a6 6 0 0 1 6 -6 Z', '#111827') + P('M12 18 h16 v8 h-16 Z', '#c9a227'),
  designer: '<path d="M8 12 C10 2 30 2 32 12" fill="none" stroke="#e9b949" stroke-width="2" stroke-dasharray="2 1.2"/>' + P('M6 12 h28 v17 h-28 Z', '#111111') + P('M6 12 h28 v6 h-28 Z', '#262626') + P(DOT(20, 18, 2.2), '#e9b949'),
  goldwatch: P('M15 1 h10 v30 h-10 Z', '#c9a227') + P(DOT(20, 16, 8), '#e9b949') + P(DOT(20, 16, 6), '#111827'),
  // the invite reward: a friend signs up with your code
  propeller: P('M6 24 C6 10 34 10 34 24 Z', '#3b82f6') + P('M6 24 C6 14 14 11 20 11 L20 24 Z', '#ef4444') + P('M20 11 C26 11 34 14 34 24 L20 24 Z', '#22c55e') + P('M19 4 h2 v8 h-2 Z', '#f8fafc') + P('M9 3 h11 v2 h-11 Z', '#ef4444') + P('M20 3 h11 v2 h-11 Z', '#3b82f6'),
  // the founder's set (only ever shown to the account that owns it)
  foundercap: P('M4 22 C4 6 28 6 28 22 Z', '#0a0d0b') + P('M24 18 h14 v4 h-14 Z', '#050605') + P('M24 21.2 h14 v0.8 h-14 Z', '#22c55e') + P('M9 9 h1.4 v9 h-1.4 Z M14 7 h1.4 v12 h-1.4 Z M19 8 h1.4 v8 h-1.4 Z', '#22c55e'),
  founderjacket: P(TEE, '#0a0d0b') + P('M14 8 h1.4 v14 h-1.4 Z M19 12 h1.4 v16 h-1.4 Z M24.6 8 h1.4 v10 h-1.4 Z', '#22c55e') + P('M23 18 h4 v3 h-4 Z', '#fbbf24'),
  foundershades: '<ellipse cx="11" cy="16" rx="8" ry="5" fill="#020403" stroke="#0b0b0c" stroke-width="1.6"/><ellipse cx="29" cy="16" rx="8" ry="5" fill="#020403" stroke="#0b0b0c" stroke-width="1.6"/><path d="M19 14.5 h2" stroke="#0b0b0c" stroke-width="1.6"/><path d="M8 12.5 v6 M12 13 v5 M26 12.5 v6 M31 13 v4" stroke="#22c55e" stroke-width="1.3"/>',
  sport: P('M15 1 h10 v30 h-10 Z', '#a3e635') + P(DOT(20, 16, 7), '#0b1220'),
  classic: P('M15 1 h10 v30 h-10 Z', '#92400e') + P(DOT(20, 16, 8), '#fde68a'),
  smart: P('M15 1 h10 v30 h-10 Z', '#111827') + P('M12 8 h16 v16 h-16 Z', '#34d399'),
  diamond: P('M15 1 h10 v30 h-10 Z', '#e5e7eb') + P('M20 6 L28 16 L20 26 L12 16 Z', '#7dd3fc'),
  party: P('M20 2 L30 28 L10 28 Z', '#f472b6') + P('M14 18 L26 10 L27 13 L13 21 Z M12 25 L28 17 L29 20 L11 28 Z', '#fde047') + P(DOT(20, 3, 3), '#fde047'),
  beret: P('M3 20 C3 10 37 8 37 18 C37 24 3 26 3 20 Z', '#b91c1c') + P('M19 6 h3 v4 h-3 Z', '#b91c1c'),
  chef: P('M10 30 h20 v-8 h-20 Z', '#e2e8f0') + P(DOT(13, 15, 7) + ' ' + DOT(20, 11, 8) + ' ' + DOT(27, 15, 7), '#f8fafc'),
  tophat: P('M4 26 h32 v3 h-32 Z', '#111827') + P('M11 4 h18 v22 h-18 Z', '#111827') + P('M11 20 h18 v3 h-18 Z', '#dc2626'),
  flowercrown: P('M3 22 C12 28 28 28 37 22 L37 24 C28 30 12 30 3 24 Z', '#16a34a') + P(DOT(9, 21, 4), '#f9a8d4') + P(DOT(17, 24, 4), '#fde047') + P(DOT(25, 24, 4), '#ffffff') + P(DOT(32, 21, 4), '#c4b5fd'),
  tiedye: P(TEE, '#f472b6') + P(DOT(20, 18, 7), '#fde047') + P(DOT(20, 18, 4), '#60a5fa'),
  football: P(TEE, '#16a34a') + '<text x="20" y="25" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="11" fill="#f8fafc">10</text>',
  denim: P(TEE, '#3b6ea5') + P('M15 13 h5 v5 h-5 Z M21 13 h5 v5 h-5 Z', '#f59e0b'),
  puffer: P(TEE, '#0ea5e9') + P('M12 13 h16 v2 h-16 Z M12 19 h16 v2 h-16 Z M12 25 h16 v2 h-16 Z', '#0369a1'),
  bandana: P('M6 6 L34 6 L20 26 Z', '#dc2626') + P(DOT(14, 10, 1.6) + ' ' + DOT(20, 13, 1.6) + ' ' + DOT(26, 10, 1.6) + ' ' + DOT(20, 19, 1.6), '#ffffff'),
  medal: P('M12 2 L18 16 L22 16 L16 2 Z', '#2563eb') + P('M28 2 L22 16 L18 16 L24 2 Z', '#dc2626') + P(DOT(20, 22, 8), '#fbbf24') + '<text x="20" y="26" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="10" fill="#7c4a03">1</text>',
  pearls: P(DOT(8, 8, 2.6) + ' ' + DOT(11, 14, 2.6) + ' ' + DOT(15, 19, 2.6) + ' ' + DOT(20, 21, 2.6) + ' ' + DOT(25, 19, 2.6) + ' ' + DOT(29, 14, 2.6) + ' ' + DOT(32, 8, 2.6), '#fdf8f2'),
  receipt: P('M13 2 h14 v28 l-2.3 -2 l-2.3 2 l-2.3 -2 l-2.3 2 l-2.3 -2 l-2.5 2 Z', '#fafaf9') + P('M16 7 h8 v2 h-8 Z M16 12 h6 v2 h-6 Z M16 17 h8 v2 h-8 Z', '#a8a29e'),
  icecream: P('M14 15 L26 15 L20 31 Z', '#d6a061') + P(DOT(20, 12, 6.5), '#f9a8d4') + P(DOT(20, 5, 5), '#a7f3d0'),
  coffee: P('M12 6 h16 l-2 24 h-12 Z', '#f8fafc') + P('M12.8 14 h14.4 l-0.6 8 h-13.2 Z', '#92400e') + P('M11 3 h18 v4 h-18 Z', '#1f2937'),
  piggy: P('M6 18 C6 10 14 7 21 7 C29 7 34 12 34 18 C34 25 28 28 20 28 C12 28 6 25 6 18 Z', '#f9a8d4') + P('M30 14 h6 v7 h-6 Z', '#f472b6') + P('M17 6 h7 v2 h-7 Z', '#111827') + P(DOT(26, 14, 1.4), '#111827'),
  phone: P('M13 2 h14 a3 3 0 0 1 3 3 v22 a3 3 0 0 1 -3 3 h-14 a3 3 0 0 1 -3 -3 v-22 a3 3 0 0 1 3 -3 Z', '#111827') + P('M12.5 6 h15 v19 h-15 Z', '#0b1220') + P('M14 20 L18 15 L21 18 L26 11', '#0b1220') + '<path d="M14 20 L18 15 L21 18 L26 11" fill="none" stroke="#34d399" stroke-width="2"/>',
  skateboard: P('M14 3 h12 a4 4 0 0 1 4 4 v18 a4 4 0 0 1 -4 4 h-12 a4 4 0 0 1 -4 -4 v-18 a4 4 0 0 1 4 -4 Z', '#a78bfa') + P(DOT(12, 8, 2.4) + ' ' + DOT(28, 8, 2.4) + ' ' + DOT(12, 24, 2.4) + ' ' + DOT(28, 24, 2.4), '#fde68a'),
  guitar: P(DOT(16, 23, 8) + ' ' + DOT(20, 15, 6), '#c2763a') + P('M21 2 h4 v14 h-4 Z', '#3f2a1d') + P(DOT(17, 21, 2.4), '#1c1008'),
  tote: P('M8 12 h24 v18 h-24 Z', '#ece4d4') + '<path d="M14 12 C14 4 26 4 26 12" fill="none" stroke="#ece4d4" stroke-width="2.4"/>' + '<text x="20" y="24" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="6.5" fill="#10b981">STASH</text>',
  hearts: P('M10 22 C2 16 4 9 10 12 C16 9 18 16 10 22 Z M30 22 C22 16 24 9 30 12 C36 9 38 16 30 22 Z', '#ef4444') + P('M17 13 h6 v2 h-6 Z', '#ef4444'),
  goggles: P('M3 11 h34 a3 3 0 0 1 3 3 v4 a3 3 0 0 1 -3 3 h-34 Z', '#2563eb') + P('M6 9 h28 a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -4 4 h-28 a4 4 0 0 1 -4 -4 v-6 a4 4 0 0 1 4 -4 Z', '#111827') + P('M8 11 h24 v10 h-24 Z', '#f97316'),
  beads: P(DOT(8, 16, 3.2), '#f472b6') + P(DOT(14, 22, 3.2), '#fde047') + P(DOT(20, 24, 3.2), '#60a5fa') + P(DOT(26, 22, 3.2), '#34d399') + P(DOT(32, 16, 3.2), '#a78bfa') + P(DOT(20, 8, 3.2), '#fb923c'),
  fitband: P('M15 1 h10 v30 h-10 Z', '#1f2937') + P('M13 11 h14 v10 h-14 Z', '#0b0f19') + P(DOT(24, 13, 1.4), '#34d399')
};

export function stashItemIconXml(id: string): string | null {
    const inner = ICON[id];
    return inner ? `<svg viewBox="0 0 40 32" xmlns="http://www.w3.org/2000/svg">${inner}</svg>` : null;
}
