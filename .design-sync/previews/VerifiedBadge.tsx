import React from 'react';
import { VerifiedBadge } from 'stash-rnw';

// Flex column + align-items:flex-start so the badge's own alignSelf:'flex-start'
// is honoured and the pill hugs its content instead of stretching full width.
const Stage = ({ children }: { children: React.ReactNode }) => (
  <div style={{ background: '#0A0A0A', padding: 24, borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>{children}</div>
);
const Name = ({ children }: { children: React.ReactNode }) => (
  <span style={{ color: '#fff', fontWeight: 700, fontSize: 16, fontFamily: 'Inter, system-ui, sans-serif' }}>
    {children}
  </span>
);

/** Small badge inline next to a name — its intended placement. */
export function NextToName() {
  return (
    <Stage>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Name>Alex Carter</Name>
        <VerifiedBadge isVerified size="sm" label="FOUNDER" />
      </div>
    </Stage>
  );
}

/** Medium size — for headers and profile cards. */
export function Medium() {
  return (
    <Stage>
      <VerifiedBadge isVerified size="md" label="FOUNDER" />
    </Stage>
  );
}

/** The 'TEAM' label variant for staff accounts. */
export function TeamLabel() {
  return (
    <Stage>
      <VerifiedBadge isVerified size="md" label="TEAM" />
    </Stage>
  );
}
