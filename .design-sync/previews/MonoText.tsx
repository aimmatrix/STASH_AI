import React from 'react';
import { MonoText } from 'stash-rnw';

const Stage = ({ children }: { children: React.ReactNode }) => (
  <div style={{ background: '#0A0A0A', padding: 24, borderRadius: 16 }}>{children}</div>
);

/** Monospace text for amounts / IDs — the digits line up in a fixed-width face. */
export function Amount() {
  return (
    <Stage>
      <MonoText style={{ color: '#10B981', fontSize: 28, fontWeight: '700' }}>£8,420.00</MonoText>
    </Stage>
  );
}

/** A transaction reference / code rendered monospace. */
export function Reference() {
  return (
    <Stage>
      <MonoText style={{ color: '#E5E7EB', fontSize: 15 }}>txn_0f3a9c · 17 Jun 2026</MonoText>
    </Stage>
  );
}
