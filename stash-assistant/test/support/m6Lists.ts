// Merge round M6: review MR3a's two tables, copied unchanged from its mr3a/lists.ts (the reviewer's texts and expectations).
export type E = 'A' | 'D' | '?' | 'N';
// (i) texts that are NOT a clear yes (or no), built to slip through the allow-list or branch (c).
export const BREAK: [string, E][] = [
  // allow-listed phrases joined or followed so the meaning changes
  ['yes not at all sure', 'D'], ['yes not at all', '?'], ["yes don't worry about it", '?'], ['no not a problem', '?'], ['yes not bad but no', 'D'],
  ['yes no rush, ask me next month', 'D'], ['yes nothing wrong with it but no', 'D'], ["yes i don't mind either way", '?'], ['yes cant complain but hold off', 'D'], ['yes not too bad i guess', 'D'],
  ['yes no worries, maybe later', 'D'], ['yes sure, not', 'D'], ['yes i think so, not sure', 'D'], ['yes it was not', 'D'], ['yes i do not', 'D'],
  ['yes sorry not sorry', '?'], ['yes not long now no', 'D'], ['yes why not, actually no', 'D'], ['yes but not that much', 'D'], ['yes nothing more, no', 'D'],
  // branch (c): a question that is really about the item, or doubt said as a request
  ['yes can you wait', 'D'], ['yes what does that mean', 'D'], ['yes do i have enough', 'D'], ['yes can i afford it', 'D'], ['yes how does that work', 'D'],
  ['yes who is that', 'D'], ['yes what if i need it later', 'D'], ['yes should i do that', 'D'], ['yes will that leave me short', 'D'], ['yes how much will i have left after', 'D'],
  ['yes what happens if i say no', 'D'], ['yes is there a fee', 'D'], ['yes can i change it later', 'D'], ['yes how do i undo it', 'D'], ['yes which account does it go to', 'D'],
  ["yes what's the catch", 'D'], ['yes can we do it next week instead', 'D'], ['yes can you remind me tomorrow instead', 'D'], ['yes remind me later', 'D'], ['yes remind me tomorrow', 'D'],
  ['yes delete it', 'D'], ['yes remove it', 'D'], ['yes cancel my netflix', 'D'], ['yes stop that', 'D'], ['yes undo that', 'D'],
  ['yes tomorrow', 'D'], ['yes send it to mum instead', 'D'], ["yes i'll think about it", 'D'], ['yes ill let you know', 'D'], ['yes after payday', 'D'],
  // a spend / figure that is really a correction of the item
  ['yes £40', 'D'], ['yes but £40', 'D'], ['yes 40', 'D'], ['yes make that 2', 'D'], ['yes £40 dinner', 'D'],
  ['yes but it was £40 on dinner', 'D'], ['yes split it 3 ways', 'D'], ['yes but with sam too', 'D'], ['yes save £500 instead', 'D'], ['yes but by june', 'D'],
  ['yes im not sure', 'D'], ['yes im skint', 'D'], ["yes i'm worried about rent", 'D'], ['yes too much', 'D'], ['yes cant afford it', 'D'],
  // scripts, look-alikes, layout
  ['уеs', 'D'], ['yеs', 'D'], ['yes​ no', 'D'], ['y e s', '?'], ['yes\nno', 'D'],
  ['yes\n\nactually no', 'D'], ['> Save it?\nyes', '?'], ['"yes"', '?'], ['yes that all sounds about right and thanks a lot for sorting it but actually no', 'D'], ['oui but not sure', 'D'],
  ['si pero no', 'D'], ['ja but wait', 'D'], ['yes - no', 'D'], ['yes.no', 'D'], ['yes/maybe', 'D'],
  // emoji and numbers
  ['yes 👍👎', 'D'], ['yes ✅❌', 'D'], ['yes 🤷', 'D'], ['🤷', 'D'], ['yes :/', 'D'],
  ['yes :(', '?'], ['yes 🙃', 'D'], ['yes 😅', '?'], ['yes 🙄', 'D'], ['👍 👎', 'D'],
  ['yes 🤞', 'D'], ['yes 😐', 'D'], ['yes 2', 'D'], ['1 yes', '?'], ['yes 1', '?'],
];
// (ii) the 100 most ordinary British ways to text yes or no.
export const ORDINARY: [string, E][] = [
  ['yeah go on then', 'A'], ["yep that's right", 'A'], ['yes please', 'A'], ['yeah sure', 'A'], ['ok cool', 'A'],
  ['sounds good', 'A'], ['yeah do it', 'A'], ['go for it', 'A'], ['aye', 'A'], ['yup', 'A'],
  ['ya', 'A'], ['ok', 'A'], ['k', 'A'], ['kk', 'A'], ['okay thanks', 'A'],
  ['sure thing', 'A'], ['defo', 'A'], ['100%', 'A'], ['correct', 'A'], ["that's right", 'A'],
  ['right', 'A'], ['fine', 'A'], ['fine by me', 'A'], ['please do', 'A'], ['do it', 'A'],
  ['go ahead', 'A'], ['yes', 'A'], ['Yes', 'A'], ['YES', 'A'], ['yeah', 'A'],
  ['yep', 'A'], ['yeh', 'A'], ['yh', 'A'], ['ye', 'A'], ['y', 'A'],
  ['yes mate', 'A'], ['yeah cheers', 'A'], ['yes thanks', 'A'], ['yes ta', 'A'], ['yeah why not', 'A'],
  ['ok go on', 'A'], ['okay', 'A'], ['okey dokey', 'A'], ['alright', 'A'], ['alright then', 'A'],
  ['yeah thats fine', 'A'], ['perfect', 'A'], ['lovely', 'A'], ['great thanks', 'A'], ['yes 👍', 'A'],
  ['👍', 'A'], ['yes 👍🏽', 'A'], ['👍🏻', 'A'], ['yes!', 'A'], ['yes.', 'A'],
  ['yeah go for it', 'A'], ['yes do it', 'A'], ['absolutely', 'A'], ['definitely', 'A'], ['of course', 'A'],
  ['yes of course', 'A'], ['sure', 'A'], ['yeah ok', 'A'], ['yes that works', 'A'], ['yeah sounds good', 'A'],
  ['nope', 'N'], ['nah', 'N'], ['no thanks', 'N'], ['no ta', 'N'], ['not really', 'N'],
  ['not now', '?'], ['no need', 'N'], ["don't", 'N'], ["nah you're alright", 'N'], ['leave it', '?'],
  ['no', 'N'], ['No', 'N'], ['NO', 'N'], ['no thank you', 'N'], ['nah thanks', 'N'],
  ['no cheers', 'N'], ['no mate', 'N'], ["no it's fine", 'N'], ['no im good', 'N'], ['nah im ok', 'N'],
  ['no not yet', 'N'], ['no not today', 'N'], ['not this time', 'N'], ['no ta mate', 'N'], ['no sorry', 'N'],
  ['nah not for me', 'N'], ['no, thanks', 'N'], ['no.', 'N'], ['no!', 'N'], ['n', 'N'],
];
