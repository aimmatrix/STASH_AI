// The redesigned stashai.co.uk home page, ported from its Design canvas.
// Page logic is the canvas component unchanged apart from asset paths and when it preloads.
import { DCLogic, start } from './runtime.js';
// Asset paths are written out in full below.
const B = (p) => p;
const IDS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'];
const CALLERS = ['african_mum', 'posh_banker', 'gen_z_bestie', 'desi_aunty', 'wise_shifu'];
const FLAP = ['a', 'e', 'o', 'a', 'm', 'e', 'o', 'a', 'e', 'm'];
const TALK_ORIGIN = { solon: '25% 98%', african_mum: '25% 83%', desi_aunty: '25% 77%', posh_banker: '25% 98%', gen_z_bestie: '25% 98%', wise_shifu: '25% 98%' };

// Layered character art, rendered from the app's own components/solonAvatar.
const ART = {
  solon: { body: '/redesign/art/solon-body.svg', bodytalk: '/redesign/art/solon-bodytalk.svg', head: '/redesign/art/solon-head.svg', talk: '/redesign/art/solon-talk.svg', pbody: '/redesign/art/solon-pbody.svg', pbodytalk: '/redesign/art/solon-pbodytalk.svg', phead: '/redesign/art/solon-phead.svg', ptalk: '/redesign/art/solon-ptalk.svg', still: '/redesign/art/solon-still.svg', crown: null,
    face: { idle: '/redesign/art/solon-face-idle.svg', blink: '/redesign/art/solon-face-blink.svg', a: '/redesign/art/solon-face-a.svg', o: '/redesign/art/solon-face-o.svg', e: '/redesign/art/solon-face-e.svg', m: '/redesign/art/solon-face-m.svg', happy: '/redesign/art/solon-face-happy.svg', shock: '/redesign/art/solon-face-shock.svg', side: '/redesign/art/solon-face-side.svg', angry: '/redesign/art/solon-face-angry.svg' } },
  african_mum: { body: '/redesign/art/african_mum-body.svg', bodytalk: '/redesign/art/african_mum-bodytalk.svg', head: '/redesign/art/african_mum-head.svg', talk: '/redesign/art/african_mum-talk.svg', pbody: '/redesign/art/african_mum-pbody.svg', pbodytalk: '/redesign/art/african_mum-pbodytalk.svg', phead: '/redesign/art/african_mum-phead.svg', ptalk: '/redesign/art/african_mum-ptalk.svg', still: '/redesign/art/african_mum-still.svg', crown: null,
    face: { idle: '/redesign/art/african_mum-face-idle.svg', blink: '/redesign/art/african_mum-face-blink.svg', a: '/redesign/art/african_mum-face-a.svg', o: '/redesign/art/african_mum-face-o.svg', e: '/redesign/art/african_mum-face-e.svg', m: '/redesign/art/african_mum-face-m.svg', happy: '/redesign/art/african_mum-face-happy.svg', shock: '/redesign/art/african_mum-face-shock.svg', side: '/redesign/art/african_mum-face-side.svg', angry: '/redesign/art/african_mum-face-angry.svg' } },
  desi_aunty: { body: '/redesign/art/desi_aunty-body.svg', bodytalk: '/redesign/art/desi_aunty-bodytalk.svg', head: '/redesign/art/desi_aunty-head.svg', talk: '/redesign/art/desi_aunty-talk.svg', pbody: '/redesign/art/desi_aunty-pbody.svg', pbodytalk: '/redesign/art/desi_aunty-pbodytalk.svg', phead: '/redesign/art/desi_aunty-phead.svg', ptalk: '/redesign/art/desi_aunty-ptalk.svg', still: '/redesign/art/desi_aunty-still.svg', crown: null,
    face: { idle: '/redesign/art/desi_aunty-face-idle.svg', blink: '/redesign/art/desi_aunty-face-blink.svg', a: '/redesign/art/desi_aunty-face-a.svg', o: '/redesign/art/desi_aunty-face-o.svg', e: '/redesign/art/desi_aunty-face-e.svg', m: '/redesign/art/desi_aunty-face-m.svg', happy: '/redesign/art/desi_aunty-face-happy.svg', shock: '/redesign/art/desi_aunty-face-shock.svg', side: '/redesign/art/desi_aunty-face-side.svg', angry: '/redesign/art/desi_aunty-face-angry.svg' } },
  posh_banker: { body: '/redesign/art/posh_banker-body.svg', bodytalk: '/redesign/art/posh_banker-bodytalk.svg', head: '/redesign/art/posh_banker-head.svg', talk: '/redesign/art/posh_banker-talk.svg', pbody: '/redesign/art/posh_banker-pbody.svg', pbodytalk: '/redesign/art/posh_banker-pbodytalk.svg', phead: '/redesign/art/posh_banker-phead.svg', ptalk: '/redesign/art/posh_banker-ptalk.svg', still: '/redesign/art/posh_banker-still.svg', crown: null,
    face: { idle: '/redesign/art/posh_banker-face-idle.svg', blink: '/redesign/art/posh_banker-face-blink.svg', a: '/redesign/art/posh_banker-face-a.svg', o: '/redesign/art/posh_banker-face-o.svg', e: '/redesign/art/posh_banker-face-e.svg', m: '/redesign/art/posh_banker-face-m.svg', happy: '/redesign/art/posh_banker-face-happy.svg', shock: '/redesign/art/posh_banker-face-shock.svg', side: '/redesign/art/posh_banker-face-side.svg', angry: '/redesign/art/posh_banker-face-angry.svg' } },
  gen_z_bestie: { body: '/redesign/art/gen_z_bestie-body.svg', bodytalk: '/redesign/art/gen_z_bestie-bodytalk.svg', head: '/redesign/art/gen_z_bestie-head.svg', talk: '/redesign/art/gen_z_bestie-talk.svg', pbody: '/redesign/art/gen_z_bestie-pbody.svg', pbodytalk: '/redesign/art/gen_z_bestie-pbodytalk.svg', phead: '/redesign/art/gen_z_bestie-phead.svg', ptalk: '/redesign/art/gen_z_bestie-ptalk.svg', still: '/redesign/art/gen_z_bestie-still.svg', crown: null,
    face: { idle: '/redesign/art/gen_z_bestie-face-idle.svg', blink: '/redesign/art/gen_z_bestie-face-blink.svg', a: '/redesign/art/gen_z_bestie-face-a.svg', o: '/redesign/art/gen_z_bestie-face-o.svg', e: '/redesign/art/gen_z_bestie-face-e.svg', m: '/redesign/art/gen_z_bestie-face-m.svg', happy: '/redesign/art/gen_z_bestie-face-happy.svg', shock: '/redesign/art/gen_z_bestie-face-shock.svg', side: '/redesign/art/gen_z_bestie-face-side.svg', angry: '/redesign/art/gen_z_bestie-face-angry.svg' } },
  wise_shifu: { body: '/redesign/art/wise_shifu-body.svg', bodytalk: '/redesign/art/wise_shifu-bodytalk.svg', head: '/redesign/art/wise_shifu-head.svg', talk: '/redesign/art/wise_shifu-talk.svg', pbody: '/redesign/art/wise_shifu-pbody.svg', pbodytalk: '/redesign/art/wise_shifu-pbodytalk.svg', phead: '/redesign/art/wise_shifu-phead.svg', ptalk: '/redesign/art/wise_shifu-ptalk.svg', still: '/redesign/art/wise_shifu-still.svg', crown: '/redesign/art/wise_shifu-crown.svg',
    face: { idle: '/redesign/art/wise_shifu-face-idle.svg', blink: '/redesign/art/wise_shifu-face-blink.svg', a: '/redesign/art/wise_shifu-face-a.svg', o: '/redesign/art/wise_shifu-face-o.svg', e: '/redesign/art/wise_shifu-face-e.svg', m: '/redesign/art/wise_shifu-face-m.svg', happy: '/redesign/art/wise_shifu-face-happy.svg', shock: '/redesign/art/wise_shifu-face-shock.svg', side: '/redesign/art/wise_shifu-face-side.svg', angry: '/redesign/art/wise_shifu-face-angry.svg' } },
};

// Mood faces, still (s) and talking (a/e/o/m), rendered like the app's SolonCharacterAvatar:
// the mood keeps its eyes and brows while the mouth lip-syncs, and an angry closed mouth grits.
const MOOD_ART = {"african_mum":{"angry":{"s":"/redesign/art/african_mum-mood-angry.svg","a":"/redesign/art/african_mum-mood-angry-a.svg","e":"/redesign/art/african_mum-mood-angry-e.svg","o":"/redesign/art/african_mum-mood-angry-o.svg"},"happy":{"s":"/redesign/art/african_mum-mood-happy.svg","a":"/redesign/art/african_mum-mood-happy-a.svg","e":"/redesign/art/african_mum-mood-happy-e.svg","o":"/redesign/art/african_mum-mood-happy-o.svg","m":"/redesign/art/african_mum-mood-happy-m.svg"},"side":{"s":"/redesign/art/african_mum-mood-side.svg","a":"/redesign/art/african_mum-mood-side-a.svg","e":"/redesign/art/african_mum-mood-side-e.svg","o":"/redesign/art/african_mum-mood-side-o.svg","m":"/redesign/art/african_mum-mood-side-m.svg"},"shock":{"s":"/redesign/art/african_mum-mood-shock.svg","a":"/redesign/art/african_mum-mood-shock-a.svg","e":"/redesign/art/african_mum-mood-shock-e.svg","o":"/redesign/art/african_mum-mood-shock-o.svg","m":"/redesign/art/african_mum-mood-shock-m.svg"}},"desi_aunty":{"angry":{"s":"/redesign/art/desi_aunty-mood-angry.svg","a":"/redesign/art/desi_aunty-mood-angry-a.svg","e":"/redesign/art/desi_aunty-mood-angry-e.svg","o":"/redesign/art/desi_aunty-mood-angry-o.svg"},"happy":{"s":"/redesign/art/desi_aunty-mood-happy.svg","a":"/redesign/art/desi_aunty-mood-happy-a.svg","e":"/redesign/art/desi_aunty-mood-happy-e.svg","o":"/redesign/art/desi_aunty-mood-happy-o.svg","m":"/redesign/art/desi_aunty-mood-happy-m.svg"},"side":{"s":"/redesign/art/desi_aunty-mood-side.svg","a":"/redesign/art/desi_aunty-mood-side-a.svg","e":"/redesign/art/desi_aunty-mood-side-e.svg","o":"/redesign/art/desi_aunty-mood-side-o.svg","m":"/redesign/art/desi_aunty-mood-side-m.svg"},"shock":{"s":"/redesign/art/desi_aunty-mood-shock.svg","a":"/redesign/art/desi_aunty-mood-shock-a.svg","e":"/redesign/art/desi_aunty-mood-shock-e.svg","o":"/redesign/art/desi_aunty-mood-shock-o.svg","m":"/redesign/art/desi_aunty-mood-shock-m.svg"}},"gen_z_bestie":{"angry":{"s":"/redesign/art/gen_z_bestie-mood-angry.svg","a":"/redesign/art/gen_z_bestie-mood-angry-a.svg","e":"/redesign/art/gen_z_bestie-mood-angry-e.svg","o":"/redesign/art/gen_z_bestie-mood-angry-o.svg"},"happy":{"s":"/redesign/art/gen_z_bestie-mood-happy.svg","a":"/redesign/art/gen_z_bestie-mood-happy-a.svg","e":"/redesign/art/gen_z_bestie-mood-happy-e.svg","o":"/redesign/art/gen_z_bestie-mood-happy-o.svg","m":"/redesign/art/gen_z_bestie-mood-happy-m.svg"},"side":{"s":"/redesign/art/gen_z_bestie-mood-side.svg","a":"/redesign/art/gen_z_bestie-mood-side-a.svg","e":"/redesign/art/gen_z_bestie-mood-side-e.svg","o":"/redesign/art/gen_z_bestie-mood-side-o.svg","m":"/redesign/art/gen_z_bestie-mood-side-m.svg"},"shock":{"s":"/redesign/art/gen_z_bestie-mood-shock.svg","a":"/redesign/art/gen_z_bestie-mood-shock-a.svg","e":"/redesign/art/gen_z_bestie-mood-shock-e.svg","o":"/redesign/art/gen_z_bestie-mood-shock-o.svg","m":"/redesign/art/gen_z_bestie-mood-shock-m.svg"}},"posh_banker":{"angry":{"s":"/redesign/art/posh_banker-mood-angry.svg","a":"/redesign/art/posh_banker-mood-angry-a.svg","e":"/redesign/art/posh_banker-mood-angry-e.svg","o":"/redesign/art/posh_banker-mood-angry-o.svg"},"happy":{"s":"/redesign/art/posh_banker-mood-happy.svg","a":"/redesign/art/posh_banker-mood-happy-a.svg","e":"/redesign/art/posh_banker-mood-happy-e.svg","o":"/redesign/art/posh_banker-mood-happy-o.svg","m":"/redesign/art/posh_banker-mood-happy-m.svg"},"side":{"s":"/redesign/art/posh_banker-mood-side.svg","a":"/redesign/art/posh_banker-mood-side-a.svg","e":"/redesign/art/posh_banker-mood-side-e.svg","o":"/redesign/art/posh_banker-mood-side-o.svg","m":"/redesign/art/posh_banker-mood-side-m.svg"},"shock":{"s":"/redesign/art/posh_banker-mood-shock.svg","a":"/redesign/art/posh_banker-mood-shock-a.svg","e":"/redesign/art/posh_banker-mood-shock-e.svg","o":"/redesign/art/posh_banker-mood-shock-o.svg","m":"/redesign/art/posh_banker-mood-shock-m.svg"}},"solon":{"angry":{"s":"/redesign/art/solon-mood-angry.svg","a":"/redesign/art/solon-mood-angry-a.svg","e":"/redesign/art/solon-mood-angry-e.svg","o":"/redesign/art/solon-mood-angry-o.svg"},"happy":{"s":"/redesign/art/solon-mood-happy.svg","a":"/redesign/art/solon-mood-happy-a.svg","e":"/redesign/art/solon-mood-happy-e.svg","o":"/redesign/art/solon-mood-happy-o.svg","m":"/redesign/art/solon-mood-happy-m.svg"},"side":{"s":"/redesign/art/solon-mood-side.svg","a":"/redesign/art/solon-mood-side-a.svg","e":"/redesign/art/solon-mood-side-e.svg","o":"/redesign/art/solon-mood-side-o.svg","m":"/redesign/art/solon-mood-side-m.svg"},"shock":{"s":"/redesign/art/solon-mood-shock.svg","a":"/redesign/art/solon-mood-shock-a.svg","e":"/redesign/art/solon-mood-shock-e.svg","o":"/redesign/art/solon-mood-shock-o.svg","m":"/redesign/art/solon-mood-shock-m.svg"}},"wise_shifu":{"angry":{"s":"/redesign/art/wise_shifu-mood-angry.svg","a":"/redesign/art/wise_shifu-mood-angry-a.svg","e":"/redesign/art/wise_shifu-mood-angry-e.svg","o":"/redesign/art/wise_shifu-mood-angry-o.svg"},"happy":{"s":"/redesign/art/wise_shifu-mood-happy.svg","a":"/redesign/art/wise_shifu-mood-happy-a.svg","e":"/redesign/art/wise_shifu-mood-happy-e.svg","o":"/redesign/art/wise_shifu-mood-happy-o.svg","m":"/redesign/art/wise_shifu-mood-happy-m.svg"},"side":{"s":"/redesign/art/wise_shifu-mood-side.svg","a":"/redesign/art/wise_shifu-mood-side-a.svg","e":"/redesign/art/wise_shifu-mood-side-e.svg","o":"/redesign/art/wise_shifu-mood-side-o.svg","m":"/redesign/art/wise_shifu-mood-side-m.svg"},"shock":{"s":"/redesign/art/wise_shifu-mood-shock.svg","a":"/redesign/art/wise_shifu-mood-shock-a.svg","e":"/redesign/art/wise_shifu-mood-shock-e.svg","o":"/redesign/art/wise_shifu-mood-shock-o.svg","m":"/redesign/art/wise_shifu-mood-shock-m.svg"}}};
// How each caller sounds on the phone: the face they talk with.
const CALL_MOOD = { african_mum: 'angry', posh_banker: 'side', gen_z_bestie: 'shock', desi_aunty: 'side', wise_shifu: 'happy', solon: 'happy' };

