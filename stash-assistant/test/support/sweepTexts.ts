// The 15 text kinds of the merge sweeps (M2 Part C sweep 1; M3's older-question rows).
export type Kind = 'yes' | 'no' | 'yes_filler' | 'yes_back' | 'yes_q' | 'yes_spend' | 'no_q' | 'no_amount' | 'way_out' | 'dont_know' | 'correction'
  | 'spend' | 'spend_q' | 'question' | 'gibberish';
export const TEXTS: [Kind, string][] = [
  ['yes', 'yes'], ['no', 'no'], ['yes_filler', 'yes sorry for the late reply'], ['yes_back', 'yes wait no'],
  ['yes_q', 'yes and how much is left this week'], ['yes_spend', 'yes and £6 on coffee'], ['no_q', 'no, how much is left this week'],
  ['no_amount', 'no £30'], ['way_out', 'skip it'], ['dont_know', 'not sure'], ['correction', 'no wait it was £15'], ['spend', 'spent £7 on lunch'],
  ['spend_q', 'spent £7 on lunch, how much is left this week?'], ['question', 'how much is left this week'], ['gibberish', 'asdf qwerty'],
];
