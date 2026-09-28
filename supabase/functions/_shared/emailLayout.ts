// The one HTML layout every product email is drawn in (sendRawProductEmail in
// email.ts). Pure, with no Deno or network imports, so the jest suite renders
// it directly (__tests__/emailLayout.test.ts).
//
// Callers pass plain paragraphs, and the plain-text part is built from the
// same strings, so two conventions the copy already follows get richer markup
// here instead of new fields on every caller:
//   - a run of "1. Title. Details" paragraphs becomes a numbered list, with the
//     first sentence as the item title;
//   - a paragraph equal to FOUNDER_SIGNATURE becomes the sign-off under the
//     button.
//
// Colours are the app's (constants/designTokens.ts): navy header, emerald
// accent, near-black label on the green button. The email is light by default
// because Gmail ignores prefers-color-scheme and recolours emails itself: a
// light email comes out readable and a dark one can end up with dark text on a
// dark background. Clients that honour prefers-color-scheme (Apple Mail, iOS
// Mail, Outlook for Mac) get the app's dark theme from the <style> block.
// Everything the email needs in order to read correctly is inline, so a client
// that drops the <style> block still shows the whole light design. There are
// deliberately no background images: Gmail's dark mode recolours text but not
// images, so a background image can leave dark text on it.

export const FOUNDER_NAME = 'Muhammad Usman';
export const FOUNDER_ROLE = 'Founder, Stash AI';
/** A paragraph equal to this is drawn as the sign-off, not as body text. */
export const FOUNDER_SIGNATURE = `${FOUNDER_NAME}, ${FOUNDER_ROLE}`;

const LOGO_URL = 'https://stashai.co.uk/img/logo-128.png';
const COMPANY_LINE = 'Stash AI Ltd · Company no. 17428170';
const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// Light palette. The dark overrides live in STYLE_BLOCK.
const C = {
    page: '#eef1f5',
    card: '#ffffff',
    cardBorder: '#e3e8ef',
    hero: '#0b1220',
    heroText: '#f5f3ee',
    ink: '#0b1220',
    text: '#3f4a5c',
    muted: '#6b778a',
    faint: '#8493a8',
    panel: '#f6f8fb',
    rule: '#e6eaf0',
    badge: '#e3f7ef',
    badgeText: '#047857',
    accent: '#10b981',
    onAccent: '#04140e',
} as const;

const STYLE_BLOCK = `<style>
@media (max-width:600px){
.sx-outer{padding:12px 8px 24px !important}
.sx-pad{padding-left:24px !important;padding-right:24px !important}
.sx-h1{font-size:24px !important}
.sx-row{padding:16px 14px !important}
}
@media (prefers-color-scheme:dark){
.sx-page{background:#05080f !important}
.sx-card{background:#121b2c !important;border-color:#1c2638 !important}
.sx-text{color:#aab4c3 !important}
.sx-ink{color:#f2f0ea !important}
.sx-muted{color:#8493a8 !important}
.sx-panel{background:#0e1624 !important;border-color:#1c2638 !important}
.sx-rule{border-color:#1c2638 !important}
.sx-badge{background:#0f3a2c !important;color:#34d399 !important}
.sx-foot,.sx-foot a{color:#66748c !important}
}
</style>`;

export function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export type ListItem = { n: string; title: string; body: string };
export type EmailBlock =
    | { kind: 'paragraph'; text: string }
    | { kind: 'list'; items: ListItem[] };