// Real screens captured from main ad8a703b (26 Oct, local test account).
const SHOT = {
  home: '/redesign/shots/home.jpg', homeStreak: '/redesign/shots/home-streak.jpg', budgets: '/redesign/shots/budgets.jpg', goals: '/redesign/shots/goals.jpg',
  stash: '/redesign/shots/stashbot.jpg', stashDress: '/redesign/shots/stash-dress.jpg', stashWizard: '/redesign/shots/stash-wizard.jpg', chat: '/redesign/shots/chat.jpg',
  atlas: '/redesign/shots/atlas.jpg', atlasRoast: '/redesign/shots/atlas-roast.jpg', roastHeat: '/redesign/shots/roast-heat.jpg', scan: '/redesign/shots/scan.jpg',
  addExpense: '/redesign/shots/add-expense.jpg', logged: '/redesign/shots/logged.jpg', membership: '/redesign/shots/membership.jpg', profile: '/redesign/shots/profile.jpg',
  obWelcome: '/redesign/shots/ob-welcome.jpg', obMoney: '/redesign/shots/ob-money.jpg', obDate: '/redesign/shots/ob-date.jpg', obStatement: '/redesign/shots/ob-statement.jpg',
  obBills: '/redesign/shots/ob-bills.jpg', obPlan: '/redesign/shots/ob-plan.jpg', obSave: '/redesign/shots/ob-save.jpg',
};
// The app's own 3D Stash Bot scene (marketing-site/pet/scene.js at main ad8a703b, built from stash-pet/scene.js).
const BOT_SCENE = '/pet/scene.js';

const SOLON_LINE = 'Skip it. That’s most of your safe-to-spend until Friday.';
// Word start times (seconds) for each recorded voice line, aligned to the clip.
const CH = {
  solon: { name: 'Solon', self: 'Solon', color: '#10B981', voice: null, dur: 0,
    words: SOLON_LINE.split(' ').map((w, i) => [i * 0.34, w]) },
  african_mum: { name: 'African Mum', self: 'Mommy', color: '#F5A524', voice: '/redesign/audio/african_mum.mp3', dur: 17.5,
    words: [[0,"Ah"],[0.3,"ah!"],[1.21,"Eleven"],[1.64,"delivery"],[2.18,"orders"],[2.61,"in"],[2.83,"one"],[3.1,"month."],[4.31,"Eleven!"],[5.46,"£214."],[7.76,"Do"],[7.94,"you"],[8.17,"think"],[8.48,"money"],[8.8,"grows"],[9.12,"on"],[9.3,"trees?"],[10.46,"We"],[10.64,"have"],[10.91,"food"],[11.18,"at"],[11.36,"home."],[12.12,"That"],[12.35,"is"],[12.76,"three"],[13.05,"bags"],[13.3,"of"],[13.47,"rice"],[13.72,"and"],[13.93,"the"],[14.14,"light"],[14.44,"bill,"],[15.23,"gone"],[15.47,"on"],[15.63,"jollof"],[15.95,"you"],[16.15,"did"],[16.35,"not"],[16.55,"even"],[16.79,"cook."]] },
  desi_aunty: { name: 'Desi Aunty', self: 'Aunty', color: '#17A398', voice: '/redesign/audio/desi_aunty.mp3', dur: 16.56,
    words: [[0.05,"Beta."],[1.44,"£214"],[3.13,"on"],[3.33,"delivery"],[3.84,"this"],[4.15,"month."],[5.44,"That"],[5.71,"is"],[5.9,"nearly"],[6.26,"a"],[6.4,"tola"],[6.68,"of"],[6.86,"gold,"],[7.67,"gone"],[8.0,"on"],[8.22,"burritos."],[9.62,"Sharma"],[10.03,"ji's"],[10.33,"son"],[10.58,"puts"],[10.89,"money"],[11.24,"away"],[11.55,"every"],[11.9,"month"],[12.52,"and"],[12.72,"still"],[13.0,"has"],[13.2,"time"],[13.44,"to"],[13.59,"call"],[13.83,"his"],[14.03,"mother."],[15.29,"There"],[15.52,"is"],[15.64,"dal"],[15.81,"at"],[15.93,"home."]] },
  posh_banker: { name: 'Posh Banker', self: 'Your Banker', color: '#8C2F45', voice: '/redesign/audio/posh_banker.mp3', dur: 22.23,
    words: [[0.05,"Declined."],[1.72,"£214"],[3.96,"on"],[4.23,"delivery"],[4.91,"in"],[5.18,"a"],[5.38,"single"],[5.93,"month"],[6.97,"is,"],[7.26,"on"],[7.49,"reflection,"],[8.82,"not"],[9.14,"a"],[9.34,"triumph."],[10.96,"One"],[11.32,"does"],[11.74,"not"],[12.1,"finance"],[12.74,"a"],[12.96,"takeaway"],[13.67,"habit"],[14.71,"on"],[14.97,"an"],[15.24,"overdraft"],[16.48,"charging"],[17.07,"39%."],[18.31,"Do"],[19.55,"try"],[19.82,"not"],[20.09,"to"],[20.31,"make"],[20.64,"a"],[20.8,"habit"],[21.18,"of"],[21.4,"this."]] },
  gen_z_bestie: { name: 'Gen Z Bestie', self: 'Bestie', color: '#C5EE4F', voice: '/redesign/audio/gen_z_bestie.mp3', dur: 12.56,
    words: [[0.03,"Bestie,"],[0.74,"no."],[0.97,"No"],[1.16,"because"],[1.58,"the"],[1.81,"receipts."],[2.32,"Eleven"],[2.7,"delivery"],[3.16,"orders,"],[3.88,"£214"],[5.39,"in"],[5.57,"one"],[5.8,"month."],[6.16,"It's"],[6.44,"giving"],[6.8,"overdraft."],[7.65,"This"],[7.88,"is"],[8.04,"your"],[8.27,"villain"],[8.62,"origin"],[8.93,"story."],[9.56,"Move"],[9.77,"20"],[10.05,"to"],[10.19,"the"],[10.37,"pot"],[10.54,"tonight"],[10.86,"and"],[11.04,"we"],[11.18,"never"],[11.42,"speak"],[11.67,"of"],[11.81,"this"],[12.02,"again."]] },
  wise_shifu: { name: 'Wise Shifu', self: 'Shifu', color: '#4D5FB0', voice: '/redesign/audio/wise_shifu.mp3', dur: 17.74,
    words: [[0.05,"Ah,"],[1.16,"sit"],[1.45,"down."],[2.43,"£214."],[5.48,"Eleven"],[5.91,"times"],[6.29,"a"],[6.46,"stranger"],[7.28,"brought"],[7.67,"you"],[7.89,"rice."],[9.33,"Eleven?"],[10.73,"My"],[10.88,"friend,"],[11.23,"I've"],[11.46,"seen"],[11.69,"monsoons"],[12.08,"with"],[12.31,"less"],[12.54,"commitment."],[13.9,"The"],[14.12,"bamboo"],[14.47,"bends,"],[15.18,"but"],[15.36,"the"],[15.53,"bamboo"],[15.81,"does"],[16.03,"not"],[16.2,"order"],[16.45,"delivery"],[16.8,"at"],[16.94,"midnight."]] },
};
CH.solon.dur = CH.solon.words.length * 0.34 + 0.6;

// Which part of each recording plays at each heat: opener, the jab, the long roast, all of it.
const HEAT_SEG = {
  african_mum: [[0, 3.6], [7.7, 9.75], [7.7, 17.1], [0, 17.5]],
  desi_aunty: [[0, 4.6], [5.4, 8.85], [5.4, 14.45], [0, 16.56]],
  posh_banker: [[0, 6.45], [10.9, 17.95], [10.9, 22.23], [0, 22.23]],
  gen_z_bestie: [[0, 3.6], [7.6, 9.3], [3.85, 12.3], [0, 12.56]],
  wise_shifu: [[0, 4.75], [10.7, 13.1], [9.3, 17.4], [0, 17.74]],
};
const ROLL = [['desi_aunty', [0, 0.55]], ['posh_banker', [0, 0.98]], ['gen_z_bestie', [0, 1.1]], ['wise_shifu', [0.05, 1.9]], ['african_mum', [10.4, 11.75]]];
const PUNCH = /£|!|\?|^(Declined\.|no\.|overdraft\.|triumph\.|villain|Beta\.|burritos\.|jollof|commitment\.|midnight\.|Eleven)/;
const HEAT = {
  1: { label: 'Mild', tag: 'A gentle nudge.', cta: 'Roast me gently', face: 'happy' },
  2: { label: 'Medium', tag: 'Receipts attached. Politely highlighted.', cta: 'Roast me', face: 'side' },
  3: { label: 'Savage', tag: 'You asked for this. Twice.', cta: 'Bring the heat', face: 'angry' },
  4: { label: 'No Mercy', tag: "Hope you weren't emotionally attached to that takeaway habit.", cta: 'Show no mercy', face: 'angry' },
};
// Classic fire palette, black through red and yellow to white.
const FIRE_PAL = [[7,7,7],[31,7,7],[47,15,7],[71,15,7],[87,23,7],[103,31,7],[119,31,7],[143,39,7],[159,47,7],[175,63,7],[191,71,7],[199,71,7],[223,79,7],[223,87,7],[223,87,7],[215,95,7],[215,95,7],[215,103,15],[207,111,15],[207,119,15],[207,127,15],[207,135,23],[199,135,23],[199,143,23],[199,151,31],[191,159,31],[191,159,31],[191,167,39],[191,167,39],[191,175,47],[183,175,47],[183,183,47],[183,183,55],[207,207,111],[223,223,159],[239,239,199],[255,255,255]];

const FILM = [
  { src: 'obWelcome', label: 'Welcome' }, { src: 'obMoney', label: 'What you have now' }, { src: 'obDate', label: 'When money lands' },
  { src: 'obStatement', label: 'Got a statement? (optional)' }, { src: 'obBills', label: 'What needs paying' }, { src: 'obPlan', label: 'Your plan' }, { src: 'obSave', label: 'Keep your plan · 14 days free' },
];

