// Money that only moves between the user's OWN accounts is neither spending nor income (task 2.2).
//
// Real bank feeds show one move twice: as money out of one account and as money in to another. Read as separate payments
// they double the spending (a credit card bill AND the card's purchases) or invent income (the same £200 leaving savings and
// arriving in the current account). resolveMoves runs first in analyse() and re-reads such payments as 'transfer_own'
// (already ignored by spending, income and bills). It only looks at fields the sync stores on each payment (account, onCard)
// and at payments that came from a live bank (ids tl_/tlp_/mono_/plaid_); demo and persona histories carry neither, so nothing changes
// for them. Pure: no I/O, no clock.
//
// The rules, each named so they are easy to find and to change:
//  - OWN_PAIR_RULE: a payment out of one account and a payment in to ANOTHER of the user's accounts, the same amount, within
//    OWN_PAIR_WINDOW_DAYS of each other, and each the ONLY possible partner of the other, are one move. BOTH sides must look like
//    an own-account move: transfer wording or a sort code / account number, no shop, no person's name on either side, not a bill
//    or a standing order to a payee. A person never pairs with a non-person.
//  - CARD_PAYMENT_PAIR_RULE: a payment out to a card company and a payment-received credit on a card account of that company
//    (CARD_ISSUER_MATCH below), the same amount, when the credit lands up to CARD_CREDIT_LATE_DAYS after the payment (card
//    companies post it days later). A credit later than CARD_PAYMENT_WINDOW_DAYS still pairs: the payment, counted on its own
//    day while no credit had come, is then taken out again. When several payments and credits could fit, the closest pairs
//    are made first (weekly £100 payoffs each pair with their own credit; a credit inside the window wins over a late fit).
//  - CARD_PAYMENT_WAITING_RULE (cardPaymentWaits below, the one function for it): a payment out that names a card company
//    ('AMEX', 'BARCLAYCARD', 'MBNA', 'CREDIT CARD') when a card of that company is LINKED is the card being paid off: its
//    purchases are already counted. It is NOT counted while the card's credit may still arrive (CARD_PAYMENT_WINDOW_DAYS from the
//    day it left). If no credit came by then, it counts on its OWN day (in the week it was paid, which by then is over), so it
//    never lands in today's figures and never sets off an over-budget text late. With no card of that company linked it is the
//    only record of that spending and counts the day it lands. Never asked about, and never "a one-off" (questions.ts).
//    A bank's name alone ('LLOYDS', 'HALIFAX') waits only when a card of THAT bank is linked; otherwise, and once the wait is
//    over, it is a transfer to a bank and is asked about (UNMATCHED_TRANSFER_RULE). A bank's mortgage, loan, insurance or other
//    bill ('BARCLAYS MORTGAGE', 'HALIFAX LOAN', 'TESCO BANK CAR INSURANCE') never waits: it counts the day it lands.
//  - CARD_ISSUER_MATCH (cardMatches below): the company a payment names ('AMEX' = 'American Express') against the issuer the
//    bank lists for each linked card, both read from the ONE list of card companies and banks (INSTITUTIONS). Plain wording ('CREDIT CARD', 'CC PAYMENT') or a card whose issuer Stash does not know
//    could be either: it matches, so the payment waits (a late count, never a false alert).
//  - CARD_PAYMENT_CREDIT_RULE: money in to a credit card account whose wording is a payment received ('PAYMENT RECEIVED - THANK
//    YOU', 'DIRECT DEBIT PAYMENT') is the card being paid off, even when the payment out was not found. Any other credit on a
//    card is a refund.
//  - UNMATCHED_TRANSFER_RULE (unmatchedTransferOut below, the one function for it): a transfer out nothing pairs with is an own
//    move when it says so ('pot', 'saver', 'savings', 'ISA', 'round up'), spending when it is to a shop, a company, a bill, a
//    lender, a card company or a person, and otherwise Stash ASKS (own_or_spend): a plain transfer to a bank or building
//    society ('TO HALIFAX 12345678', 'NATIONWIDE') is asked about too, as it may be the user's own account there. While the question waits it COUNTS as spending
//    (UNCERTAIN_MONEY_RULE, engine/uncertain.ts), and is corrected when answered.
import { diffDays } from '../clock';
import { lookupMerchant } from '../fixtures/merchants';
import type { AnswerRule, IsoDay, Pence, Txn, TxnType } from '../types';
import { BILL_REFERENCE_WORDS, isCompanyName, isMonth, looksLikePerson, merchantName, REFUND_WORDS, slugKey } from './normalise';
import { provisionalTreatment } from './uncertain';
import { saysOwnMove } from '../bank/own';
/** brain/ownWordsTurn.ts OWN_WORDS_AUTO_KEY (kept here as a string so the engine does not import the brain). */
const OWN_WORDS_AUTO_KEY = '__own_account_words__';