const NUMBERED = /^(\d{1,2})\.\s+([\s\S]+)$/;
// First sentence, allowing a closing quote after the stop: `Ask "what if?".`
const FIRST_SENTENCE = /^([\s\S]+?[.?!]["'”’]?)\s+([\s\S]+)$/;

function toListItem(n: string, rest: string): ListItem {
    const split = FIRST_SENTENCE.exec(rest);
    if (!split) return { n, title: rest.trim(), body: '' };
    // A title reads as a label, so its full stop goes; a ? or ! stays.
    return { n, title: split[1].replace(/\.$/, ''), body: split[2].trim() };
}

/**
 * Groups the paragraphs into blocks and pulls out the sign-off. Consecutive
 * numbered paragraphs form one list.
 */
export function layoutBlocks(paragraphs: string[]): { blocks: EmailBlock[]; signed: boolean } {
    const blocks: EmailBlock[] = [];
    let signed = false;
    for (const p of paragraphs) {
        if (p.trim() === FOUNDER_SIGNATURE) {
            signed = true;
            continue;
        }
        const numbered = NUMBERED.exec(p.trim());
        if (numbered) {
            const item = toListItem(numbered[1], numbered[2]);
            const last = blocks[blocks.length - 1];
            if (last && last.kind === 'list') last.items.push(item);
            else blocks.push({ kind: 'list', items: [item] });
            continue;
        }
        blocks.push({ kind: 'paragraph', text: p });
    }
    return { blocks, signed };
}

function renderParagraph(text: string): string {
    return `<p class="sx-text" style="margin:0 0 18px;font-family:${FONT};font-size:16px;line-height:1.65;color:${C.text}">${escapeHtml(text)}</p>`;
}

function renderList(items: ListItem[]): string {
    const rows = items.map((item, i) => {
        const divider = i === 0 ? '' : `border-top:1px solid ${C.rule};`;
        const body = item.body
            ? `<div class="sx-text" style="margin-top:4px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.text}">${escapeHtml(item.body)}</div>`
            : '';
        return `<tr><td class="sx-rule sx-row" style="${divider}padding:18px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="28" valign="top" style="width:28px;padding-top:1px"><div class="sx-badge" style="width:28px;height:28px;border-radius:14px;background:${C.badge};color:${C.badgeText};font-family:${FONT};font-size:13px;font-weight:700;line-height:28px;text-align:center">${escapeHtml(item.n)}</div></td>
<td valign="top" style="padding-left:14px">
<div class="sx-ink" style="font-family:${FONT};font-size:16px;font-weight:600;line-height:1.4;color:${C.ink}">${escapeHtml(item.title)}</div>
${body}
</td></tr></table>
</td></tr>`;
    }).join('\n');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sx-panel" style="margin:4px 0 22px;background:${C.panel};border:1px solid ${C.rule};border-radius:16px;border-collapse:separate">
${rows}
</table>`;
}

function renderButton(cta: string, url: string): string {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px"><tr>
<td align="center" bgcolor="${C.accent}" style="background:${C.accent};border-radius:999px">
<a href="${escapeHtml(url)}" target="_blank" style="display:block;padding:16px 24px;font-family:${FONT};font-size:16px;font-weight:700;line-height:1.2;color:${C.onAccent};text-decoration:none;border-radius:999px">${escapeHtml(cta)}&nbsp;&rarr;</a>
</td></tr></table>`;
}

function renderSignature(): string {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px"><tr>
<td class="sx-rule" style="border-top:1px solid ${C.rule};padding-top:24px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="width:40px"><div style="width:40px;height:40px;border-radius:20px;background:${C.hero};color:#34d399;font-family:${FONT};font-size:14px;font-weight:700;line-height:40px;text-align:center">MU</div></td>
<td valign="middle" style="padding-left:12px">
<div class="sx-ink" style="font-family:${FONT};font-size:15px;font-weight:600;line-height:1.4;color:${C.ink}">${escapeHtml(FOUNDER_NAME)}</div>
<div class="sx-muted" style="font-family:${FONT};font-size:14px;line-height:1.4;color:${C.muted}">${escapeHtml(FOUNDER_ROLE)}</div>
</td></tr></table>
</td></tr></table>`;
}

export function renderEmailHtml(args: {
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaUrl: string;
    unsubscribeUrl: string | null;
}): string {
    const { blocks, signed } = layoutBlocks(args.paragraphs);
    const body = blocks
        .map((b) => (b.kind === 'list' ? renderList(b.items) : renderParagraph(b.text)))
        .join('\n');

    // The inbox preview line. Without it, clients preview the header text
    // ("Stash AI A few days of…"). The trailing filler stops them running on
    // into the heading once the first paragraph is used up.
    const firstParagraph = blocks.find((b) => b.kind === 'paragraph');
    const preheader = firstParagraph && firstParagraph.kind === 'paragraph' ? firstParagraph.text : args.heading;
    const filler = '&#847;&zwnj;&nbsp;'.repeat(40);

    // href values are escaped too: the unsubscribe URL carries `?u=…&sig=…`,
    // and a bare `&` in an attribute is an invalid character reference that
    // some mail clients mangle. `&amp;` is the correct encoding and every
    // parser decodes it back to `&` before the request is made. The plain-text
    // part and the List-Unsubscribe header keep the raw URL — neither is HTML.
    const reason = args.unsubscribeUrl
        ? `You're getting this because you signed up for Stash AI. <a href="${escapeHtml(args.unsubscribeUrl)}" style="color:${C.faint};text-decoration:underline">Unsubscribe</a>`
        : 'This is an account notification about your Stash AI account.';

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(args.heading)}</title>
${STYLE_BLOCK}
</head>
<body class="sx-page" style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(preheader)}${filler}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sx-page" style="background:${C.page}">
<tr><td align="center" class="sx-outer" style="padding:32px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sx-card" style="max-width:560px;background:${C.card};border:1px solid ${C.cardBorder};border-radius:20px;border-collapse:separate;overflow:hidden">
<tr><td class="sx-pad" bgcolor="${C.hero}" style="background:${C.hero};padding:28px 36px 32px;border-radius:19px 19px 0 0">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><img src="${LOGO_URL}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0;border-radius:8px"></td>
<td valign="middle" style="padding-left:10px;font-family:${FONT};font-size:16px;font-weight:600;line-height:1;color:${C.heroText}">Stash AI</td>
</tr></table>
<h1 class="sx-h1" style="margin:28px 0 0;font-family:${FONT};font-size:28px;font-weight:700;line-height:1.2;letter-spacing:-0.02em;color:${C.heroText}">${escapeHtml(args.heading)}</h1>
</td></tr>
<tr><td class="sx-pad" style="padding:32px 36px 36px">
${body}
${renderButton(args.cta, args.ctaUrl)}
${signed ? renderSignature() : ''}
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr>
<td class="sx-foot" align="center" style="padding:24px 24px 0;font-family:${FONT};font-size:12px;line-height:1.7;color:${C.faint}">
${reason}<br>${COMPANY_LINE}
</td></tr></table>
</td></tr></table>
</body>
</html>`;
}