// The dashboard demo starts where the captured account stood: £292.80 left of £320.70.
const D_LIMIT = 320.70;
const D_BASE = 27.90;
const D_WALLET = 1126.05;
const D_BUD_TOTAL = 120;
const D_POTS = [
  { cat: 'Food', name: 'Food', week: 50.77, base: 27.90 },
  { cat: 'Transport', name: 'Transport', week: 18.46, base: 0 },
  { cat: 'Shopping', name: 'Shopping', week: 13.85, base: 0 },
  { cat: 'Entertainment', name: 'Entertainment', week: 27.69, base: 0 },
];
const QUICK = [
  { id: 'coffee', label: 'Coffee', amount: 4.5, cat: 'Food' },
  { id: 'meal', label: 'Meal deal', amount: 3.85, cat: 'Food' },
  { id: 'train', label: 'Train', amount: 12.8, cat: 'Transport' },
  { id: 'cinema', label: 'Cinema', amount: 11.5, cat: 'Entertainment' },
];
const TABS = [['home', 'Dashboard'], ['goals', 'Goals'], ['stash', 'Stash'], ['chat', 'Chat'], ['profile', 'Profile']];
const TAB_SHOT = { goals: ['goals', 'The Goals screen'], stash: ['stash', 'Stash Bot, the money pet'], chat: ['chat', 'Chat: your coach by message or call'], profile: ['profile', 'Profile: Stash Bot, money and your free Pro'] };
const MEMBER_SHOT = ['membership', 'Your free Pro: nothing is charged when it ends'];

const WEEK = 273.56;
const DAYS = 5;
const ITEMS = [
  { id: 'coffee', label: 'Coffee', price: 4.5 },
  { id: 'takeaway', label: 'Takeaway', price: 24 },
  { id: 'night', label: 'Night out', price: 60 },
  { id: 'trainers', label: 'Trainers', price: 145 },
];
const FAQ = [
  { q: 'How does the 14-day free trial work?', a: 'New UK accounts get 14 days of Stash Pro, free, with no card. You see the price three days before it ends, and nothing is charged unless you choose to keep Pro. If you don’t, everything you added stays yours to see and export.' },
  { q: 'Do I need to link my bank?', a: 'No. Screenshot your bank app, snap a receipt or upload a statement and Stash reads it. Your number stays honest without handing over your login.' },
  { q: 'How does Stash work out my number?', a: 'It takes the money you have now, takes out rent and bills due before your next money lands and what’s held for your goals, then spreads the rest across the days until then.' },
  { q: 'Is it only for students?', a: 'It’s built for students, whether money comes from a loan, a grant, wages or home, but it works for anyone whose money arrives in lumps.' },
  { q: 'Where does my data live?', a: 'Built in the UK. Your account is stored in the EU (Stockholm) under UK GDPR and encrypted in transit and at rest. A few AI and crash-reporting providers process data in the US under standard contractual clauses; the privacy notice lists them. Optional Face ID, Touch ID or fingerprint lock.' },
];
const TICKER = ['freshers’ week, round three', '£145 trainers at 1am', 'the 2am delivery', 'a train home on impulse', 'the third night out this week', 'a flash sale that “ends tonight”'];
const TICKER_B = [['rent,', 'counted'], ['phone bill,', 'counted'], ['Spotify,', 'counted'], ['Interrail fund,', 'counted'], ['food shop,', 'budgeted'], ['what’s left,', 'yours']];
const WALL = ['homeStreak', 'budgets', 'obWelcome', 'goals', 'stash', 'stashWizard', 'obPlan', 'chat', 'atlas', 'obSave', 'scan', 'addExpense', 'membership', 'obBills', 'roastHeat', 'logged'];