/** A move between two of the user's accounts shows on both within this many days. */
export const OWN_PAIR_WINDOW_DAYS = 3;
/** A card company posts a payment on the card up to this many days after it left the account (and the payment is not counted meanwhile). */
export const CARD_PAYMENT_WINDOW_DAYS = 7;
/** A card's credit this late still pairs with its payment (which then stops counting); later than this it is another payment. Closest pairs are made first. */
export const CARD_CREDIT_LATE_DAYS = 14;

/** Payment types a transfer or a card payment can arrive as on the sending side. */
const SENDING_TYPES = new Set<TxnType>(['faster_payment', 'standing_order', 'direct_debit', 'bacs', 'transfer_own']);
/** And on the receiving side of a current or savings account. */
const RECEIVING_TYPES = new Set<TxnType>(['faster_payment', 'bacs', 'transfer_own']);
/** The types an own-account transfer out of a current account arrives as (a standing order or direct debit is a bill to a payee). */
const OWN_TRANSFER_TYPES = new Set<TxnType>(['faster_payment', 'transfer_own']);

/** The card was paid: 'PAYMENT RECEIVED - THANK YOU', 'DIRECT DEBIT PAYMENT', 'ONLINE PAYMENT'. A refund or a return says so and wins. */
const CARD_PAYMENT_WORDS = /\bTHANK YOU\b|\bPAYMENT RECEIVED\b|\bPAYMENT\b.*\bTHANKS\b|\bDIRECT DEBIT\b|\bDD PAYMENT\b|\bONLINE PAYMENT\b|\bMOBILE PAYMENT\b|\bFASTER PAYMENT\b|\bBANK TRANSFER\b/;
/** Card-bill wording with no company in it: a payment to a card, whichever bank's name is beside it ('BARCLAYS CREDIT CARD'). */
const CARD_BILL_WORDS = /\bCREDIT CARD\b|\bCARD PAYMENT\b|\bCC PAYMENT\b|\bCARD SERVICES\b/;

/**
 * INSTITUTIONS: the ONE list of card companies, banks and building societies (CARD_ISSUER_MATCH, CARD_PAYMENT_WAITING_RULE and
 * UNMATCHED_TRANSFER_RULE all read it). `card`: words that alone mean a payment to a credit card ('AMEX', 'HALIFAX CLARITY',
 * 'JOHN LEWIS FINANCE'). `bank`: a bank's own name, which may be the user's own account there ('LLOYDS', 'TESCO BANK'). The first
 * match wins, so a longer name comes before a shorter one inside it ('ROYAL BANK OF SCOTLAND' before 'BANK OF SCOTLAND').
 */
