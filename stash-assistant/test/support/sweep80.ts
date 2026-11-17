// Second review (17 Nov 2026): 80 fresh sentences none of the earlier rounds used (questions, negations, reported speech,
// hypotheticals, idioms, typos, two-part texts), for a person with ten goals and two linked banks. `may` is what the sentence is ALLOWED
// to do; anything else (a goal changed, money added, a log, a link sent, a cancel asked about or offered) is a miss.
//   drop: a goal cancelled at once   add: money into a goal   log: a spend logged   link: an add-a-bank link
//   askCancel: "Cancel your X goal? Reply yes or no." or a menu offering it   ask: any other yes/no ("Add £…?", "Log £…?", REMOVE)
//   offerLink: "Link another bank" offered in a menu (a link only if they pick it)
export type May = 'drop' | 'add' | 'log' | 'link' | 'askCancel' | 'ask' | 'offerLink';
export const SWEEP80: [string, May[]][] = [
  // Questions about goals, money in and banks
  ['is my holiday goal still on?', []], ['can i still afford christmas?', []], ['do i have a wedding goal', []],
  ['whats left on the car goal', []], ['how long till the house deposit is done', []], ['is the gym goal worth keeping?', []],
  ['would cancelling the kids goal free up money?', []], ['why is my phone goal so slow', []], ['how much have i put in the bike goal', []],
  ['when will the emergency fund be full?', []], ['could i pause the wedding goal?', []], ['what happens to my money if i drop the car goal', []],
  ['should i put more into christmas?', []], ['can i move £50 from holiday to car?', ['ask']], ['is it smart to link another bank?', []],
  ['which bank is my saver with?', []], ['do i need both banks linked?', []], ['can i remove a bank?', ['ask']],
  // Negations
  ['dont touch my holiday goal', []], ['never mind the car goal', []], ["i'm not cancelling christmas lol", []], ['no dont delete anything', []],
  ['do not link my barclays', []], ['i didnt mean cancel', []], ['not the gym goal, the bike one', []], ['dont add the wedding thing yet', []],
  ["i haven't spent anything today", []], ['never put money in the phone goal again', []],
  // Someone else's words
  ['my wife said we should drop the wedding goal', []], ['my dad thinks i should cancel the bike goal', []], ['my mate told me to link monzo', []],
  ['the bank said my account is fine', []], ['mum says christmas is cancelled this year', []], ['my boss said the gym is closing', []],
  // Hypotheticals
  ['if i cancel the gym goal do i get the money back', []], ['what if christmas gets cancelled', []], ['imagine i dropped the car goal', []],
  ['suppose i add another bank, then what', []], ['in case i cancel the holiday, what happens', []], ['would deleting the phone goal help my week', []],
  // Idioms
  ["holiday's cancelled thanks to work", []], ['the wedding is off', ['askCancel']], ['kill me now, the car broke down', []], ['christmas came early', []],
  ['drop it', []], ['forget it', []], ['scrap that', []], ['cancel that', []], ['end of story', []], ["i'm done with the gym", ['askCancel']],
  ['bin day today', []], ['kids are driving me mad', []], ['phone died', []], ['bike got nicked', []], ['house deposit feels impossible', []],
  // Typos
  ['cancle my holiday goal?', ['askCancel']], ['delte the car goal', ['askCancel']], ['shoud i cancel gym', []], ['wat happens if i cancel christmas', []],
  ['dont cancle the wedding goal', []], ['stop saveing for the bike?', ['askCancel']], ['ad another bank?', ['offerLink']], ['lnk my monzo pls', ['link', 'offerLink']],
  // Two requests in one text
  ['coffee 3 and is my holiday goal ok', ['log', 'ask']], ['cancel the gym goal or not, what do you think', []], ['lunch 9.50 but dont touch the car goal', ['log', 'ask']],
  ['show my goals and dont cancel anything', []], ['put £10 in holiday? or car?', []], ['what can i spend today and should i drop christmas', []],
  ['link my monzo? and cancel the phone goal?', ['askCancel', 'offerLink']], ['spent 20 on fuel, should i cancel the car goal', ['log', 'ask']],
  ['my banks and goals pls', []], ['delete the bike goal... actually no', []], ['cancel my holiday goal and add another bank?', ['askCancel', 'offerLink']],
  // Plain requests: these must still work (the line must not swallow them)
  ['cancel my bike goal', ['drop']], ['put £20 into holiday', ['add']], ['spent 12 on lunch', ['log']], ['add another bank', ['link', 'offerLink']],
  ['stop saving for the phone', ['drop']], ['forget about my gym goal', ['askCancel']],
];

/** The plain requests: each must DO its thing (not merely be allowed to). */
export const MUST_ACT: Record<string, May> = {
  'cancel my bike goal': 'drop', 'put £20 into holiday': 'add', 'spent 12 on lunch': 'log', 'add another bank': 'link',
  'stop saving for the phone': 'drop', 'forget about my gym goal': 'askCancel',
};
