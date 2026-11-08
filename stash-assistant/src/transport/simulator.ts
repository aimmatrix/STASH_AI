// The simulator transport is the outbox plus SSE, and it is always on: every
// outbound message is recorded (transport/outbox.ts) and pushed to the chat
// page (server/sse.ts) whatever else happens. Sending "through" the simulator
// therefore has nothing left to do but report success.
import type { OutboundMessage, Transport } from '../types';

export const simulatorTransport: Transport = {
  async send(): Promise<OutboundMessage['delivery']> {
    return { channel: 'simulator', ok: true };
  },
};
