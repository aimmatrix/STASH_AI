// "Back to WhatsApp" / "Back to iMessage" on the link and pay pages (stashai.co.uk look, owner 24 Nov 2026).
//
// Opens the person's chat with Stash and types nothing: a person who is already signed up must not send "Hi Stash" by accident
// (routes.ts startLink, the sign-up button, does prefill it). null when that app is not set up here, and then no button is drawn.
import type { Channel } from '../types';
import { twilioConfig } from '../transport/twilio';
import { loopConfig } from '../transport/loopmessage';

/** The href that opens a chat with Stash in `app`, or null. */
export function chatHref(env: Record<string, string | undefined>, app: Channel): string | null {
  if (app === 'whatsapp') {
    const wa = twilioConfig(env);
    const digits = wa?.from.replace(/\D/g, '') ?? '';
    return digits ? `https://wa.me/${digits}` : null;
  }
  const handle = loopConfig(env)?.handle?.replace(/\s+/g, '');
  return handle ? `sms:${handle}` : null;
}