// Stash Bot's wardrobe, from the app's catalogue (lib/stashPet/catalog.ts). Founder and invite pieces are left out.
const BOT_SLOTS = [{"id":"hat","name":"Hats"},{"id":"top","name":"Tops"},{"id":"neck","name":"Neck"},{"id":"hand","name":"In hand"},{"id":"back","name":"Back"},{"id":"bag","name":"Bags"},{"id":"glasses","name":"Glasses"},{"id":"watch","name":"Watches"}];
const BOT_ITEMS = {"hat":[{"id":"bow","name":"Bow","price":60,"min":"baby"},{"id":"beanie","name":"Beanie","price":80,"min":"baby"},{"id":"cap","name":"Cap","price":100,"min":"baby"},{"id":"bucket","name":"Bucket hat","price":120,"min":"baby"},{"id":"headphones","name":"Headphones","price":150,"min":"baby"},{"id":"crown","name":"Crown","price":600,"min":"grown"},{"id":"party","name":"Party hat","price":70,"min":"baby"},{"id":"beret","name":"Beret","price":90,"min":"baby"},{"id":"chef","name":"Chef hat","price":110,"min":"baby"},{"id":"tophat","name":"Top hat","price":140,"min":"baby"},{"id":"flowercrown","name":"Flower crown","price":160,"min":"baby"},{"id":"halo","name":"Golden halo","price":0,"min":"baby","pro":true},{"id":"wizard","name":"Wizard hat","price":0,"min":"baby","pro":true},{"id":"viking","name":"Viking helmet","price":0,"min":"baby","pro":true},{"id":"cowboy","name":"Cowboy hat","price":0,"min":"baby","pro":true}],"top":[{"id":"tee","name":"Coin tee","price":60,"min":"kid"},{"id":"stripes","name":"Stripes","price":90,"min":"kid"},{"id":"hawaiian","name":"Hawaiian","price":120,"min":"kid"},{"id":"hoodie","name":"Hoodie","price":150,"min":"kid"},{"id":"varsity","name":"Varsity","price":200,"min":"kid"},{"id":"suit","name":"Suit","price":250,"min":"kid"},{"id":"tiedye","name":"Tie-dye","price":110,"min":"kid"},{"id":"football","name":"Football shirt","price":140,"min":"kid"},{"id":"denim","name":"Denim jacket","price":180,"min":"kid"},{"id":"puffer","name":"Puffer jacket","price":220,"min":"kid"},{"id":"galaxy","name":"Galaxy hoodie","price":0,"min":"kid","pro":true},{"id":"tracksuit","name":"Gold tracksuit","price":0,"min":"kid","pro":true}],"neck":[{"id":"bowtie","name":"Bow tie","price":50,"min":"kid"},{"id":"scarf","name":"Scarf","price":100,"min":"kid"},{"id":"chain","name":"Gold chain","price":180,"min":"kid"},{"id":"chain67","name":"67 chain","price":67,"min":"kid"},{"id":"bandana","name":"Bandana","price":70,"min":"kid"},{"id":"medal","name":"Gold medal","price":120,"min":"kid"},{"id":"pearls","name":"Pearls","price":160,"min":"kid"},{"id":"icechain","name":"Iced-out chain","price":0,"min":"kid","pro":true}],"hand":[{"id":"coin","name":"Gold coin","price":50,"min":"kid"},{"id":"balloon","name":"Balloon","price":70,"min":"kid"},{"id":"matcha","name":"Iced matcha","price":90,"min":"kid"},{"id":"boba","name":"Boba tea","price":90,"min":"kid"},{"id":"receipt","name":"Receipt","price":40,"min":"kid"},{"id":"icecream","name":"Ice cream","price":60,"min":"kid"},{"id":"coffee","name":"Coffee","price":80,"min":"kid"},{"id":"piggy","name":"Piggy bank","price":100,"min":"kid"},{"id":"phone","name":"Phone","price":130,"min":"kid"},{"id":"trophy","name":"Gold trophy","price":0,"min":"kid","pro":true}],"back":[{"id":"backpack","name":"Backpack","price":150,"min":"kid"},{"id":"wings","name":"Wings","price":350,"min":"teen"},{"id":"cape","name":"Cape","price":300,"min":"grown"},{"id":"jetpack","name":"Jetpack","price":400,"min":"grown"},{"id":"skateboard","name":"Skateboard","price":220,"min":"kid"},{"id":"guitar","name":"Guitar","price":280,"min":"teen"},{"id":"goldpack","name":"Gold backpack","price":0,"min":"kid","pro":true}],"bag":[{"id":"bumbag","name":"Bum bag","price":90,"min":"kid"},{"id":"crossbody","name":"Crossbody","price":120,"min":"kid"},{"id":"moneysack","name":"Money sack","price":200,"min":"kid"},{"id":"tote","name":"Tote bag","price":100,"min":"kid"},{"id":"designer","name":"Designer bag","price":0,"min":"kid","pro":true}],"glasses":[{"id":"round","name":"Round specs","price":90,"min":"baby"},{"id":"star","name":"Star specs","price":120,"min":"baby"},{"id":"shades","name":"Shades","price":150,"min":"baby"},{"id":"visor","name":"Cyber visor","price":200,"min":"baby"},{"id":"hearts","name":"Heart specs","price":110,"min":"baby"},{"id":"goggles","name":"Ski goggles","price":170,"min":"baby"},{"id":"aviators","name":"Gold aviators","price":0,"min":"baby","pro":true}],"watch":[{"id":"sport","name":"Sport","price":80,"min":"kid"},{"id":"classic","name":"Classic","price":120,"min":"kid"},{"id":"smart","name":"Smart","price":150,"min":"kid"},{"id":"diamond","name":"Diamond","price":500,"min":"kid"},{"id":"beads","name":"Bead bracelet","price":60,"min":"kid"},{"id":"fitband","name":"Fitness band","price":160,"min":"kid"},{"id":"goldwatch","name":"Gold watch","price":0,"min":"kid","pro":true}]};
const BOT_SHELLS = [{"id":"cloud","name":"Cloud","hex":"#eef2f7","price":0},{"id":"mint","name":"Mint","hex":"#c6f6dd","price":0},{"id":"peach","name":"Peach","hex":"#fed7aa","price":0},{"id":"blush","name":"Blush","hex":"#fbcfe8","price":0},{"id":"lilac","name":"Lilac","hex":"#ddd6fe","price":0},{"id":"sky","name":"Sky","hex":"#bae6fd","price":0},{"id":"lemon","name":"Lemon","hex":"#fef08a","price":0},{"id":"coral","name":"Coral","hex":"#fecaca","price":0},{"id":"black","name":"Black","hex":"#23272f","price":150},{"id":"graphite","name":"Graphite","hex":"#64748b","price":120},{"id":"cherry","name":"Cherry","hex":"#fb7185","price":150},{"id":"ocean","name":"Ocean","hex":"#60a5fa","price":150},{"id":"gold","name":"Gold","hex":"#fcd34d","price":250},{"id":"holo","name":"Holo","hex":"#eef0ff","price":0,"pro":true}];
const BOT_LEDS = [{"id":"green","name":"Green","hex":"#34d399","price":0},{"id":"blue","name":"Blue","hex":"#60a5fa","price":0},{"id":"pink","name":"Pink","hex":"#f472b6","price":0},{"id":"white","name":"White","hex":"#f1f5f9","price":0},{"id":"teal","name":"Teal","hex":"#2dd4bf","price":60},{"id":"cyan","name":"Cyan","hex":"#22d3ee","price":60},{"id":"purple","name":"Purple","hex":"#a78bfa","price":60},{"id":"lime","name":"Lime","hex":"#a3e635","price":60}];
const BOT_FACES = [{"id":"dots","name":"Dots","price":0},{"id":"big","name":"Big eyes","price":0},{"id":"cat","name":"Cat","price":0},{"id":"sunny","name":"Sunny","price":0},{"id":"robot","name":"Robot","price":0},{"id":"calm","name":"Calm","price":0},{"id":"wink","name":"Wink","price":80},{"id":"smirk","name":"Smirk","price":80},{"id":"tongue","name":"Cheeky","price":80},{"id":"kawaii","name":"Squee","price":90},{"id":"shy","name":"Shy","price":90},{"id":"heart","name":"Heart eyes","price":100},{"id":"star","name":"Star eyes","price":100},{"id":"sparkle","name":"Sparkle","price":120},{"id":"pixel","name":"Pixel","price":120},{"id":"money","name":"Money eyes","price":150}];
// Tile icons from the pet playground (marketing-site/pet), shown until the scene sends real 3D pictures.
const TEE = 'M12 4 L4 10 L8 16 L12 14 L12 30 L28 30 L28 14 L32 16 L36 10 L28 4 C26 8 14 8 12 4 Z';
const DOT = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
const P = (d, f) => `<path d="${d}" fill="${f}"/>`;
const BOT_ICON = {
  bow: P('M20 16 L6 6 L6 26 Z M20 16 L34 6 L34 26 Z', '#f472b6') + P(DOT(20, 16, 4), '#db2777'),
  beanie: P('M6 24 C6 4 34 4 34 24 Z', '#f97316') + P('M4 20 h32 v8 h-32 Z', '#c2410c') + P(DOT(20, 4, 3.5), '#fdba74'),
  cap: P('M4 22 C4 6 28 6 28 22 Z', '#2563eb') + P('M24 18 h14 v4 h-14 Z', '#1e3a8a'),
  bucket: P('M10 20 L13 6 L27 6 L30 20 Z', '#84cc16') + P('M3 19 h34 v6 h-34 Z', '#4d7c0f'),
  headphones: P('M5 22 C5 0 35 0 35 22 L31 22 C31 5 9 5 9 22 Z', '#1f2937') + P('M2 15 h9 v13 h-9 Z M29 15 h9 v13 h-9 Z', '#f43f5e'),
  crown: P('M6 26 L8 6 L15 15 L20 3 L25 15 L32 6 L34 26 Z', '#fbbf24') + P(DOT(20, 20, 2.6), '#ef4444'),
  tee: P(TEE, '#10b981') + P(DOT(20, 17, 3.5), '#fbbf24'),
  stripes: P(TEE, '#f8fafc') + P('M12 13 h16 v3 h-16 Z M12 19 h16 v3 h-16 Z M12 25 h16 v3 h-16 Z', '#1e3a8a'),
  hawaiian: P(TEE, '#f97316') + P(DOT(16, 16, 2.5) + ' ' + DOT(24, 22, 2.5) + ' ' + DOT(17, 26, 2), '#fde68a'),
  hoodie: P(TEE, '#64748b') + P('M14 20 h12 v7 h-12 Z', '#475569'),
  varsity: P(TEE, '#1e3a8a') + P('M12 27 h16 v3 h-16 Z', '#f8fafc'),
  suit: P(TEE, '#111827') + P('M18 8 h4 l1 14 l-3 4 l-3 -4 Z', '#dc2626'),
  bowtie: P('M20 16 L6 8 L6 24 Z M20 16 L34 8 L34 24 Z', '#f43f5e') + P(DOT(20, 16, 3.5), '#be123c'),
  scarf: P('M4 8 C14 14 26 14 36 8 L36 16 C26 22 14 22 4 16 Z', '#10b981') + P('M24 16 h7 v14 h-7 Z', '#047857'),
  chain: P('M4 4 C10 22 30 22 36 4 L33 4 C28 18 12 18 7 4 Z', '#fbbf24') + P(DOT(20, 23, 5), '#fbbf24'),
  chain67: '<path d="M5 3 C9 18 31 18 35 3" fill="none" stroke="#e5e7eb" stroke-width="2.4" stroke-dasharray="2.2 1.3"/><rect x="10.5" y="14" width="19" height="15" rx="3.5" fill="#fbbf24"/><text x="20" y="25.6" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="11" fill="#78350f">67</text>',
  matcha: '<rect x="10" y="5" width="20" height="4" rx="2" fill="#cbd5e1"/><path d="M12 9 h16 l-.8 6 h-14.4 Z" fill="#e2e8f0" opacity=".7"/><path d="M12.8 15 h14.4 l-.9 8 h-12.6 Z" fill="#84cc16"/><path d="M13.7 23 h12.6 l-.8 7 h-11 Z" fill="#f4f1e6"/><path d="M22 6 L27 0" stroke="#34d399" stroke-width="2.6" stroke-linecap="round"/>',
  boba: '<rect x="10" y="5" width="20" height="4" rx="2" fill="#cbd5e1"/><path d="M12 9 h16 l-2.2 21 h-11.6 Z" fill="#c08457"/><circle cx="16" cy="27" r="1.8" fill="#1f1308"/><circle cx="20" cy="26" r="1.8" fill="#1f1308"/><circle cx="24" cy="27" r="1.8" fill="#1f1308"/><circle cx="18" cy="23.5" r="1.8" fill="#1f1308"/><circle cx="22.5" cy="23.5" r="1.8" fill="#1f1308"/><path d="M22 6 L26 0" stroke="#f472b6" stroke-width="3.4" stroke-linecap="round"/>',
  coin: '<circle cx="20" cy="16" r="12" fill="#fbbf24"/><circle cx="20" cy="16" r="8.5" fill="none" stroke="#b45309" stroke-width="1.6"/><text x="20" y="20.6" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="12" fill="#92400e">£</text>',
  balloon: '<ellipse cx="20" cy="12" rx="9" ry="10.5" fill="#fb7185"/><path d="M18.5 22.5 h3 l-1.5 2.5 Z" fill="#e11d48"/><path d="M20 25 C17 28 23 29 20 32" fill="none" stroke="#cbd5e1" stroke-width="1.4"/>',
  backpack: P('M10 4 h20 a6 6 0 0 1 6 6 v20 h-32 v-20 a6 6 0 0 1 6 -6 Z', '#f59e0b') + P('M12 18 h16 v8 h-16 Z', '#b45309'),
  cape: P('M12 4 L28 4 L36 28 C26 31 14 31 4 28 Z', '#8b5cf6'),
  wings: P('M20 16 C10 2 0 6 2 16 C4 24 14 22 20 18 Z M20 16 C30 2 40 6 38 16 C36 24 26 22 20 18 Z', '#bae6fd'),
  jetpack: P('M6 3 h10 v22 h-10 Z M24 3 h10 v22 h-10 Z', '#94a3b8') + P('M7 25 L11 31 L15 25 Z M25 25 L29 31 L33 25 Z', '#f97316'),
  bumbag: P('M0 15 h40 v4 h-40 Z', '#1f2937') + P('M10 10 h20 a4 4 0 0 1 4 4 v8 a4 4 0 0 1 -4 4 h-20 a4 4 0 0 1 -4 -4 v-8 a4 4 0 0 1 4 -4 Z', '#ec4899'),
  crossbody: P('M4 2 L30 18 L28 21 L2 5 Z', '#7c2d12') + P('M20 15 h18 v15 h-18 Z', '#a16207'),
  moneysack: P('M8 24 C8 14 14 10 20 10 C26 10 32 14 32 24 C32 32 8 32 8 24 Z', '#d6b37a') + P('M15 10 h10 l-2 -6 h-6 Z', '#a16207') + '<text x="20" y="27" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="10" fill="#78350f">£</text>',
  round: '<circle cx="10" cy="16" r="6.5" fill="none" stroke="#f59e0b" stroke-width="2.4"/><circle cx="30" cy="16" r="6.5" fill="none" stroke="#f59e0b" stroke-width="2.4"/><path d="M16.5 15 h7" stroke="#f59e0b" stroke-width="2"/>',
  star: P('M10 7 L12.5 13 L18 13 L13.5 16.5 L15.5 22.5 L10 19 L4.5 22.5 L6.5 16.5 L2 13 L7.5 13 Z M30 7 L32.5 13 L38 13 L33.5 16.5 L35.5 22.5 L30 19 L24.5 22.5 L26.5 16.5 L22 13 L27.5 13 Z', '#f472b6'),
  shades: P('M2 10 h15 v11 h-15 Z M23 10 h15 v11 h-15 Z M17 13 h6 v2 h-6 Z', '#111827'),
  visor: P('M2 11 h36 v10 h-36 Z', '#22d3ee') + P('M6 13 h10 v2 h-10 Z', '#ffffff'),
  sport: P('M15 1 h10 v30 h-10 Z', '#a3e635') + P(DOT(20, 16, 7), '#0b1220'),
  classic: P('M15 1 h10 v30 h-10 Z', '#92400e') + P(DOT(20, 16, 8), '#fde68a'),
  smart: P('M15 1 h10 v30 h-10 Z', '#111827') + P('M12 8 h16 v16 h-16 Z', '#34d399'),
  diamond: P('M15 1 h10 v30 h-10 Z', '#e5e7eb') + P('M20 6 L28 16 L20 26 L12 16 Z', '#7dd3fc'),
  party: P('M20 2 L30 28 L10 28 Z', '#f472b6') + P('M14 18 L26 10 L27 13 L13 21 Z M12 25 L28 17 L29 20 L11 28 Z', '#fde047') + P(DOT(20, 3, 3), '#fde047'),
  beret: P('M3 20 C3 10 37 8 37 18 C37 24 3 26 3 20 Z', '#b91c1c') + P('M19 6 h3 v4 h-3 Z', '#b91c1c'),
  chef: P('M10 30 h20 v-8 h-20 Z', '#e2e8f0') + P(DOT(13, 15, 7) + ' ' + DOT(20, 11, 8) + ' ' + DOT(27, 15, 7), '#f8fafc'),
  tophat: P('M4 26 h32 v3 h-32 Z', '#111827') + P('M11 4 h18 v22 h-18 Z', '#111827') + P('M11 20 h18 v3 h-18 Z', '#dc2626'),
  flowercrown: P('M3 22 C12 28 28 28 37 22 L37 24 C28 30 12 30 3 24 Z', '#16a34a') + P(DOT(9, 21, 4), '#f9a8d4') + P(DOT(17, 24, 4), '#fde047') + P(DOT(25, 24, 4), '#ffffff') + P(DOT(32, 21, 4), '#c4b5fd'),
  tiedye: P(TEE, '#f472b6') + P(DOT(20, 18, 7), '#fde047') + P(DOT(20, 18, 4), '#60a5fa'),
  football: P(TEE, '#16a34a') + '<text x="20" y="25" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="11" fill="#f8fafc">10</text>',
  denim: P(TEE, '#3b6ea5') + P('M15 13 h5 v5 h-5 Z M21 13 h5 v5 h-5 Z', '#f59e0b'),
  puffer: P(TEE, '#0ea5e9') + P('M12 13 h16 v2 h-16 Z M12 19 h16 v2 h-16 Z M12 25 h16 v2 h-16 Z', '#0369a1'),
  bandana: P('M6 6 L34 6 L20 26 Z', '#dc2626') + P(DOT(14, 10, 1.6) + ' ' + DOT(20, 13, 1.6) + ' ' + DOT(26, 10, 1.6) + ' ' + DOT(20, 19, 1.6), '#ffffff'),
  medal: P('M12 2 L18 16 L22 16 L16 2 Z', '#2563eb') + P('M28 2 L22 16 L18 16 L24 2 Z', '#dc2626') + P(DOT(20, 22, 8), '#fbbf24') + '<text x="20" y="26" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="10" fill="#7c4a03">1</text>',
  pearls: P(DOT(8, 8, 2.6) + ' ' + DOT(11, 14, 2.6) + ' ' + DOT(15, 19, 2.6) + ' ' + DOT(20, 21, 2.6) + ' ' + DOT(25, 19, 2.6) + ' ' + DOT(29, 14, 2.6) + ' ' + DOT(32, 8, 2.6), '#fdf8f2'),
  receipt: P('M13 2 h14 v28 l-2.3 -2 l-2.3 2 l-2.3 -2 l-2.3 2 l-2.3 -2 l-2.5 2 Z', '#fafaf9') + P('M16 7 h8 v2 h-8 Z M16 12 h6 v2 h-6 Z M16 17 h8 v2 h-8 Z', '#a8a29e'),
  icecream: P('M14 15 L26 15 L20 31 Z', '#d6a061') + P(DOT(20, 12, 6.5), '#f9a8d4') + P(DOT(20, 5, 5), '#a7f3d0'),
  coffee: P('M12 6 h16 l-2 24 h-12 Z', '#f8fafc') + P('M12.8 14 h14.4 l-0.6 8 h-13.2 Z', '#92400e') + P('M11 3 h18 v4 h-18 Z', '#1f2937'),
  piggy: P('M6 18 C6 10 14 7 21 7 C29 7 34 12 34 18 C34 25 28 28 20 28 C12 28 6 25 6 18 Z', '#f9a8d4') + P('M30 14 h6 v7 h-6 Z', '#f472b6') + P('M17 6 h7 v2 h-7 Z', '#111827') + P(DOT(26, 14, 1.4), '#111827'),
  phone: P('M13 2 h14 a3 3 0 0 1 3 3 v22 a3 3 0 0 1 -3 3 h-14 a3 3 0 0 1 -3 -3 v-22 a3 3 0 0 1 3 -3 Z', '#111827') + P('M12.5 6 h15 v19 h-15 Z', '#0b1220') + P('M14 20 L18 15 L21 18 L26 11', '#0b1220') + '<path d="M14 20 L18 15 L21 18 L26 11" fill="none" stroke="#34d399" stroke-width="2"/>',
  skateboard: P('M14 3 h12 a4 4 0 0 1 4 4 v18 a4 4 0 0 1 -4 4 h-12 a4 4 0 0 1 -4 -4 v-18 a4 4 0 0 1 4 -4 Z', '#a78bfa') + P(DOT(12, 8, 2.4) + ' ' + DOT(28, 8, 2.4) + ' ' + DOT(12, 24, 2.4) + ' ' + DOT(28, 24, 2.4), '#fde68a'),
  guitar: P(DOT(16, 23, 8) + ' ' + DOT(20, 15, 6), '#c2763a') + P('M21 2 h4 v14 h-4 Z', '#3f2a1d') + P(DOT(17, 21, 2.4), '#1c1008'),
  tote: P('M8 12 h24 v18 h-24 Z', '#ece4d4') + '<path d="M14 12 C14 4 26 4 26 12" fill="none" stroke="#ece4d4" stroke-width="2.4"/>' + '<text x="20" y="24" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-weight="800" font-size="6.5" fill="#10b981">STASH</text>',
  hearts: P('M10 22 C2 16 4 9 10 12 C16 9 18 16 10 22 Z M30 22 C22 16 24 9 30 12 C36 9 38 16 30 22 Z', '#ef4444') + P('M17 13 h6 v2 h-6 Z', '#ef4444'),
  goggles: P('M3 11 h34 a3 3 0 0 1 3 3 v4 a3 3 0 0 1 -3 3 h-34 Z', '#2563eb') + P('M6 9 h28 a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -4 4 h-28 a4 4 0 0 1 -4 -4 v-6 a4 4 0 0 1 4 -4 Z', '#111827') + P('M8 11 h24 v10 h-24 Z', '#f97316'),
  beads: P(DOT(8, 16, 3.2), '#f472b6') + P(DOT(14, 22, 3.2), '#fde047') + P(DOT(20, 24, 3.2), '#60a5fa') + P(DOT(26, 22, 3.2), '#34d399') + P(DOT(32, 16, 3.2), '#a78bfa') + P(DOT(20, 8, 3.2), '#fb923c'),
  fitband: P('M15 1 h10 v30 h-10 Z', '#1f2937') + P('M13 11 h14 v10 h-14 Z', '#0b0f19') + P(DOT(24, 13, 1.4), '#34d399')
};
const BOT_STAGES = [['baby', 'Baby', 0], ['kid', 'Kid', 300], ['teen', 'Teen', 1000], ['grown', 'Grown', 2500]];
const BOT_CATS = BOT_SLOTS.map((x) => ({ id: x.id, label: x.name })).concat([{ id: 'colour', label: 'Colour' }, { id: 'face', label: 'Face' }, { id: 'light', label: 'Light' }]);
const BOT_FOCUS = { hat: 'head', glasses: 'head', top: 'body', neck: 'body', bag: 'body', hand: 'body', watch: 'body', back: 'back', colour: 'all', face: 'head', light: 'head' };
const BOT_LOOK = { colour: 'cloud', led: 'green', face: 'dots', wear: { hat: 'bow', top: null, neck: null, hand: 'matcha', back: null, bag: null, glasses: null, watch: null } };
const svgUri = (inner) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 32">' + inner + '</svg>');

