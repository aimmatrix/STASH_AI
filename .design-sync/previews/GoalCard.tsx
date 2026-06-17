import React from 'react';
import { GoalCard } from 'stash-rnw';

const Stage = ({ children }: { children: React.ReactNode }) => (
  <div style={{ background: '#0A0A0A', padding: 20, borderRadius: 16, width: 380 }}>{children}</div>
);

/** Capped savings still funding — amber "Funding..." state with the vault fill. */
export function Funding() {
  return (
    <Stage>
      <GoalCard name="Emergency Fund" current_amount={1500} cap_amount={3000} type="capped_savings" />
    </Stage>
  );
}

/** Capped savings at the cap — emerald "Locked & Fully Funded" with the redirect banner. */
export function FullyFunded() {
  return (
    <Stage>
      <GoalCard name="Holiday 2026" current_amount={2000} cap_amount={2000} type="capped_savings" />
    </Stage>
  );
}

/** Non-capped goal (sinking fund) — the standard progress-bar card. */
export function SinkingFund() {
  return (
    <Stage>
      <GoalCard name="New Laptop" current_amount={480} cap_amount={1200} type="sinking_fund" />
    </Stage>
  );
}
