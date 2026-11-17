// Hardening D2 (live probe 8.1): the words on the one page every dead token link shows (/link, /pay, /billing, /s, /verify). The same
// for every reason (unknown, expired, used, too long), so the page tells a prober nothing.
export const DEAD_LINK_TITLE = "This link isn't working";
export const DEAD_LINK_BODY = 'It may have expired. Go back to the message it came in and ask for a new one.';