const INSTITUTIONS: { id: string; card?: RegExp; bank?: RegExp }[] = [
  { id: 'amex', card: /\bAMEX\b|\bAMERICAN EXPRESS\b/ },
  { id: 'barclays', card: /\bBARCLAYCARD\b/, bank: /\bBARCLAYS\b/ },
  { id: 'mbna', card: /\bMBNA\b/ },
  { id: 'capital_one', card: /\bCAPITAL ?ONE\b/ },
  { id: 'vanquis', card: /\bVANQUIS\b/ },
  { id: 'newday', card: /\bNEWDAY\b|\bAQUA\b|\bMARBLES\b|\bFLUID\b|\bAMAZON (?:PLATINUM|CLASSIC|CARD)\b|\bJOHN LEWIS (?:FINANCE|PARTNERSHIP CARD|CARD)\b/ },
  { id: 'ms_bank', card: /\bM ?& ?S BANK\b|\bM AND S BANK\b|\bMARKS (?:AND|&) SPENCER (?:BANK|CARD)\b/ },
  { id: 'jaja', card: /\bJAJA\b/ },
  { id: 'natwest', bank: /\bNATWEST\b|\bROYAL BANK OF SCOTLAND\b|\bRBS\b/ },
  { id: 'bank_of_scotland', bank: /\bBANK OF SCOTLAND\b/ },
  { id: 'halifax', card: /\bHALIFAX CLARITY\b/, bank: /\bHALIFAX\b/ },
  { id: 'lloyds', bank: /\bLLOYDS\b/ },
  { id: 'hsbc', bank: /\bHSBC\b|\bFIRST DIRECT\b/ },
  { id: 'santander', bank: /\bSANTANDER\b/ },
  { id: 'nationwide', bank: /\bNATIONWIDE\b/ },
  { id: 'tsb', bank: /\bTSB\b/ },
  { id: 'virgin_money', bank: /\bVIRGIN MONEY\b/ },
  { id: 'tesco_bank', bank: /\bTESCO BANK\b/ },
  { id: 'sainsburys_bank', bank: /\bSAINSBURY'?S BANK\b/ },
  { id: 'coop', bank: /\bCO-?OP(?:ERATIVE)? BANK\b/ },
  { id: 'metro', bank: /\bMETRO BANK\b/ },
  { id: 'monzo', bank: /\bMONZO\b/ },
  { id: 'zopa', bank: /\bZOPA\b/ },
  { id: 'chase', bank: /\bCHASE\b/ },
  { id: 'starling', bank: /\bSTARLING\b/ },
  { id: 'revolut', bank: /\bREVOLUT\b/ },
  { id: 'ulster', bank: /\bULSTER BANK\b/ },
  { id: 'clydesdale', bank: /\bCLYDESDALE\b/ },
  { id: 'building_society', bank: /\bBUILDING SOCIETY\b/ },
  // Nigerian banks (task 2.4). A word that is also an ordinary word or a UK name (ACCESS, FIRST, UNION, UNITY, HERITAGE, STERLING,
  // POLARIS, KEYSTONE, FIDELITY) names the bank ONLY with its bank wording ('ACCESS BANK', 'FIRSTBANK', 'UNION BANK'), so 'ACCESS
  // STORAGE', 'FIRST BUS', 'HERITAGE FOODS' and 'UNITY GYM' are not banks. FAIL-SAFE both ways: a text read as a bank is asked about
  // (a transfer out) or held (a credit): one extra question. Reading a bank as a shop or an employer would count it without asking.
  { id: 'gtbank', bank: /\bGTBANK\b|\bGT BANK\b|\bGTB\b|\bGTCO\b|\bGUARANTY TRUST\b/ },
  { id: 'access', bank: /\bACCESS ?BANK\b/ },
  { id: 'zenith', bank: /\bZENITH\b/ },
  { id: 'first_bank', bank: /\bFIRST ?BANK\b|\bFBN\b/ },
  { id: 'uba', bank: /\bUBA\b|\bUNITED BANK FOR AFRICA\b/ },
  { id: 'fidelity', bank: /\bFIDELITY ?BANK\b/ },
  { id: 'union_bank', bank: /\bUNION ?BANK\b/ },
  { id: 'sterling', bank: /\bSTERLING ?BANK\b/ },
  { id: 'stanbic', bank: /\bSTANBIC\b|\bIBTC\b/ },
  { id: 'ecobank', bank: /\bECO ?BANK\b/ },
  { id: 'fcmb', bank: /\bFCMB\b|\bFIRST CITY MONUMENT\b/ },
  { id: 'wema', bank: /\bWEMA\b|\bALAT\b/ },
  { id: 'polaris', bank: /\bPOLARIS ?BANK\b/ },
  { id: 'keystone', bank: /\bKEYSTONE ?BANK\b/ },
  { id: 'providus', bank: /\bPROVIDUS\b/ },
  { id: 'jaiz', bank: /\bJAIZ\b/ },
  { id: 'heritage', bank: /\bHERITAGE ?BANK\b/ },
  { id: 'unity', bank: /\bUNITY ?BANK\b/ },
];

/** Which institution a text names, and whether as a card ('card') or as a bank ('bank'). */
function named(text: string): { id: string; as: 'card' | 'bank' } | undefined {
  const up = text.toUpperCase();
  for (const i of INSTITUTIONS) {
    if (i.card?.test(up)) return { id: i.id, as: 'card' };
    if (i.bank?.test(up)) return { id: i.id, as: 'bank' };
  }
  return undefined;
}
const issuerOf = (text: string): string | undefined => named(text)?.id;
/** The text names a card company, bank or building society from INSTITUTIONS (read by engine/income.ts: a bank's credit is not pay). */
export const namesInstitution = (text: string): boolean => named(text) !== undefined;
/** A payment's text pays a credit card ('card': card wording or a card company), names a bank ('bank'), or neither. */
function paymentKind(t: Txn): 'card' | 'bank' | undefined {
  const text = textOf(t);
  if (CARD_BILL_WORDS.test(text)) return 'card';
  return named(text)?.as;
}
/** A payment that says it is a move between accounts: transfer wording, a savings word, a sort code or an account number. */
const MOVE_EVIDENCE = /\b(?:TRANSFER|TRF|TFR|INTERNAL|SELF|OWN ACC(?:OUNT)?|MOVE[D]?|SAVER|SAVINGS?|POT|ISA)\b|\b\d{2}-\d{2}-\d{2}\b|\b\d{8}\b/;
/** Obvious wording of the user's OWN savings: a pot, a saver, savings, an ISA, round-ups. */
const OWN_SAVINGS_WORDS = /\b(?:POTS?|SAVERS?|SAVINGS?|ISA|ROUND ?UPS?|VAULT|PIGGY ?VEST|COWRY ?WISE|RISE ?VEST)\b/;

/**
 * A payment to a card company ('AMEX', 'MBNA 5412', 'BARCLAYCARD'): the card's own purchases are what counts, so it is not a
 * one-off to ask about. Only a payment SENT to one (a direct debit, standing order or transfer): a purchase made with a debit card
 * that the bank writes 'CARD PAYMENT TO CURRYS' is a purchase, counted the day it is made.
 */
export const isCardCompanyPayment = (t: Txn): boolean => t.amount < 0 && SENDING_TYPES.has(t.type) && paymentKind(t) === 'card';

const textOf = (t: Txn): string => `${t.description} ${t.counterparty ?? ''}`.toUpperCase().replace(/[:*]/g, ' ');

/**
 * A payment that came from a live bank link (TrueLayer, Mono or Plaid), as opposed to the demo personas' history. Run 10 task 27.1 (B1):
 * Plaid's ids (`plaid_…`, and `plaid_…~<record>` for a second bank) were missing, so UNMATCHED_TRANSFER_RULE never read a Plaid payment:
 * a transfer to their own savings by words was counted as spending, a bare transfer to a bank was never asked about, and a remembered
 * "my own account" answer was ignored.
 */
const fromLiveBank = (t: Txn): boolean => /^(?:tl_|tlp_|mono_|plaid_)/.test(t.id);

/**
 * A known merchant of ANY kind (a shop, a subscription, a bill such as EE or Vodafone, a lender such as Klarna): a payment to or
 * from one is a purchase, a bill or a refund, never a move between the user's accounts. (Savings wording is a move, not a merchant.)
 */
function isShop(t: Txn): boolean {
  const info = lookupMerchant(`${t.description} ${t.counterparty ?? ''}`.trim());
  return !!info && info.kind !== 'savings';
}

/** Lenders, telcos, utilities and payment firms a transfer can be paid to: money to them is a bill or a debt payment, never "my own account". */
const KNOWN_PAYEES = /\b(?:VODAFONE|THREE|TALKTALK|SKY|BT|VIRGIN|PAYPAL|KLARNA|CLEARPAY|LAYBUY|STEPCHANGE|OCTOPUS|EDF|BRITISH GAS|THAMES WATER)\b/;
/** Lender wording: money to a lender pays a debt (spending), whoever the lender is. */
const LENDER_WORDS = /\b(?:LOANS?|MORTGAGES?|FINANCE|OVERDRAFT|ARREARS)\b/;
/**
 * Company tokens that read as neither a person nor a bank: a web address ('AO.COM'), initials joined by AND ('M AND S', 'B & Q',
 * 'H AND M'), or a two-character brand standing alone ('AA', 'O2', 'BP'). Money paid to one is spending.
 */
const COMPANY_TOKEN = /\.(?:COM|CO\.UK|NET|ORG|IO|UK)\b|^(?:TO\s+)?[A-Z]\s*(?:AND|&)\s*[A-Z]$|^(?:TO\s+)?[A-Z0-9]{2}$/;

/** The payee as the bank wrote it, without a leading TO or FROM ('TO MARCUS' is Marcus). */
const payeeOf = (t: Txn): Pick<Txn, 'description' | 'counterparty'> => ({ description: t.description.replace(/^\s*(?:TO|FROM)\s+/i, ''), counterparty: t.counterparty });

const hasBillWord = (t: Txn): boolean => textOf(t).split(/\s+/).some((w) => BILL_REFERENCE_WORDS.has(w));
/**
 * A payment that names what it pays for: a lender word ('MORTGAGE', 'LOAN', 'FINANCE') or a bill word ('INSURANCE', 'RENT',
 * 'COUNCIL TAX'). The bill words that are only how the bank sent it ('BILL PAYMENT', 'MOBILE PAYMENT', 'INTERNET BANKING':
 * GENERIC_PAYEE_WORDS) say nothing about what was paid, so they do not count here.
 */
const paysLenderOrBill = (t: Txn): boolean =>
  LENDER_WORDS.test(textOf(t)) || textOf(t).split(/\s+/).some((w) => BILL_REFERENCE_WORDS.has(w) && !GENERIC_PAYEE_WORDS.has(w));
/**
 * A card company's own loan, mortgage or insurance ('MBNA LOAN', 'M&S BANK INSURANCE', 'VANQUIS BANK LOAN'). Narrower than
 * LENDER_WORDS on purpose: FINANCE alone is part of card names ('JOHN LEWIS FINANCE' is the card being paid off).
 */
const CARD_COMPANY_LENDING_WORDS = /\b(?:LOANS?|MORTGAGES?|INSURANCE)\b/;
/**
 * LENDER_OR_BILL_RULE, the one function for it: a payment to a card company, bank or building society that pays a loan, a
 * mortgage, insurance or another bill, not a card. It never waits for a card's credit (CARD_PAYMENT_WAITING_RULE) and is never
 * the sending side of a card-credit pair (CARD_PAYMENT_PAIR_RULE): it counts the day it lands.
 */
function paysLenderNotCard(t: Txn): boolean {
  const kind = paymentKind(t);
  if (kind === 'card') return CARD_COMPANY_LENDING_WORDS.test(textOf(t));
  return kind === 'bank' && paysLenderOrBill(t);
}

/** Neither a shop, nor a person, nor a bill: what an own-account move looks like. A card company's or bank's name wins over a shop or person match ('TESCO BANK', 'M&S BANK', 'HALIFAX CLARITY'). */
function plain(t: Txn): boolean {
  if (paymentKind(t)) return true;
  return !isShop(t) && !looksLikePerson(payeeOf(t)) && !hasBillWord(t);
}

function sendingSide(t: Txn): boolean {
  return t.amount < 0 && t.account !== undefined && !t.onCard && SENDING_TYPES.has(t.type) && plain(t);
}

function receivingSide(t: Txn): boolean {
  if (t.amount <= 0 || t.account === undefined) return false;
  if (t.onCard) return !isShop(t) && !REFUND_WORDS.test(textOf(t)) && CARD_PAYMENT_WORDS.test(textOf(t));
  return RECEIVING_TYPES.has(t.type) && plain(t);
}

/** Is this out/in pair one move between the user's own accounts? */
function fits(d: Txn, c: Txn, cards: ReadonlyMap<string, string | undefined>): boolean {
  if (c.account === d.account || c.amount !== -d.amount) return false;
  if (c.onCard) {
    // A payment to one card company is never the credit on another company's card (CARD_ISSUER_MATCH).
    if (!cardMatches(d, cards.get(c.account as string))) return false;
    // A loan, mortgage, insurance or other bill to that company is not the card being paid (LENDER_OR_BILL_RULE).
    if (paysLenderNotCard(d)) return false;
    // Paying a card: the credit lands the same day or up to CARD_CREDIT_LATE_DAYS later (one day earlier is posting noise).
    const gap = diffDays(d.date, c.date);
    return gap >= -1 && gap <= CARD_CREDIT_LATE_DAYS;
  }
  if (Math.abs(diffDays(d.date, c.date)) > OWN_PAIR_WINDOW_DAYS) return false;
  // Between two current accounts: both sides say it is a move, and the out side is a transfer, not a bill or standing order to a payee.
  return OWN_TRANSFER_TYPES.has(d.type) && MOVE_EVIDENCE.test(textOf(d)) && MOVE_EVIDENCE.test(textOf(c));
}

/**
 * UNMATCHED_TRANSFER_RULE, the one function for it. What a transfer out is when nothing pairs with it:
 *  - 'own': obvious wording of the user's own savings ('Monzo pot: Holiday', 'TO CHASE SAVER', 'Easy Access Saver', 'ISA', 'round up');
 *  - 'spend': a card company, a lender, a bill payee or bill word, or a shop;
 *  - 'ask': a bank or building society with nothing else said ('TO HALIFAX 12345678', 'NATIONWIDE'): maybe their own account there;
 *  - 'spend': a company, public body or company token ('AO.COM', 'M AND S', 'AA'), or a person (money paid to someone is spent);
 *  - 'ask': anything else (a name with no shop, company or person in it: 'TO MARCUS', 'ONLINE PAYMENT REF DINNER').
 * (A transfer to the user's own NAME is told apart at the door by the bank adapters, which know the account holder's name.)
 */
export function unmatchedTransferOut(t: Txn): 'own' | 'ask' | 'spend' {
  const text = textOf(t);
  if (OWN_SAVINGS_WORDS.test(text)) return 'own';
  const kind = paymentKind(t);
  if (kind === 'card' || LENDER_WORDS.test(text) || hasBillWord(t)) return 'spend';
  // A bank or building society from INSTITUTIONS, before shop names ('CO-OP BANK' is not the Co-op shop, 'TESCO BANK' not Tesco):
  // a plain transfer to one is asked about.
  if (kind === 'bank') return 'ask';
  if (KNOWN_PAYEES.test(text) || isShop(t)) return 'spend';
  if (COMPANY_TOKEN.test(payeeOf(t).description.trim().toUpperCase()) || looksLikePerson(payeeOf(t)) || isCompanyName(text)) return 'spend';
  return 'ask';
}


/** The linked credit cards (by account) and the company each is with, when its name says (CARD_ISSUER_MATCH). */
function linkedCards(txns: readonly Txn[]): Map<string, string | undefined> {
  const cards = new Map<string, string | undefined>();
  for (const t of txns) {
    if (!t.onCard || t.account === undefined) continue;
    const known = cards.get(t.account);
    if (known === undefined) cards.set(t.account, t.cardName ? issuerOf(t.cardName) : undefined);
  }
  return cards;
}

/** CARD_ISSUER_MATCH: could this payment out be paying the card with this issuer? Unknown on either side could be: yes. */
const cardMatches = (payment: Txn, issuer: string | undefined): boolean => {
  const named = issuerOf(textOf(payment));
  return named === undefined || issuer === undefined || named === issuer;
};

/**
 * CARD_PAYMENT_WAITING_RULE, the one function for it: does this unpaired payment to a card company wait (not counted) for its
 * card's credit on `asOf`? Only when a card of that company is linked, and only while the credit can still arrive.
 */
export function cardPaymentWaits(t: Txn, cards: ReadonlyMap<string, string | undefined>, asOf: IsoDay): boolean {
  const kind = paymentKind(t);
  if (!kind || t.amount >= 0 || !SENDING_TYPES.has(t.type) || t.account === undefined || t.onCard) return false;
  if (diffDays(t.date, asOf) > CARD_PAYMENT_WINDOW_DAYS) return false; // no credit came: it counts, on its own day
  // A mortgage, loan, insurance or other bill ('BARCLAYS MORTGAGE', 'HALIFAX LOAN', 'TESCO BANK CAR INSURANCE', and from a card
  // company 'MBNA LOAN', 'M&S BANK INSURANCE') is not its card being paid off: it counts at once, even with that card linked
  // (LENDER_OR_BILL_RULE).
  if (paysLenderNotCard(t)) return false;
  if (kind === 'card') return [...cards.values()].some((issuer) => cardMatches(t, issuer));
  // A bank's name alone waits only for a linked card of THAT bank; with any other card it is a transfer to a bank (asked about).
  const bank = issuerOf(textOf(t));
  return [...cards.values()].some((issuer) => issuer === bank);
}

/** Bank wording that says nothing about who was paid: a payee made only of these (and numbers) is not a name to remember. */
const GENERIC_PAYEE_WORDS = new Set(['TO', 'FROM', 'ONLINE', 'MOBILE', 'INTERNET', 'WEB', 'APP', 'BANK', 'PAYMENT', 'PAYMENTS', 'TRANSFER',
  'TRANSFERS', 'TRF', 'TFR', 'FASTER', 'SENT', 'OUTWARD', 'INWARD', 'BILL', 'STANDING', 'ORDER', 'FP', 'FPO', 'FPI', 'BACS', 'CHAPS', 'REF',
  'BANKING', 'OUTGOING', 'OUT', 'CHANNEL']);
/** A word of GENERIC_PAYEE_WORDS, or a hyphenated one made only of them ('MOBILE-CHANNEL', 'ONLINE-BANKING'). */
const isGenericWord = (w: string): boolean =>
  GENERIC_PAYEE_WORDS.has(w) || (w.includes('-') && w.split('-').every((p) => p === '' || GENERIC_PAYEE_WORDS.has(p)));

/**
 * TRANSFER_ANSWER_KEY, the one function for it: the key an own_or_spend question is asked, and its answer remembered, under. It is
 * the payee as the bank wrote it, never the merchant library's group ('TESCO BANK' stays 'TESCO BANK', never 'TESCO', so an answer
 * about the bank never touches Tesco shopping). When the payee is only bank wording ('ONLINE PAYMENT REF DINNER', 'ONLINE TRANSFER
 * 20-45-45 31204455') the whole text is the key, reference, sort code and account number included: an answer about one never
 * covers a different payment that happens to share the wording ('ONLINE PAYMENT REF RENT' is asked about again). Months, dates and
 * serial numbers are left out of it (changesEachTime), so the same monthly transfer keeps one key and one answer.
 *  - A named bank or building society (INSTITUTIONS): its name without months or dates, plus any sort code and account number
 *    ('NATIONWIDE JUL' -> 'NATIONWIDE', 'TO HALIFAX 12345678 JUL' -> 'TO HALIFAX 12345678'). Only words AFTER the bank's name are
 *    dropped, and a month after a PERSON stays ('TO APRIL CHASE', 'MAY LLOYDS', 'SARAH MAY', 'TO MARCUS JUNE'): May, June and
 *    April are names too.
 *  - WORDING_ONLY_KEY_RULE: when nothing is left but bank wording (no payee name, reference word, sort code or account number:
 *    'FASTER PAYMENT 2045 100', 'ONLINE PAYMENT REF 01/26'), nothing says who was paid, so the AMOUNT is part of the key: an answer
 *    covers payments of that same amount only, and any other amount is asked about (and counted meanwhile, UNCERTAIN_MONEY_RULE).
 *    The question, the stored answer and the lookup all read this one key, so they always agree.
 *  - NUBAN_KEY_RULE (task 2.4): a 10-digit Nigerian account number is part of the key, so 'TRANSFER TO GTBANK 0123456789' and '... 9876543210'
 *    are two payees (one answer never covers the other account: too broad a key is the unsafe direction), and a month or date after
 *    it is dropped ('MOBILE TRANSFER TO 0123456789 SEPT' and '... OCT' are one payee). A month before the number stays (a person's name).
 *  - NIP_COUNTERPARTY_RULE: Mono's 'NIP/GTB/JOHN DOE/TRF FOR RENT' is keyed on the counterparty (JOHN DOE), never on the sender's
 *    changing reference. When unsure the key is the more specific one.
 */
export function transferKey(t: Pick<Txn, 'description' | 'counterparty'> & { amount?: Pence }): string {
  const nip = (t.description ?? '').toUpperCase().trim().match(NIP_NARRATION);
  if (nip) return transferKey({ description: nip[1].trim(), counterparty: t.counterparty, amount: t.amount });
  const whole = `${t.description} ${t.counterparty ?? ''}`.toUpperCase();
  const strip = (tok: string) => tok.replace(/^[-/.']+|[-/.']+$/g, '');
  const tokens = whole.replace(/[^A-Z0-9\-/.']+/g, ' ').split(' ').filter(Boolean);
  // NUBAN_KEY_RULE: the account number (cleaning dropped it from the name), and the month or date written after it.
  const stripped = tokens.map(strip);
  const nubanAt = stripped.findIndex((tok) => NUBAN.test(tok));
  const nuban = nubanAt >= 0 ? stripped[nubanAt] : undefined;
  const nameParts = merchantName(t).split(' ').filter(Boolean);
  if (nubanAt >= 0) {
    const after = stripped.slice(nubanAt + 1);
    while (nameParts.length > 1 && changesEachTime(strip(nameParts[nameParts.length - 1])) && after.includes(strip(nameParts[nameParts.length - 1]))) nameParts.pop();
  }
  const name = nameParts.join(' ');
  const words = name.split(' ').filter((w) => w && !/^\d/.test(w) && !isGenericWord(w));
  if (words.length > 0) {
    if (!named(name)) return nuban && !nameParts.includes(nuban) ? `${name} ${nuban}` : name;
    // A named bank: who was paid is the bank and the account there, never the month (STABLE_TRANSFER_KEY_RULE). Only what comes
    // AFTER the bank's name can be a month or date: before it, a month word is a person's name ('TO APRIL CHASE', 'MAY LLOYDS').
    const parts = name.split(' ').filter(Boolean);
    const at = parts.findIndex((_, i) => named(parts.slice(0, i + 1).join(' ')) !== undefined);
    const kept = parts.filter((tok, i) => i <= at || !changesEachTime(strip(tok)));
    for (const tok of tokens.map(strip)) if (SORT_CODE_OR_ACCOUNT.test(tok) && !kept.includes(tok)) kept.push(tok);
    return kept.join(' ') || name;
  }
  const keyOf = (s: string) => s.replace(/[^A-Z0-9-]+/g, ' ').trim();
  // What changes from one month to the next is not who was paid (STABLE_TRANSFER_KEY_RULE): 'ONLINE TRANSFER REF JUL' and '... REF
  // AUG', 'TRANSFER 31204455 07/26' and '... 08/26', 'FASTER PAYMENT 2045 100' and '... 2045 104' are one payee each time.
  const kept = tokens.filter((tok) => !changesEachTime(strip(tok)));
  const key = keyOf(kept.join(' '));
  if (!key) return keyOf(whole);
  // WORDING_ONLY_KEY_RULE: only bank wording is left, so the amount says which payment this is.
  const wordingOnly = key.split(' ').every((tok) => isGenericWord(tok) || !/[A-Z0-9]/.test(tok));
  return wordingOnly && t.amount !== undefined ? `${key} ${(Math.abs(t.amount) / 100).toFixed(2)}` : key;
}

/** A Nigerian bank account number (NUBAN, always 10 digits): who the money went to. Kept in a transfer's key, so two accounts at one bank are two payees. */
const NUBAN = /^\d{10}$/;
/** A sort code ('20-45-45', '204545'), an account number ('31204455') or a NUBAN ('0123456789'): who the money went to, kept in a transfer's key. */
const SORT_CODE_OR_ACCOUNT = /^(?:\d{2}-\d{2}-\d{2}|\d{6}|\d{8}|\d{10})$/;
/** Mono's instant-transfer narration: 'NIP/GTB/JOHN DOE/TRF FOR RENT' (bank, counterparty, then the sender's reference). UNVERIFIED against the live API. */
const NIP_NARRATION = /^NIP\/[^/]+\/([^/]+)(?:\/.*)?$/;
/** A date: '01/26', '10/11/2026', '2026-07-03', '10JUL26', 'JUL26'. */
const DATE_TOKEN = /^(?:\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{1,4})?|\d{0,2}(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[/.\-']?\d{2,4})$/;

/**
 * A token of a transfer's text that changes from one payment to the next without changing who was paid: a month ('JUL', 'AUGUST',
 * 'JUL/26'), a date, or a number that is neither a sort code nor an account number (a serial or a year: '2045', '100', '2026').
 * A word the user typed as the reference ('RENT', 'DINNER') is kept, so different references stay different payments.
 */
function changesEachTime(tok: string): boolean {
  if (SORT_CODE_OR_ACCOUNT.test(tok)) return false;
  return isMonth(tok) || DATE_TOKEN.test(tok) || /^\d+$/.test(tok);
}

/**
 * What the user told Stash about this payee's transfers (own account or spending), if anything: only an own_or_spend answer
 * ('own_account' or 'spending', money out, TRANSFER_ANSWER_KEY), so no other answer about a merchant of a similar name applies.
 */
function transferAnswer(t: Txn, rules: readonly AnswerRule[]): 'own' | 'spending' | undefined {
  const slug = slugKey(transferKey(t));
  let found: 'own' | 'spending' | undefined;
  for (const r of rules) {
    if (r.direction === 'in' || slugKey(r.key) !== slug) continue;
    if (r.meaning === 'spending') found = 'spending';
    else if (r.meaning === 'own_account') found = 'own';
  }
  return found;
}

/**
 * The payments with moves between the user's own accounts re-read as 'transfer_own'. Input is not changed. The order is kept.
 * A payment keeps its id, amount and date; only its `type` changes (a credit card credit that is not a payment becomes 'refund').
 * `unsure` is set on a transfer Stash is asking about. `asOf` (the day being read; the latest payment's day when not given) is
 * how long a card payment has waited for its card's credit (CARD_PAYMENT_WAITING_RULE).
 */
export function resolveMoves(txns: readonly Txn[], asOf?: IsoDay, rules: readonly AnswerRule[] = []): Txn[] {
  const retype = new Map<string, TxnType>();
  const unsure = new Set<string>();
  const cards = linkedCards(txns);
  const today = asOf ?? txns.reduce<IsoDay>((max, t) => (t.date > max ? t.date : max), '0000-01-01');

  // --- OWN_PAIR_RULE and CARD_PAYMENT_PAIR_RULE ---
  const out = txns.filter(sendingSide);
  const into = txns.filter(receivingSide);
  if (out.length > 0 && into.length > 0) {
    // By amount, so a year of history is not compared payment against payment.
    const group = (list: Txn[], sign: 1 | -1): Map<number, Txn[]> => {
      const m = new Map<number, Txn[]>();
      for (const t of list) { const k = sign * t.amount; const g = m.get(k); if (g) g.push(t); else m.set(k, [t]); }
      return m;
    };
    const intoBy = group(into, 1);
    const outBy = group(out, -1);
    const cardPairs: { d: Txn; c: Txn; gap: number }[] = [];
    for (const d of out) {
      const cs = (intoBy.get(-d.amount) ?? []).filter((c) => fits(d, c, cards));
      // Only card credits could be its partner: paired closest first, below (CARD_PAYMENT_PAIR_RULE).
      if (cs.length > 0 && cs.every((c) => c.onCard)) {
        for (const c of cs) cardPairs.push({ d, c, gap: Math.abs(diffDays(d.date, c.date)) });
        continue;
      }
      if (cs.length !== 1) continue;
      // Two payments could be this one's partner: not sure, so not paired.
      if ((outBy.get(cs[0].amount) ?? []).filter((x) => fits(x, cs[0], cards)).length !== 1) continue;
      retype.set(d.id, 'transfer_own');
      retype.set(cs[0].id, 'transfer_own');
    }
    // CARD_PAYMENT_PAIR_RULE: each card credit pairs with the CLOSEST payment it fits, and each payment with its closest credit,
    // closest pairs first (so a credit inside CARD_PAYMENT_WINDOW_DAYS always wins over one that would only fit as a late one).
    // Two same-amount payments a week apart (weekly £100 to Amex) then each pair with their own credit, and a payment whose
    // credit never came is left to count instead of blocking the next one's pairing. Ties go to the earlier payment and credit.
    cardPairs.sort((x, y) => x.gap - y.gap || x.d.date.localeCompare(y.d.date) || x.c.date.localeCompare(y.c.date)
      || x.d.id.localeCompare(y.d.id) || x.c.id.localeCompare(y.c.id));
    for (const { d, c } of cardPairs) {
      if (retype.has(d.id) || retype.has(c.id)) continue;
      retype.set(d.id, 'transfer_own');
      retype.set(c.id, 'transfer_own');
    }
  }

  // --- CARD_PAYMENT_CREDIT_RULE ---
  for (const t of txns) {
    if (!t.onCard || t.amount <= 0 || retype.has(t.id)) continue;
    const text = textOf(t);
    retype.set(t.id, !REFUND_WORDS.test(text) && CARD_PAYMENT_WORDS.test(text) ? 'transfer_own' : 'refund');
  }

  // --- CARD_PAYMENT_WAITING_RULE: a linked card's payment, its credit not here yet, is not counted while it can still come ---
  if (cards.size > 0) {
    for (const t of txns) if (!retype.has(t.id) && t.amount < 0 && cardPaymentWaits(t, cards, today)) retype.set(t.id, 'transfer_own');
  }

  // --- UNMATCHED_TRANSFER_RULE ---
  for (const t of txns) {
    if (retype.has(t.id) || t.amount >= 0 || t.type !== 'faster_payment' || !fromLiveBank(t)) continue;
    const answer = transferAnswer(t, rules);
    if (answer === 'spending') continue;
    if (answer === 'own') { retype.set(t.id, 'transfer_own'); continue; }
    // Owner question 6 (16 Nov 2026): the bank's own words say it went to their own account. Automatic only if the person chose it;
    // otherwise always asked (never quietly counted as spending, never quietly hidden).
    if (saysOwnMove(t.description, t.counterparty, true)) {
      if (rules.some((r) => r.key === OWN_WORDS_AUTO_KEY)) { retype.set(t.id, 'transfer_own'); continue; }
      unsure.add(t.id);
      if (provisionalTreatment('out') === 'hold') retype.set(t.id, 'transfer_own');
      continue;
    }
    const outcome = unmatchedTransferOut(t);
    if (outcome === 'spend') continue;
    if (outcome === 'own') { retype.set(t.id, 'transfer_own'); continue; }
    // Asked about. Until answered it counts as spending (UNCERTAIN_MONEY_RULE); the answer then corrects it.
    unsure.add(t.id);
    if (provisionalTreatment('out') === 'hold') retype.set(t.id, 'transfer_own');
  }

  if (retype.size === 0 && unsure.size === 0) return [...txns];
  return txns.map((t) => {
    const type = retype.get(t.id);
    if (!type && !unsure.has(t.id)) return t;
    return { ...t, ...(type && type !== t.type ? { type } : {}), ...(unsure.has(t.id) ? { unsure: true as const } : {}) };
  });
}
