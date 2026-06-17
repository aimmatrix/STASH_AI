import React from 'react';
import { Skeleton } from 'stash-rnw';

// Pure-black stage maximises contrast for the #1A1A1A skeleton fill. The pulse
// animation (opacity 0.3↔0.7) is frozen in a still screenshot, so we pin
// opacity:1 — Skeleton spreads the `style` prop after its own animated opacity,
// so this wins and shows the block at full strength.
const Stage = ({ children, width = 300 }: { children: React.ReactNode; width?: number }) => (
  <div style={{ background: '#000', padding: 24, borderRadius: 16, width }}>{children}</div>
);
const Gap = ({ h = 10 }: { h?: number }) => <div style={{ height: h }} />;
const solid = { opacity: 1 } as const;

/** A single placeholder bar — the base primitive. */
export function Pulse() {
  return (
    <Stage>
      <Skeleton width={220} height={20} radius={6} style={solid} />
    </Stage>
  );
}

/** Stacked lines with a shorter last line — a text block loading state. */
export function TextLines() {
  return (
    <Stage>
      <Skeleton width={'100%'} height={14} radius={4} style={solid} />
      <Gap />
      <Skeleton width={'100%'} height={14} radius={4} dim style={solid} />
      <Gap />
      <Skeleton width={'60%'} height={14} radius={4} dim style={solid} />
    </Stage>
  );
}

/** A circular avatar placeholder (radius = size / 2). */
export function Avatar() {
  return (
    <Stage width={120}>
      <Skeleton width={56} height={56} radius={28} style={solid} />
    </Stage>
  );
}

/** A list-row composition: avatar + title + subtitle, mirroring a real card. */
export function Card() {
  return (
    <Stage>
      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Skeleton width={44} height={44} radius={22} style={solid} />
        <div style={{ flex: 1 }}>
          <Skeleton width={'70%'} height={14} radius={4} style={solid} />
          <Gap h={8} />
          <Skeleton width={'45%'} height={12} radius={4} dim style={solid} />
        </div>
      </div>
    </Stage>
  );
}
