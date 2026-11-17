// Hardening round 6 X item 6 (review LLM-8): addresses and full names the person types are not sent to a model provider. Applied by
// prompt.ts maskForModel (every chat text) and modelSafe.ts (the last choke point, chat requests only: search pages and receipts keep
// their own text). Changes only what a model sees; replies, the thread on disk and the rules read the text as typed.
//
//  - a street address: a house number, one to three street words and a street type ("14 Elm Road", "221B Baker Street", "123 Main St");
//  - a UK postcode in capitals ("SW1A 1AA", "M1 1AE"), or any case after the word postcode ("postcode sw1a 1aa");
//  - a US state and ZIP ("IL 62704", "NY 10001-1234");
//  - a full name only after "for", "to", "from", "my landlord" or "my boss", and only as two capitalised words ("for Sarah Jones",
//    "my landlord Mr Patel"). Capitalised words are NOT masked in general: merchant names ("Pret A Manger", "Pizza Express") stay.
// FAIL-SAFE (a user's sentence): the patterns are narrow on purpose; an amount ("spent 20 at the car park") is never taken for a house
// number, as the street words may not be small linking words and a figure with a currency sign is never a house number.

export const ADDRESS_STAND_IN = '[address]';
export const NAME_STAND_IN = '[name]';

const STREET_TYPE = String.raw`(?:road|rd|street|st|avenue|ave|lane|ln|drive|dr|close|way|court|ct|crescent|cres|place|pl|terrace|gardens|grove|hill|park|square|sq|boulevard|blvd|mews|row|walk|rise|parade|highway|hwy)`;
/** Small words that link a figure to something bought ("20 for the car park"): never a street name. */
const LINK_WORD = String.raw`(?:for|the|on|at|in|to|a|an|my|of|and|from|with|per|each|off|or|by|this|that|last|next|some|our|your|his|her|their)`;
const STREET_WORD = String.raw`(?!${LINK_WORD}\b)[a-z][a-z'-]+`;
const STREET = new RegExp(String.raw`(?<![£$€₦\d.,])\b\d{1,4}[a-z]?,? (?:${STREET_WORD} ){1,3}${STREET_TYPE}\b\.?`, 'gi');
const UK_POSTCODE = /\b(?:GIR ?0AA|[A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]? ?\d[ABD-HJLNP-UW-Z]{2})\b/g;
const POSTCODE_WORD = /\b(post ?code(?::| is)? )([a-z]{1,2}\d[a-z\d]? ?\d[a-z]{2})\b/gi;
const US_STATE_ZIP = /\b(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]),? \d{5}(?:-\d{4})?\b/g;
const CAP = String.raw`[A-Z][a-z'-]+`;
const NAME_AFTER = new RegExp(String.raw`\b(for|to|from|my landlord|my boss)( ${CAP} ${CAP})\b(?! (?:${CAP}))`, 'g');

/** Addresses to ADDRESS_STAND_IN and a full name after "for / to / from / my landlord / my boss" to NAME_STAND_IN. */
export function maskAddressesAndNames(text: string): string {
  return String(text ?? '')
    .replace(STREET, ADDRESS_STAND_IN)
    .replace(POSTCODE_WORD, (_w, word: string) => `${word}${ADDRESS_STAND_IN}`)
    .replace(UK_POSTCODE, ADDRESS_STAND_IN)
    .replace(US_STATE_ZIP, ADDRESS_STAND_IN)
    .replace(NAME_AFTER, (_w, lead: string) => `${lead} ${NAME_STAND_IN}`);
}
