import React from 'react';
import { HiddenAmount } from 'stash-rnw';

const Stage = ({ children }: { children: React.ReactNode }) => (
  <div style={{ background: '#0A0A0A', padding: 28, borderRadius: 16 }}>{children}</div>
);

/** Hero variant — sits next to the dashboard safe-to-spend amount; symbol stays, digits redacted. */
export function Hero() {
  return (
    <Stage>
      <HiddenAmount currencyCode="GBP" variant="hero" />
    </Stage>
  );
}

/** Inline variant — used inside the small Total Balance pill. */
export function Inline() {
  return (
    <Stage>
      <HiddenAmount currencyCode="USD" variant="inline" />
    </Stage>
  );
}

/** Currency symbol stays correct across currencies (inline). */
export function Currencies() {
  return (
    <Stage>
      <div style={{ display: 'flex', flexDirection: 'row', gap: 28, alignItems: 'center' }}>
        <HiddenAmount key="gbp" currencyCode="GBP" variant="inline" />
        <HiddenAmount key="eur" currencyCode="EUR" variant="inline" />
        <HiddenAmount key="usd" currencyCode="USD" variant="inline" />
      </div>
    </Stage>
  );
}
