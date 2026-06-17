import React from 'react';
import { ProBadge } from 'stash-rnw';

// Flex column + align-items:flex-start so the pill hugs its content rather than
// stretching to the full card width in a non-flex parent.
const Stage = ({ children }: { children: React.ReactNode }) => (
  <div style={{ background: '#0A0A0A', padding: 24, borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>{children}</div>
);
const Name = ({ children }: { children: React.ReactNode }) => (
  <span style={{ color: '#fff', fontWeight: 700, fontSize: 16, fontFamily: 'Inter, system-ui, sans-serif' }}>
    {children}
  </span>
);

/** Small gold PRO pill inline next to a name — its intended placement. */
export function NextToName() {
  return (
    <Stage>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Name>Jordan Lee</Name>
        <ProBadge isPro size="sm" interactive={false} />
      </div>
    </Stage>
  );
}

/** Medium size — for headers and profile cards. */
export function Medium() {
  return (
    <Stage>
      <ProBadge isPro size="md" interactive={false} />
    </Stage>
  );
}
