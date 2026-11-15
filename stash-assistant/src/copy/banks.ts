// Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the words for more than one bank. One or two short plain sentences each, one question at most.

/** "link another bank": the add-a-bank link page. */
export function addLink(url: string): string {
  return `Here's your link to add another bank. It takes a minute:\n${url}`;
}

/** The person already has MAX_BANKS banks. */
export function tooMany(max: number): string {
  return `You can link up to ${max} banks. Reply "remove" and a bank's name to make room for another.`;
}

/** A new bank was added beside the others. */
export function bankAdded(label: string): string {
  return `${label} is linked too. I'll read it alongside your other bank from now on.`;
}

/** The same bank was linked again: the new connection replaced the old one. */
export function bankReplaced(label: string): string {
  return `${label} was already linked, so I've swapped in the new connection.`;
}

/** "my banks": one line per bank with its state. */
export function banksList(rows: { label: string; working: boolean }[]): string {
  if (rows.length === 0) return 'You have no bank linked right now. Reply "add a bank" to link one.';
  return `Your banks:\n${rows.map((r) => `• ${r.label}: ${r.working ? 'working' : 'needs reconnecting'}`).join('\n')}`;
}

/** "remove Monzo": the one confirmation question. */
export function removeAsk(label: string): string {
  return `Are you sure? Reply REMOVE to disconnect ${label}.`;
}

/** "remove bank" with several banks and no name: which one. */
export function removeWhich(labels: string[]): string {
  const opts = labels.map((l) => `"remove ${l}"`);
  const list = opts.length === 2 ? `${opts[0]} or ${opts[1]}` : `${opts.slice(0, -1).join(', ')} or ${opts[opts.length - 1]}`;
  return `Which bank should I disconnect? Reply ${list}.`;
}

/** Removed. The payments already stored stay. */
export function removeDone(label: string, o: { revokeFailed: boolean }): string {
  const tail = o.revokeFailed ? " I couldn't reach the bank, so please remove Stash in your banking app too." : ' Your past payments stay.';
  return `Done, ${label} is disconnected.${tail}`;
}

/** Removed the last bank with BANK_REQUIRED=1: Stash needs a bank, and here is a link. */
export function removeDoneNeedBank(label: string, url: string): string {
  return `${label} is disconnected. Stash needs a bank to work, so link one here when you're ready:\n${url}`;
}

/** A plain no to "Reply REMOVE". */
export function removeKept(label: string): string {
  return `OK, ${label} stays connected.`;
}
