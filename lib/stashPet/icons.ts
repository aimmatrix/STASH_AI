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
  sport: P('M15 1 h10 v30 h-10 Z', '#a3e635') + P(DOT(20, 16, 7), '#0b1220'),
  classic: P('M15 1 h10 v30 h-10 Z', '#92400e') + P(DOT(20, 16, 8), '#fde68a'),
  smart: P('M15 1 h10 v30 h-10 Z', '#111827') + P('M12 8 h16 v16 h-16 Z', '#34d399'),
  diamond: P('M15 1 h10 v30 h-10 Z', '#e5e7eb') + P('M20 6 L28 16 L20 26 L12 16 Z', '#7dd3fc'),
};

export function stashItemIconXml(id: string): string | null {
    const inner = ICON[id];
    return inner ? `<svg viewBox="0 0 40 32" xmlns="http://www.w3.org/2000/svg">${inner}</svg>` : null;
}