const fmt = (n) => Math.max(0, n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = (n) => '£' + Math.round(Math.max(0, n)).toLocaleString('en-GB');
const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function alpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function mix(hex, to, t) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
const DEF = { voice: false, voiceUsed: false, caller: 0, hstate: 'home', secs: 0, talk: null, blinkId: null,
  dMask: false, dLogs: [], dGoal: 0, dToast: null, dTab: 'home', dOverlay: false, dShown: null,
  pMoney: 1450, pDays: 39, pBills: 650, pScreen: 0, pAuto: true, pShown: null, step: 0,
  left: WEEK, shown: WEEK, react: null, popping: false,
  heat: 2, roaster: 'posh_banker', rcPrint: false, roastDone: false, hit: false, rolled: false, rollWho: null,
  bot: 'idle', botLife: 1275, bucks: 675, botCat: 'hat', look: BOT_LOOK, owned: ['hat:bow', 'hand:matcha'], thumbs: {}, faceThumbs: {}, botNote: '',
  faq: -1, toast: '' };

class Component extends DCLogic {
  st() { return Object.assign({}, DEF, this.state || {}); }

  componentDidMount() {
    this.alive = true;
    this.audios = {};
    this.tw = {};
    this.rings = 0;
    this.tickFn = () => this.tick();
    this.root = document.querySelector('[data-stash-root]');
    this.blinkTimer = setInterval(() => this.blinkTick(), 750);
    this.bannerT = setTimeout(() => this.showBanner(), 2400);
    this.filmTimer = setInterval(() => {
      const s = this.st();
      if (this.alive && this.planVisible && s.pAuto) this.setState({ pScreen: (s.pScreen + 1) % FILM.length });
    }, 3200);
    if (this.root) {
      this.root.querySelectorAll('video').forEach((v) => { v.muted = true; v.loop = true; v.playsInline = true; const p = v.play(); if (p && p.catch) p.catch(() => {}); });
      if ('IntersectionObserver' in window) {
        this.io = new IntersectionObserver((ents) => ents.forEach((e) => this.onWatch(e.target.getAttribute('data-watch'), e.isIntersecting && e.intersectionRatio > 0.12)), { threshold: [0, 0.12, 0.4] });
        this.root.querySelectorAll('[data-watch]').forEach((el) => this.io.observe(el));
        this.stepIO = new IntersectionObserver((ents) => ents.forEach((e) => {
          if (!e.isIntersecting) return;
          const i = Number(e.target.getAttribute('data-step'));
          if (i !== this.st().step) this.setState({ step: i });
        }), { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
        this.root.querySelectorAll('[data-step]').forEach((el) => this.stepIO.observe(el));
      } else {
        this.roastVisible = true;
        this.botVisible = true;
        this.botLateT = setTimeout(() => this.loadBot(), 3000);
      }
      if ('IntersectionObserver' in window) {
        // Stash Bot's scene loads when its section is close, and only draws while it's on screen.
        this.botIO = new IntersectionObserver((ents) => ents.forEach((e) => {
          this.botVisible = e.isIntersecting;
          if (e.isIntersecting) this.loadBot();
          this.botSend({ type: 'pause', on: !e.isIntersecting });
        }), { rootMargin: '700px 0px' });
        const bs = this.root.querySelector('#bot');
        if (bs) this.botIO.observe(bs);
      }
      this.initFire();
      if (this.roastVisible) this.startFire();
    }
    const net = navigator.connection || {};
    if (!net.saveData && !/2g/.test(net.effectiveType || '')) {
      const later = () => { this.preloadT = setTimeout(() => (window.requestIdleCallback || setTimeout)(() => this.preload()), 1500); };
      if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
    }
  }

  componentWillUnmount() {
    this.alive = false;
    clearInterval(this.blinkTimer); clearInterval(this.callTimer); clearInterval(this.ringTimer); clearInterval(this.filmTimer);
    [this.preloadT, this.toastT, this.blinkT, this.rollT, this.popT, this.bannerT, this.dToastT].forEach((t) => clearTimeout(t));
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.spotRaf); cancelAnimationFrame(this.fireRaf);
    Object.keys(this.tw).forEach((k) => cancelAnimationFrame(this.tw[k]));
    if (this.io) this.io.disconnect();
    if (this.stepIO) this.stepIO.disconnect();
    if (this.botIO) this.botIO.disconnect();
    clearTimeout(this.botT); clearTimeout(this.botLateT);
    this.botSend({ type: 'pause', on: true });
    if (window.onStashEvent) window.onStashEvent = null;
    const cur = this.cur; this.cur = null;
    if (cur && cur.a) { try { cur.a.pause(); } catch (e) {} }
    if (this.ctx && this.ctx.close) { try { this.ctx.close(); } catch (e) {} }
  }

  componentDidUpdate() { this.syncRing(); }

  preload() {
    if (!this.alive) return;
    IDS.forEach((id) => {
      const A = ART[id];
      ['body', 'bodytalk', 'talk', 'pbody', 'pbodytalk', 'ptalk', 'head', 'phead', 'still'].forEach((k) => { const i = new Image(); i.src = B(A[k]); });
      Object.keys(A.face).forEach((k) => { const i = new Image(); i.src = B(A.face[k]); });
      Object.keys(MOOD_ART[id] || {}).forEach((m) => Object.keys(MOOD_ART[id][m]).forEach((k) => { const i = new Image(); i.src = B(MOOD_ART[id][m][k]); }));
    });
    Object.keys(SHOT).forEach((k) => { const i = new Image(); i.src = B(SHOT[k]); });
  }

  // ── what the page is watching ─────────────────────────────
  onWatch(key, on) {
    if (key === 'hero') { this.heroVisible = on; this.syncRing(); }
    if (key === 'plan') this.planVisible = on;
    if (key === 'roast') {
      this.roastVisible = on;
      const s = this.st();
      if (on) this.startFire();
      if (on && !s.rcPrint) this.setState({ rcPrint: true });
      if (on && s.voice && !s.rolled && !this.cur) this.startRoll('roll');
    }
  }

  blinkTick() {
    if (!this.alive) return;
    const id = IDS[Math.floor(Math.random() * IDS.length)];
    this.setState({ blinkId: id });
    clearTimeout(this.blinkT);
    this.blinkT = setTimeout(() => { if (this.alive) this.setState({ blinkId: null }); }, 150);
  }

  toast(text) {
    this.setState({ toast: text });
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => { if (this.alive) this.setState({ toast: '' }); }, 3000);
  }

  tweenNum(key, from, to, ms) {
    cancelAnimationFrame(this.tw[key]);
    const t0 = performance.now();
    const step = () => {
      if (!this.alive) return;
      const k = Math.min(1, (performance.now() - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      this.setState({ [key]: from + (to - from) * eased });
      if (k < 1) this.tw[key] = requestAnimationFrame(step);
    };
    this.tw[key] = requestAnimationFrame(step);
  }

  // ── fire: a small Doom-style flame simulation on a canvas ──
  initFire() {
    const cv = this.root && this.root.querySelector('.firecv');
    if (!cv || !cv.getContext) return;
    const W = 96; const H = 56;
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    this.fire = { ctx, img: ctx.createImageData(W, H), pix: new Uint8Array(W * H), W, H, last: 0 };
    this.fireFn = (t) => this.fireTick(t);
  }

  startFire() { if (this.fire && !this.fireRaf) this.fireRaf = requestAnimationFrame(this.fireFn); }

  fireTick(t) {
    const f = this.fire;
    if (!f || !this.alive) return;
    if (!this.roastVisible) { this.fireRaf = 0; return; }
    this.fireRaf = requestAnimationFrame(this.fireFn);
    if (t - f.last < 42) return;
    f.last = t;
    const s = this.st();
    const live = !!(s.talk && (s.talk.ctx === 'roast' || s.talk.ctx === 'roll'));
    const base = [0, 24, 30, 34, 36][s.heat] || 30;
    const extra = live ? 0.24 : [0, 0.8, 0.66, 0.52, 0.42][s.heat];
    const { W, H, pix, img } = f;
    for (let x = 0; x < W; x += 1) pix[(H - 1) * W + x] = live ? 36 - ((Math.random() * 2) | 0) : Math.max(0, base - ((Math.random() * 5) | 0));
    for (let x = 0; x < W; x += 1) {
      for (let y = 1; y < H; y += 1) {
        const src = y * W + x;
        const p = pix[src];
        if (p === 0) { pix[src - W] = 0; continue; }
        const r = (Math.random() * 3) | 0;
        const dst = Math.max(0, src - W - r + 1);
        const decay = (r & 1) + (Math.random() < extra ? 1 : 0);
        pix[dst] = p > decay ? p - decay : 0;
      }
    }
    const d = img.data;
    for (let i = 0; i < W * H; i += 1) {
      const v = pix[i]; const c = FIRE_PAL[v]; const o = i * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = v === 0 ? 0 : Math.min(255, v * 20);
    }
    f.ctx.putImageData(img, 0, 0);
  }

  // ── sound ─────────────────────────────────────────────────
  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { this.ctx = new AC(); } catch (e) { this.ctx = null; } }
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume().catch(() => {});
  }

  audio(who) {
    let a = this.audios[who];
    if (!a) { a = new Audio(B(CH[who].voice)); a.preload = 'auto'; this.audios[who] = a; }
    return a;
  }

  warmVoices() { CALLERS.forEach((id) => { const a = this.audio(id); try { a.load(); } catch (e) {} }); }

  // A UK phone ring (400 + 450 Hz, twice), synthesised: only in Voices mode.
  ringOnce() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + 0.05;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(ctx.destination);
    [400, 450].forEach((fq) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fq; o.connect(g); o.start(t0); o.stop(t0 + 1.1); });
    const v = 0.05;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.02); g.gain.setValueAtTime(v, t0 + 0.4); g.gain.linearRampToValueAtTime(0, t0 + 0.42);
    g.gain.setValueAtTime(0, t0 + 0.6); g.gain.linearRampToValueAtTime(v, t0 + 0.62); g.gain.setValueAtTime(v, t0 + 1.0); g.gain.linearRampToValueAtTime(0, t0 + 1.02);
  }

  syncRing() {
    const s = this.st();
    const want = s.voice && s.hstate === 'banner' && this.heroVisible && !this.cur && this.rings < 4;
    if (want && !this.ringTimer) {
      this.ringOnce(); this.rings += 1;
      this.ringTimer = setInterval(() => {
        if (this.rings >= 4) { this.stopRing(); return; }
        this.ringOnce(); this.rings += 1;
      }, 3000);
    } else if (!want && this.ringTimer) this.stopRing();
  }

  stopRing() { clearInterval(this.ringTimer); this.ringTimer = null; }

  // Plays a voice line (or a whole clip) and drives the mouth from the word timings.
  play(who, ctx, seg, onEnd, onStop) {
    const c = CH[who];
    this.interrupt();
    this.stopRing();
    const t0 = seg ? seg[0] : 0;
    const end = seg ? seg[1] : c.dur;
    const words = c.words.filter((w) => w[0] >= t0 - 0.06 && w[0] < end - 0.04);
    const cur = { who, ctx, seg, t0, end, words, onEnd, onStop, k: 0, last: 0, a: null, start: performance.now() };
    if (c.voice) {
      const a = this.audio(who);
      try { a.currentTime = t0; } catch (e) {}
      cur.a = a;
      const p = a.play();
      if (p && p.catch) {
        p.catch(() => {
          if (this.cur !== cur) return;
          this.cur = null; cancelAnimationFrame(this.raf);
          this.setState({ talk: null, hit: false });
          if (onStop) onStop();
          this.toast('Your browser held the sound back. Tap once more.');
        });
      }
    }
    this.cur = cur;
    this.setState({ talk: { who, ctx, mouth: 'm', wi: -1, p: 0, words: words.map((w) => w[1]) } });
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tickFn);
  }

  tick() {
    const cur = this.cur;
    if (!cur || !this.alive) return;
    let t;
    if (cur.a) {
      t = cur.a.currentTime;
      if (cur.seg && t < cur.t0 - 0.4 && cur.a.readyState >= 1 && !cur.reseek) { cur.reseek = true; try { cur.a.currentTime = cur.t0; } catch (e) {} }
      if (cur.a.ended || t >= cur.end) { this.finish(); return; }
    } else {
      t = cur.t0 + (performance.now() - cur.start) / 1000;
      if (t >= cur.end) { this.finish(); return; }
    }
    const ws = cur.words;
    let wi = -1;
    for (let i = 0; i < ws.length; i += 1) { if (ws[i][0] <= t + 0.03) wi = i; else break; }
    let on = false;
    if (wi >= 0) {
      const w = ws[wi]; const nx = ws[wi + 1];
      on = t < Math.min(nx ? nx[0] : 1e9, w[0] + 0.18 + w[1].length * 0.07);
    }
    const s = this.st();
    const tk = s.talk || {};
    let mouth = tk.mouth || 'm';
    const now = performance.now();
    if (now - cur.last > 90) { cur.last = now; cur.k += 1; mouth = on ? FLAP[cur.k % FLAP.length] : 'm'; }
    const p = Math.max(0, Math.min(1, (t - cur.t0) / Math.max(0.1, cur.end - cur.t0)));
    const hit = cur.ctx === 'roast' && wi >= 0 && on && PUNCH.test(ws[wi][1]);
    if (tk.mouth !== mouth || tk.wi !== wi || Math.abs((tk.p || 0) - p) > 0.02 || s.hit !== hit) this.setState({ talk: Object.assign({}, tk, { mouth, wi, p }), hit });
    this.raf = requestAnimationFrame(this.tickFn);
  }

  interrupt() {
    const cur = this.cur;
    if (!cur) return;
    this.cur = null;
    cancelAnimationFrame(this.raf);
    if (cur.a) { try { cur.a.pause(); } catch (e) {} }
    if (cur.onStop) cur.onStop();
  }

  stop() { this.interrupt(); this.setState({ talk: null, hit: false }); }

  finish() {
    const cur = this.cur;
    if (!cur) return;
    this.cur = null;
    cancelAnimationFrame(this.raf);
    if (cur.a) { try { cur.a.pause(); } catch (e) {} }
    this.setState({ talk: null, hit: false });
    if (cur.onEnd) cur.onEnd();
  }

  startRoll(ctx) {
    if (ctx === 'roll') this.setState({ rolled: true });
    let i = 0;
    const step = () => {
      if (!this.alive) return;
      if (i >= ROLL.length) { this.setState({ rollWho: null }); return; }
      const r = ROLL[i]; i += 1;
      const patch = { rollWho: r[0] };
      if (ctx === 'roll') patch.roaster = r[0];
      this.setState(patch);
      this.play(r[0], ctx, r[1], () => { clearTimeout(this.rollT); this.rollT = setTimeout(step, 170); }, () => { if (this.alive) this.setState({ rollWho: null }); });
    };
    step();
  }

  // ── handlers ──────────────────────────────────────────────
  toggleVoice() {
    const on = !this.st().voice;
    if (on) { this.ensureCtx(); this.warmVoices(); this.rings = 0; }
    else { this.stop(); this.stopRing(); clearTimeout(this.rollT); this.setState({ rollWho: null }); }
    this.botSend({ type: 'sound', on });
    this.setState({ voice: on, voiceUsed: true });
    this.toast(on ? 'Voices on. Answer the call, or go and spend something daft.' : 'Voices off. Captions only.');
    if (on && this.roastVisible && !this.st().rolled) setTimeout(() => { if (this.alive && !this.cur) this.startRoll('roll'); }, 400);
  }

  spot(e) {
    if (!this.root || this.spotRaf) return;
    const x = e.clientX; const y = e.clientY;
    this.spotRaf = requestAnimationFrame(() => {
      this.spotRaf = 0;
      if (!this.root) return;
      this.root.style.setProperty('--sx', x + 'px');
      this.root.style.setProperty('--sy', y + 'px');
    });
  }

  showBanner() {
    if (!this.alive || this.st().hstate !== 'home') return;
    this.rings = 0;
    this.setState({ hstate: 'banner' });
  }

  answer() {
    this.ensureCtx();
    clearTimeout(this.bannerT);
    const who = CALLERS[this.st().caller % CALLERS.length];
    clearInterval(this.callTimer);
    this.setState({ hstate: 'live', secs: 0 });
    this.callTimer = setInterval(() => { if (this.alive) this.setState({ secs: this.st().secs + 1 }); }, 1000);
    this.play(who, 'hero', null, () => this.endCallState(), () => this.endCallState());
  }

  endCallState() { clearInterval(this.callTimer); this.callTimer = null; if (this.alive) this.setState({ hstate: 'ended' }); }

  endCall() { if (this.cur && this.cur.ctx === 'hero') this.stop(); else this.endCallState(); }

  decline() {
    const next = (this.st().caller + 1) % CALLERS.length;
    this.stopRing();
    this.setState({ caller: next, hstate: 'home' });
    this.toast('Declined. ' + CH[CALLERS[next]].self + ' will try in a moment.');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => this.showBanner(), 4200);
  }

  nextCall() { this.setState({ caller: (this.st().caller + 1) % CALLERS.length }); this.answer(); }

  backHome() {
    this.setState({ hstate: 'home', caller: (this.st().caller + 1) % CALLERS.length });
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => this.showBanner(), 9000);
  }

  heroMove(e) {
    const el = e.currentTarget;
    if (!el || !el.getBoundingClientRect) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
    el.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
  }

  heroLeave(e) { const el = e && e.currentTarget; if (el && el.style) { el.style.setProperty('--mx', '0'); el.style.setProperty('--my', '0'); } }

  // dashboard demo
  dLeft(s, logs) { return D_LIMIT - D_BASE - logs.reduce((a, l) => a + l.amount, 0); }

  dLog(q) {
    const s = this.st();
    const logs = s.dLogs.concat([{ id: Date.now(), label: q.label, amount: q.amount, cat: q.cat }]);
    const from = s.dShown == null ? this.dLeft(s, s.dLogs) : s.dShown;
    this.setState({ dLogs: logs, dToast: { text: '£' + fmt(q.amount) + ' logged' }, dTab: 'home', dOverlay: false });
    this.tweenNum('dShown', from, this.dLeft(s, logs), 700);
    clearTimeout(this.dToastT);
    this.dToastT = setTimeout(() => { if (this.alive) this.setState({ dToast: null }); }, 2800);
  }

  dUndo() {
    const s = this.st();
    if (!s.dLogs.length) { this.setState({ dToast: null }); return; }
    const logs = s.dLogs.slice(0, -1);
    const from = s.dShown == null ? this.dLeft(s, s.dLogs) : s.dShown;
    this.setState({ dLogs: logs, dToast: null });
    this.tweenNum('dShown', from, this.dLeft(s, logs), 600);
  }

  dReset() {
    const s = this.st();
    const from = s.dShown == null ? this.dLeft(s, s.dLogs) : s.dShown;
    this.setState({ dMask: false, dLogs: [], dGoal: 0, dToast: null, dTab: 'home', dOverlay: false });
    this.tweenNum('dShown', from, D_LIMIT - D_BASE, 600);
  }

  // Stash Bot: the app's own 3D scene, loaded once the section is close
  loadBot() {
    if (this.botLoading || !this.root) return;
    const host = this.root.querySelector('[data-bot-host]');
    if (!host) return;
    this.botLoading = true;
    if (document.getElementById('stage') || document.getElementById('c')) { this.botFail(); return; }
    const stage = document.createElement('div');
    stage.id = 'stage';
    const cv = document.createElement('canvas');
    cv.id = 'c';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Stash Bot in 3D');
    stage.appendChild(cv);
    host.appendChild(stage);
    window.onStashEvent = (msg) => this.onBotEvent(msg);
    const el = document.createElement('script');
    el.src = B(BOT_SCENE);
    el.async = true;
    el.onload = () => this.botBooted();
    el.onerror = () => this.botFail();
    document.head.appendChild(el);
    this.setState({ bot: 'loading' });
    this.botT = setTimeout(() => { if (this.alive && this.st().bot === 'loading') this.botFail(); }, 15000);
  }

  botFail() { clearTimeout(this.botT); if (this.alive) this.setState({ bot: 'failed' }); }

  botSend(msg) {
    const S = window.StashScene;
    if (!S || typeof S.handle !== 'function') return;
    try { S.handle(msg); } catch (e) {}
  }

  botBooted() {
    if (!window.StashScene) { this.botFail(); return; }
    const s = this.st();
    this.botSend({ type: 'clock', hour: 13 }); // always daytime here, so Stash Bot is never in bed
    this.botSend({ type: 'init', look: s.look, status: { stage: this.botStage(s).id, life: 'ok', mood: 'happy' }, sound: !!s.voice });
    if (!this.botVisible) this.botSend({ type: 'pause', on: true });
    this.botThumbs(s.botCat, s.look);
  }

  onBotEvent(msg) {
    if (!msg || !this.alive) return;
    if (msg.type === 'ready') {
      clearTimeout(this.botT);
      this.setState({ bot: 'ready' });
      const cv = document.getElementById('c');
      if (cv) cv.style.touchAction = 'pan-y'; // vertical swipes still scroll the page on phones
    } else if (msg.type === 'error') this.botFail();
    else if (msg.type === 'itemThumbs' && msg.thumbs) this.setState({ thumbs: Object.assign({}, this.st().thumbs, msg.thumbs) });
    else if (msg.type === 'faceThumbs' && msg.thumbs) this.setState({ faceThumbs: Object.assign({}, this.st().faceThumbs, { [msg.led]: msg.thumbs }) });
  }

  botThumbs(cat, look) {
    if (BOT_ITEMS[cat]) this.botSend({ type: 'itemThumbs', ids: BOT_ITEMS[cat].map((it) => it.id) });
    if (cat === 'face') this.botSend({ type: 'faceThumbs', led: look.led });
  }

  botStage(s) {
    let i = 0;
    BOT_STAGES.forEach((g, k) => { if (s.botLife >= g[2]) i = k; });
    return { id: BOT_STAGES[i][0], name: BOT_STAGES[i][1], i };
  }

  botPickCat(id) {
    this.setState({ botCat: id, botNote: '' });
    this.botSend({ type: 'focus', kind: BOT_FOCUS[id] || 'all' });
    this.botThumbs(id, this.st().look);
  }

  botPickStage(i) {
    const g = BOT_STAGES[i];
    if (!g) return;
    this.setState({ botLife: g[2], botNote: '' });
    this.botSend({ type: 'status', status: { stage: g[0], life: 'ok', mood: 'happy' } });
  }

  botPick(cat, id) {
    const s = this.st();
    const look = { colour: s.look.colour, led: s.look.led, face: s.look.face, wear: Object.assign({}, s.look.wear) };
    if (cat === 'colour') look.colour = id;
    else if (cat === 'light') look.led = id;
    else if (cat === 'face') look.face = id;
    else {
      const it = (BOT_ITEMS[cat] || []).find((x) => x.id === id);
      if (!it) return;
      const need = BOT_STAGES.findIndex((g) => g[0] === it.min);
      if (need > this.botStage(s).i) {
        this.setState({ botNote: 'Stash Bot can wear this once it grows to ' + BOT_STAGES[need][1] + '.' });
        return;
      }
      look.wear[cat] = look.wear[cat] === id ? null : id;
    }
    this.setState({ look, botNote: '' });
    this.botSend({ type: 'look', look, slot: BOT_ITEMS[cat] ? cat : undefined });
    if (cat === 'light' && s.botCat === 'face') this.botSend({ type: 'faceThumbs', led: id });
  }

  // The first thing being tried on that costs Stash Bucks and isn't owned yet.
  botPending(s) {
    const out = [];
    const chk = (key, it) => { if (it && it.price > 0 && !it.pro && s.owned.indexOf(key) < 0) out.push({ key, name: it.name, price: it.price }); };
    chk('shell:' + s.look.colour, BOT_SHELLS.find((x) => x.id === s.look.colour));
    chk('led:' + s.look.led, BOT_LEDS.find((x) => x.id === s.look.led));
    chk('face:' + s.look.face, BOT_FACES.find((x) => x.id === s.look.face));
    BOT_SLOTS.forEach((sl) => { const id = s.look.wear[sl.id]; if (id) chk(sl.id + ':' + id, (BOT_ITEMS[sl.id] || []).find((x) => x.id === id)); });
    return out[0] || null;
  }

  botAct() {
    const s = this.st();
    const p = this.botPending(s);
    if (p && s.bucks >= p.price) {
      this.setState({ bucks: s.bucks - p.price, owned: s.owned.concat([p.key]), botNote: p.name + ' is yours now.' });
      this.botSend({ type: 'fx', name: 'buy' });
      return;
    }
    // Logging today's spending earns 10 Stash Bucks, which also count towards growing up.
    const before = this.botStage(s).i;
    const life = s.botLife + 10;
    const bucks = s.bucks + 10;
    const short = p ? p.price - bucks : 0;
    this.setState({ bucks, botLife: life, botNote: p ? (short > 0 ? 'You need ' + short.toLocaleString('en-GB') + ' more Stash Bucks for ' + p.name + '.' : 'Now you can buy ' + p.name + '.') : '+10 Stash Bucks. You logged today, so Stash Bot is happy.' });
    this.botSend({ type: 'fx', name: 'earn', points: 10 });
    const after = this.botStage(Object.assign({}, s, { botLife: life }));
    if (after.i > before) this.botSend({ type: 'status', status: { stage: after.id, life: 'ok', mood: 'cheer' } });
  }

  // plan builder
  pSet(patch, screen) {
    const s = this.st();
    const before = this.planMath(s).weekly;
    const after = this.planMath(Object.assign(s, patch)).weekly;
    this.setState(Object.assign({}, patch, { pScreen: screen, pAuto: false }));
    this.tweenNum('pShown', s.pShown == null ? before : s.pShown, after, 450);
  }

  pRange(key, screen, e) {
    const v = Number(e && e.target ? e.target.value : NaN);
    if (Number.isFinite(v) && v !== this.st()[key]) this.pSet({ [key]: v }, screen);
  }

  // The app's own rule (lib/plan/planMath.ts): pennies, rounded down, and a week is
  // never more than the days left, so the weekly figure never exceeds what's there.
  planMath(s) {
    const left = s.pMoney - s.pBills;
    const days = Math.max(1, s.pDays);
    const pennies = Math.max(0, Math.round(left * 100));
    return { left, daily: Math.floor(pennies / days) / 100, weekly: Math.floor(pennies * Math.min(7, days) / (days * 100)) };
  }

  // the impulse game
  spend(it) {
    const s = this.st();
    const left = s.left;
    const perDay = left / DAYS;
    let r;
    if (it.price > left) {
      r = { who: 'african_mum', face: 'angry', verdict: 'red', label: 'Skip', text: 'Do you think money grows on trees? That is more than you have left this week.', seg: [7.7, 9.7] };
    } else if (it.price <= perDay * 0.25) {
      r = { who: 'solon', face: 'happy', verdict: 'green', label: 'Go', text: 'Fine by me. You still have about £' + fmt((left - it.price) / DAYS) + ' a day until Sunday.' };
    } else if (it.price <= perDay) {
      r = { who: 'desi_aunty', face: 'side', verdict: 'amber', label: 'Wait', text: 'There is dal at home.', seg: [15.2, 16.25] };
    } else if (it.id === 'trainers') {
      r = { who: 'posh_banker', face: 'side', verdict: 'red', label: 'Skip', text: 'Declined.', seg: [0, 0.98] };
    } else if (it.id === 'night') {
      r = { who: 'gen_z_bestie', face: 'shock', verdict: 'red', label: 'Skip', text: "It's giving overdraft.", seg: [6.1, 7.45] };
    } else {
      r = { who: 'wise_shifu', face: 'side', verdict: 'red', label: 'Skip', text: 'Ah, sit down.', seg: [0.05, 1.9] };
    }
    const newLeft = it.price > left ? left : Math.round((left - it.price) * 100) / 100;
    this.setState({ left: newLeft, react: r, popping: true });
    clearTimeout(this.popT);
    this.popT = setTimeout(() => { if (this.alive) this.setState({ popping: false }); }, 560);
    this.tweenNum('shown', s.shown, newLeft, 900);
    if (r.seg && s.voice) this.play(r.who, 'game', r.seg);
    else if (this.cur && this.cur.ctx === 'game') this.stop();
  }

  resetSpend() {
    if (this.cur && this.cur.ctx === 'game') this.stop();
    this.setState({ left: WEEK, react: null });
    this.tweenNum('shown', this.st().shown, WEEK, 900);
  }

  setHeat(e) {
    const v = Number(e && e.target ? e.target.value : 2);
    if (v >= 1 && v <= 4 && v !== this.st().heat) this.setState({ heat: v, roastDone: false });
  }

  pickRoaster(id) {
    if (this.cur && (this.cur.ctx === 'roast' || this.cur.ctx === 'roll')) this.stop();
    clearTimeout(this.rollT);
    this.setState({ roaster: id, roastDone: false, rollWho: null, rolled: true });
  }

  roastMe() {
    const s = this.st();
    this.ensureCtx();
    clearTimeout(this.rollT);
    const segs = HEAT_SEG[s.roaster];
    this.setState({ roastDone: false, rcPrint: true, rollWho: null, rolled: true });
    this.play(s.roaster, 'roast', segs ? segs[s.heat - 1] : null, () => { if (this.alive) this.setState({ roastDone: true }); });
  }

  hearAll() { this.ensureCtx(); clearTimeout(this.rollT); this.startRoll('final'); }

  // ── view ──────────────────────────────────────────────────
  H() {
    if (this._h) return this._h;
    const h = {
      toggleVoice: () => this.toggleVoice(),
      spot: (e) => this.spot(e),
      answer: () => this.answer(),
      decline: () => this.decline(),
      endCall: () => this.endCall(),
      nextCall: () => this.nextCall(),
      backHome: () => this.backHome(),
      heroMove: (e) => this.heroMove(e),
      heroLeave: (e) => this.heroLeave(e),
      dMask: () => this.setState({ dMask: !this.st().dMask }),
      dMember: () => this.setState({ dOverlay: true }),
      dClose: () => this.setState({ dOverlay: false, dTab: 'home' }),
      dUndo: () => this.dUndo(),
      dReset: () => this.dReset(),
      dGoal: () => { const s = this.st(); if (s.dGoal >= 260) return; this.setState({ dGoal: s.dGoal + 10, dToast: { text: '£10.00 added to Interrail' } }); clearTimeout(this.dToastT); this.dToastT = setTimeout(() => { if (this.alive) this.setState({ dToast: null }); }, 2400); },
      dFab: () => this.dLog(QUICK[0]),
      pMoney: (e) => this.pRange('pMoney', 1, e),
      pDays: (e) => this.pRange('pDays', 2, e),
      pBills: (e) => this.pRange('pBills', 4, e),
      resetSpend: () => this.resetSpend(),
      onHeat: (e) => this.setHeat(e),
      roastMe: () => this.roastMe(),
      hearAll: () => this.hearAll(),
      botAct: () => this.botAct(),
      quick: {}, tab: {}, film: [], roaster: {}, item: {}, faq: [], botCat: {}, botStage: [], botTile: {},
    };
    QUICK.forEach((q) => { h.quick[q.id] = () => this.dLog(q); });
    BOT_CATS.forEach((c) => { h.botCat[c.id] = () => this.botPickCat(c.id); });
    BOT_STAGES.forEach((g, i) => { h.botStage[i] = () => this.botPickStage(i); });
    const tileIds = { colour: BOT_SHELLS, light: BOT_LEDS, face: BOT_FACES };
    BOT_CATS.forEach((c) => { h.botTile[c.id] = {}; (BOT_ITEMS[c.id] || tileIds[c.id]).forEach((it) => { h.botTile[c.id][it.id] = () => this.botPick(c.id, it.id); }); });
    TABS.forEach(([id]) => { h.tab[id] = () => this.setState({ dTab: id, dOverlay: false }); });
    FILM.forEach((f, i) => { h.film[i] = () => this.setState({ pScreen: i, pAuto: false }); });
    IDS.forEach((id) => { h.roaster[id] = () => this.pickRoaster(id); });
    ITEMS.forEach((it) => { h.item[it.id] = () => this.spend(it); });
    FAQ.forEach((q, i) => { h.faq[i] = () => this.setState({ faq: this.st().faq === i ? -1 : i }); });
    this._h = h;
    return h;
  }

  rig(id, o) {
    const s = this.st();
    const A = ART[id];
    const p = !!o.portrait;
    const t = s.talk;
    const talking = !!(t && t.who === id && o.ctxs && o.ctxs.indexOf(t.ctx) >= 0);
    // As in the app: a mood keeps its eyes and brows while the mouth lip-syncs,
    // and an angry closed mouth grits instead of resting.
    const M = MOOD_ART[id] && MOOD_ART[id][o.face];
    let src;
    if (talking) {
      const v = t.mouth || 'm';
      src = M ? (o.face === 'angry' && v === 'm' ? M.s : M[v] || M.s) : A.face[v] || A.face.idle;
    } else if (M) src = M.s;
    else src = A.face[s.blinkId === id && (o.face || 'idle') === 'idle' ? 'blink' : o.face || 'idle'] || A.face.idle;
    return {
      body: B(talking ? (p ? A.pbodytalk : A.bodytalk) : (p ? A.pbody : A.body)),
      head: B(p ? A.phead : A.head),
      face: B(src),
      hasCrown: !!A.crown,
      crown: A.crown ? B(A.crown) : '',
      arm: B(p ? A.ptalk : A.talk),
      talking,
      cls: ['rig', talking ? 'talking' : '', o.cls || ''].join(' ').trim(),
      to: TALK_ORIGIN[id],
    };
  }

  dashVals(s, h) {
    const money = (n) => (s.dMask ? '£•••.••' : '£' + fmt(n));
    const spentLogs = s.dLogs.reduce((a, l) => a + l.amount, 0);
    const leftTrue = this.dLeft(s, s.dLogs);
    const shown = s.dShown == null ? leftTrue : s.dShown;
    const ratio = Math.max(0, Math.min(1, shown / D_LIMIT));
    const catSpent = (cat) => s.dLogs.filter((l) => l.cat === cat).reduce((a, l) => a + l.amount, 0);
    const budSpent = D_BASE + spentLogs;
    const now = new Date();
    const dayIdx = (now.getDay() + 6) % 7; // Monday is 0
    const mon = new Date(now.getTime() - dayIdx * 86400000);
    const sun = new Date(mon.getTime() + 6 * 86400000);
    const elapsed = (dayIdx + 1) / 7;
    const over = budSpent - D_BUD_TOTAL;
    const paceAhead = budSpent / D_BUD_TOTAL > elapsed;
    const goalSaved = 340 + s.dGoal;
    const until = new Date(Date.now() + 14 * 86400000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    const shot = s.dOverlay ? MEMBER_SHOT : TAB_SHOT[s.dTab];
    return {
      color: '#10B981',
      light: mix('#10B981', 255, 0.28),
      dark: mix('#10B981', 0, 0.3),
      paceColor: over > 0 ? '#EF4444' : paceAhead ? '#F59E0B' : '#10B981',
      weekRange: 'Mon ' + mon.getDate() + ' – Sun ' + sun.getDate() + ' ' + sun.toLocaleDateString('en-GB', { month: 'short' }),
      daysLeft: Math.max(1, 6 - dayIdx),
      daysLabel: 6 - dayIdx > 1 ? 'days left' : 'day left',
      paceMark: (elapsed * 100).toFixed(1) + '%',
      proUntil: until,
      hasStreak: s.dLogs.length > 0,
      streak: '1 day',
      eyeCls: 'a-eye' + (s.dMask ? '' : ' on'),
      eyeLabel: s.dMask ? 'Show amounts' : 'Hide amounts',
      left: money(shown),
      limit: money(D_LIMIT),
      ringOff: (552.9 * (1 - ratio)).toFixed(1),
      daily: money(shown / 7),
      wallet: money(D_WALLET - spentLogs - s.dGoal),
      goalPct: Math.round(goalSaved / 6) + '%',
      goalW: (goalSaved / 6).toFixed(1) + '%',
      goalSaved: money(goalSaved),
      budSpent: money(budSpent),
      budLeftLabel: over > 0 ? money(over) + ' past the plan' : money(D_BUD_TOTAL - budSpent) + ' left this week',
      budW: Math.min(100, budSpent / D_BUD_TOTAL * 100).toFixed(1) + '%',
      paceText: over > 0 ? 'Past the plan — tweak it or ease off' : paceAhead ? 'Ahead of pace — ease off to stay on track' : 'On track for the week',
      pots: D_POTS.map((p) => { const sp = p.base + catSpent(p.cat); return { name: p.name, spent: money(sp), limit: money(p.week), leftLabel: sp > p.week ? money(sp - p.week) + ' over' : money(p.week - sp) + ' left', w: Math.min(100, sp / p.week * 100).toFixed(1) + '%' }; }),
      widgets: [{ isGoal: true, isShop: false, isBudgets: false }, { isGoal: false, isShop: true, isBudgets: false }, { isGoal: false, isShop: false, isBudgets: true }],
      toast: !!s.dToast,
      toastText: s.dToast ? s.dToast.text : '',
      shotOn: !!shot,
      shot: shot ? B(SHOT[shot[0]]) : '',
      shotAlt: shot ? shot[1] : '',
      isOverlay: !!s.dOverlay,
      homeOn: !shot,
      tabs: TABS.map(([id, label]) => ({ label, cls: 'a-tab' + (s.dTab === id ? ' on' : ''), pressed: s.dTab === id ? 'true' : 'false', pick: h.tab[id], isDash: id === 'home', isGoals: id === 'goals', isStash: id === 'stash', isChat: id === 'chat', isProfile: id === 'profile' })),
      quick: QUICK.map((q) => ({ label: q.label, price: '£' + fmt(q.amount), pick: h.quick[q.id] })),
    };
  }

  botVals(s, h) {
    const st = this.botStage(s);
    const cur = BOT_STAGES[st.i];
    const next = BOT_STAGES[st.i + 1];
    const cat = s.botCat;
    const pend = this.botPending(s);
    const owns = (key) => s.owned.indexOf(key) >= 0;
    const price = (it, key) => (it.pro ? ['Free with Pro', 'pro'] : it.price === 0 ? ['Free', ''] : owns(key) ? ['Owned', 'own'] : [it.price.toLocaleString('en-GB'), 'paid']);
    const tile = (it, key, on, extra) => {
      const pr = extra.lockAt ? ['Unlocks at ' + extra.lockAt, ''] : price(it, key);
      return Object.assign({ name: it.name, label: it.name + ', ' + pr[0] + (on ? ', wearing' : ''), on, pressed: on ? 'true' : 'false', pro: !!it.pro,
        cls: 'tile' + (on ? ' on' : '') + (extra.lockAt ? ' lock' : ''), price: pr[0], priceCls: pr[1], pick: h.botTile[cat][it.id],
        isDot: false, hex: '', hasPic: false, pic: '', isBlank: false }, extra.view);
    };
    let tiles;
    if (BOT_ITEMS[cat]) {
      const list = BOT_ITEMS[cat].filter((it) => it.pro).concat(BOT_ITEMS[cat].filter((it) => !it.pro));
      tiles = list.map((it) => {
        const need = BOT_STAGES.findIndex((g) => g[0] === it.min);
        const pic = s.thumbs[it.id] || (BOT_ICON[it.id] ? svgUri(BOT_ICON[it.id]) : '');
        return tile(it, cat + ':' + it.id, s.look.wear[cat] === it.id, { lockAt: need > st.i ? BOT_STAGES[need][1] : '', view: pic ? { hasPic: true, pic } : { isBlank: true } });
      });
    } else if (cat === 'face') {
      const ft = s.faceThumbs[s.look.led] || {};
      tiles = BOT_FACES.map((it) => tile(it, 'face:' + it.id, s.look.face === it.id, { view: ft[it.id] ? { hasPic: true, pic: ft[it.id] } : { isBlank: true } }));
    } else {
      const shells = cat === 'colour';
      tiles = (shells ? BOT_SHELLS : BOT_LEDS).map((it) => tile(it, (shells ? 'shell:' : 'led:') + it.id, (shells ? s.look.colour : s.look.led) === it.id, { view: { isDot: true, hex: it.hex } }));
    }
    const canBuy = !!(pend && s.bucks >= pend.price);
    return {
      waiting: s.bot !== 'ready',
      loading: s.bot === 'loading' || s.bot === 'idle',
      failed: s.bot === 'failed',
      waitText: s.bot === 'failed' ? 'Your browser has 3D switched off, so here is Stash Bot in the app.' : 'Waking Stash Bot up…',
      stageName: st.name,
      bucks: s.bucks.toLocaleString('en-GB'),
      nextText: next ? (next[2] - s.botLife).toLocaleString('en-GB') + ' Stash Bucks to ' + next[1] : 'Fully grown',
      progW: next ? Math.round((s.botLife - cur[2]) / (next[2] - cur[2]) * 100) + '%' : '100%',
      stages: BOT_STAGES.map((g, i) => ({ name: g[1], at: g[2] ? g[2].toLocaleString('en-GB') : '', cls: 'stg' + (i === st.i ? ' on' : ''), pressed: i === st.i ? 'true' : 'false', pick: h.botStage[i] })),
      cats: BOT_CATS.map((c) => ({ label: c.label, cls: 'bcat' + (c.id === cat ? ' on' : ''), pressed: c.id === cat ? 'true' : 'false', pick: h.botCat[c.id] })),
      hasPro: tiles.some((t) => t.pro),
      tiles,
      note: s.botNote || (pend ? (canBuy ? 'Trying on ' + pend.name + '.' : 'You need ' + (pend.price - s.bucks).toLocaleString('en-GB') + ' more Stash Bucks for ' + pend.name + '.') : 'Log today’s spending to earn 10 Stash Bucks.'),
      ctaLabel: canBuy ? 'Buy ' + pend.name + ' for ' + pend.price.toLocaleString('en-GB') + ' Stash Bucks' : 'Log today’s spending',
      ctaCls: 'btn ' + (canBuy ? 'btn-buy' : 'btn-em'),
      cta: h.botAct,
    };
  }

  planVals(s, h) {
    const m = this.planMath(s);
    const shownWeekly = s.pShown == null ? m.weekly : s.pShown;
    const short = m.left < 0;
    const tight = !short && m.daily < 8;
    const color = short ? '#F87171' : tight ? '#FBBF24' : '#43E5A0';
    const next = new Date(Date.now() + s.pDays * 86400000);
    const active = s.pScreen;
    return {
      money: s.pMoney, days: s.pDays, bills: s.pBills,
      moneyF: (s.pMoney / 6000 * 100).toFixed(1) + '%',
      daysF: ((s.pDays - 1) / 119 * 100).toFixed(1) + '%',
      billsF: (s.pBills / 4000 * 100).toFixed(1) + '%',
      moneyLabel: whole(s.pMoney), billsLabel: whole(s.pBills), leftLabel: whole(Math.max(0, m.left)),
      dateShort: next.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      dateLong: next.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
      weekly: short ? '£0' : '£' + Math.round(shownWeekly).toLocaleString('en-GB'),
      dailyLine: short ? 'Short by ' + whole(-m.left) + ' before then.' : 'About £' + fmt(m.daily) + ' a day',
      color, glow: alpha(color, short ? 0.2 : 0.16),
      billsGrow: Math.max(0.001, Math.min(s.pBills, s.pMoney)).toFixed(0),
      leftGrow: Math.max(0.001, m.left).toFixed(0),
      film: FILM.map((f, i) => {
        const o = i - active; const a = Math.abs(o);
        return {
          src: B(SHOT[f.src]), label: f.label, pick: h.film[i],
          cls: 'ob' + (o === 0 ? ' on' : ''), dotCls: o === 0 ? 'on' : '',
          tf: 'translateX(' + (o * 56) + '%) rotateY(' + (-o * 16) + 'deg) scale(' + (1 - a * 0.1).toFixed(2) + ')',
          op: a > 2 ? '0' : (1 - a * 0.28).toFixed(2), z: String(20 - a), blur: a === 0 ? 'none' : 'blur(' + a + 'px) brightness(.7)',
        };
      }),
    };
  }

  renderVals() {
    const s = this.st();
    const h = this.H();
    const talk = s.talk;

    const vt = { cls: 'vt' + (s.voice ? ' on' : '') + (s.voiceUsed ? '' : ' nudge'), pressed: s.voice ? 'true' : 'false', label: s.voice ? 'Voices on' : 'Voices off' };

    // hero: the real home screen, and a coach calling over it
    const callerId = CALLERS[s.caller % CALLERS.length];
    const cc = CH[callerId];
    const heroTalk = talk && talk.ctx === 'hero';
    const hero = {
      name: cc.self,
      color: cc.color,
      soft: alpha(cc.color, 0.42),
      glow: alpha(s.hstate === 'home' ? '#10B981' : cc.color, 0.55),
      still: B(ART[callerId].still),
      bannerCls: 'banner' + (s.hstate === 'banner' ? ' on' : ''),
      live: s.hstate === 'live',
      ended: s.hstate === 'ended',
      time: clock(s.secs),
      said: heroTalk ? (talk.words.slice(0, talk.wi + 1).join(' ') || '…') : '…',
      showHint: s.hstate === 'banner' || s.hstate === 'live',
      hint: s.hstate === 'live' ? 'Sound up.' : 'Answer it.',
      rig: this.rig(callerId, { portrait: true, ctxs: ['hero'], face: s.hstate === 'ended' ? 'happy' : CALL_MOOD[callerId] }),
    };

    const ticker = [];
    const tickerB = [];
    for (let r = 0; r < 2; r += 1) {
      TICKER.forEach((text, i) => ticker.push({ text, img: B(ART[IDS[(i + 1) % IDS.length]].still) }));
      TICKER_B.forEach((x) => tickerB.push({ a: x[0], b: x[1] }));
    }

    const d = this.dashVals(s, h);
    const bot = this.botVals(s, h);
    const pl = this.planVals(s, h);

    const week = {};
    for (let i = 0; i < 7; i += 1) {
      week['d' + i] = 'day' + (i === s.step ? ' on' : i < s.step ? ' done' : '');
      week['s' + i] = 'scrn' + (i === s.step ? ' on' : '');
      week['t' + i] = 'step' + (i === s.step ? ' on' : '');
    }

    // the impulse game
    const react = s.react;
    const ratio = Math.max(0, Math.min(1, s.shown / WEEK));
    const ringColor = ratio > 0.5 ? '#43E5A0' : ratio > 0.2 ? '#FBBF24' : '#F87171';
    const reactWho = react ? react.who : 'solon';
    const game = {
      amount: '£' + fmt(s.shown),
      perDay: 'About £' + fmt(s.shown / DAYS) + ' a day until Sunday',
      ringOff: (552.9 * (1 - ratio)).toFixed(1),
      ringColor,
      who: CH[reactWho].name,
      text: react ? react.text : 'Tap something to buy. Someone will have an opinion.',
      hasVerdict: !!react,
      vpCls: 'vp ' + (react ? react.verdict : 'green'),
      vpLabel: react ? react.label : '',
      showHint: !!(react && react.seg && !s.voice),
      hint: 'Turn Voices on to hear ' + CH[reactWho].name + ' say it.',
      rig: this.rig(reactWho, { ctxs: ['game'], face: react ? react.face : 'idle', cls: s.popping ? 'pop' : '' }),
      items: ITEMS.map((it) => ({ label: it.label, price: '£' + fmt(it.price), pick: h.item[it.id] })),
    };

    // roast me
    const heat = HEAT[s.heat];
    const rTalking = !!(talk && (talk.ctx === 'roast' || talk.ctx === 'roll') && talk.who === s.roaster);
    const roastWords = rTalking
      ? talk.words.map((w, i) => ({ w, cls: i < talk.wi ? 'past' : i === talk.wi ? (PUNCH.test(w) ? 'now punch' : 'now') : 'next' }))
      : (s.roastDone ? [{ w: 'Roasted. The way out is on the right.', cls: 'past' }] : [{ w: 'Press ' + heat.cta.toLowerCase() + '.', cls: 'next' }, { w: CH[s.roaster].name + ' has the receipts.', cls: 'next' }]);
    const roast = {
      heat: s.heat,
      secCls: 'roast-sec ht' + s.heat + (rTalking ? ' live' : ''),
      arenaCls: 'arena' + (s.hit ? ' hit' : ''),
      receiptCls: 'receipt' + (s.rcPrint ? ' printing' : ''),
      stampCls: 'stamp' + (s.roastDone ? ' on' : ''),
      done: s.roastDone,
      fill: ((s.heat - 1) / 3 * 100).toFixed(0) + '%',
      label: heat.label,
      tagline: heat.tag,
      cta: heat.cta,
      name: CH[s.roaster].name,
      flames: Array.from({ length: s.heat }, (_, i) => i),
      words: roastWords,
      ticks: [1, 2, 3, 4].map((n) => ({ label: HEAT[n].label, cls: n === s.heat ? 'on' : '' })),
      chips: IDS.map((id) => ({ name: CH[id].name, img: B(ART[id].still), cls: 'rchip' + (s.roaster === id ? ' sel' : '') + (s.rollWho === id ? ' live' : ''), pressed: s.roaster === id ? 'true' : 'false', pick: h.roaster[id] })),
      rig: this.rig(s.roaster, { ctxs: ['roast', 'roll'], face: heat.face, cls: s.heat === 4 ? 'shake' : '' }),
    };

    const wallIds = WALL.map((k) => B(SHOT[k]));
    const wallA = wallIds.concat(wallIds);
    const half = Math.floor(wallIds.length / 2);
    const wallBBase = wallIds.slice(half).concat(wallIds.slice(0, half));
    const wallB = wallBBase.concat(wallBBase);

    const faq = FAQ.map((f, i) => ({ q: f.q, a: f.a, open: s.faq === i, expanded: s.faq === i ? 'true' : 'false', cls: 'fq' + (s.faq === i ? ' open' : ''), toggle: h.faq[i] }));

    const choir = IDS.map((id) => {
      const live = !!(talk && talk.ctx === 'final' && talk.who === id);
      return { cls: 'ch' + (live ? ' live' : ''), rig: this.rig(id, { ctxs: ['final'], face: live ? CALL_MOOD[id] : 'idle' }) };
    });

    return {
      accent: this.props.accent ?? '#10B981',
      h, vt, hero, ticker, tickerB, d, bot, pl, week, game, roast, wallA, wallB, faq, choir,
      toast: { cls: 'toast' + (s.toast ? ' show' : ''), text: s.toast },
    };
  }
}

start(Component, {"accent": "#10B981"});
