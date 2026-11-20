// Terra round 3 (S2): how to do the things Stash does, in the words to text (brain/howToTurn.ts). Plain UK English, no em dashes.

export const howToCopy = {
  SEND: 'Just text it, like "send £20 to Jay". I\'ll read it back and only send it after your yes.',
  SEND_LINK_FIRST: 'First link your UK bank (say "link my bank" and I\'ll send you a link, it takes about a minute). Then text it, like "send £20 to Jay", and I\'ll only send it after your yes.',
  REQUEST: 'Text it like "request £20 from Jay for tickets" and I\'ll make a pay link you can send them.',
  SPLIT: 'Text it like "split £60 dinner with Jay and Sam". I\'ll work out each share and keep track of who\'s paid you back.',
  LOG: 'Just text what you spent, like "spent £12 on lunch" or "lunch 12". You can send a receipt photo too.',
  GOAL: 'Text it like "save £400 for a holiday by March" and I\'ll work out a weekly amount that fits.',
  PAUSE: 'Text PAUSE and I won\'t message you at all until you text RESUME. To stop just the morning texts, text "daily off".',
  CHANGE: 'Name it and say what to do, like "remove the £12 lunch" or "the coffee was £3.50 not £4". Straight after logging, "undo" works too.',
  OWE: 'Text it like "I owe Jay £20" and I\'ll find a good day to pay and remind you.',
  LETTER: 'I can\'t write letters, but I can give you the facts for one: ask me for a payment and I\'ll find its amount and date, like "what did I pay Tesco on Tuesday".',
} as const;
