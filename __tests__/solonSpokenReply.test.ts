import { cleanSpokenReply } from '../lib/voice/spokenReply';
import { makeSpeakable } from '../lib/voice/speakableText';

describe('cleanSpokenReply — what the TTS would otherwise read out', () => {
    it.each([
        ['Yes, go for it 😄', 'Yes, go for it'],
        ['Skip it 🙅‍♀️. You have £12 left.', 'Skip it. You have £12 left.'],
        ['Nice one 🎉🎉🎉 you earned that', 'Nice one you earned that'],
        ['Rent is due on the 3️⃣1️⃣st', 'Rent is due on the 31st'],
        ['Fine ❤️', 'Fine'],
    ])('removes emoji: %s', (input, expected) => {
        expect(cleanSpokenReply(input)).toBe(expected);
    });

    it.each([
        ['*laughs* You are not buying that.', 'You are not buying that.'],
        ['You are not buying that (sighs).', 'You are not buying that.'],
        ['[pause] Okay. Let us look at the numbers.', 'Okay. Let us look at the numbers.'],
        ['Well _clears throat_ it is a lot.', 'Well it is a lot.'],
        ['Hmm *rolls eyes* fine, buy it.', 'Hmm fine, buy it.'],
        ['(pauses for effect) Twelve pounds.', 'Twelve pounds.'],
        ['*smiles warmly* That works.', 'That works.'],
    ])('removes a stage direction: %s', (input, expected) => {
        expect(cleanSpokenReply(input)).toBe(expected);
    });

    it.each([
        'That is *really* good value.',
        'You have (roughly £40) left today.',
        'Please (pause the subscription) first.',
        'Rent (due Friday) is covered.',
        'This is _important_ though.',
        '(That is £40.)',
        'It is a [good] deal.',
        'The bill (beat my estimate) was higher.',
    ])('leaves ordinary emphasis and asides alone: %s', (text) => {
        // only the emphasis markers go, and that is makeSpeakable's job — this step must not touch the words
        expect(cleanSpokenReply(text)).toBe(text);
    });

    it('collapses stretched letters and laughter runs but keeps ordinary words', () => {
        expect(cleanSpokenReply('Sooooo that is a no')).toBe('Soo that is a no');
        expect(cleanSpokenReply('Hmmmmm let me think')).toBe('Hmm let me think');
        expect(cleanSpokenReply('Nooooo way')).toBe('Noo way');
        expect(cleanSpokenReply('Hahahahaha that is bold')).toBe('Ha ha that is bold');
        expect(cleanSpokenReply('ha ha ha ha ha, fine')).toBe('ha ha, fine');
        expect(cleanSpokenReply('hehehe okay')).toBe('he he okay');
        // untouched: legitimate repeats
        expect(cleanSpokenReply('Haha, fair enough')).toBe('Haha, fair enough');
        expect(cleanSpokenReply('World War III and the committee coffee')).toBe('World War III and the committee coffee');
        expect(cleanSpokenReply('Visit www.example.com')).toBe('Visit www.example.com');
        expect(cleanSpokenReply('Ha, hard to say; hardly a bargain')).toBe('Ha, hard to say; hardly a bargain');
    });

    it('caps a word said four or more times, keeps three', () => {
        expect(cleanSpokenReply('No no no no no, absolutely not')).toBe('No, no, no, absolutely not');
        expect(cleanSpokenReply('No, no, no, no. Not today.')).toBe('No, no, no. Not today.');
        expect(cleanSpokenReply('No no no, that is a lot')).toBe('No no no, that is a lot');
        expect(cleanSpokenReply('That is very very good')).toBe('That is very very good');
    });

    it('tames punctuation runs', () => {
        expect(cleanSpokenReply('Wow!!!! Buy it!!!')).toBe('Wow! Buy it!');
        expect(cleanSpokenReply('Seriously?!?! Again?!')).toBe('Seriously? Again?');
        expect(cleanSpokenReply('Well......... okay')).toBe('Well... okay');
        expect(cleanSpokenReply('Okay… … fine')).toBe('Okay… … fine');
        expect(cleanSpokenReply('Okay.... fine')).toBe('Okay... fine');
    });

    it('never changes a number, an amount, a date or a percentage', () => {
        const reply = 'You have £1,250.40 left, rent of £800 is due 3 November, and that is 12% of your £2,000 income. Daily room is £17.';
        expect(cleanSpokenReply(reply)).toBe(reply);
        const decorated = 'You have £1,250.40 left 😊 ... rent of £800 is due 3 November!!! *laughs* that is 12% of your £2,000.';
        const cleaned = cleanSpokenReply(decorated);
        for (const figure of ['£1,250.40', '£800', '3 November', '12%', '£2,000']) expect(cleaned).toContain(figure);
        expect(cleaned).not.toMatch(/😊|laughs|!!!/);
    });

    it('is a no-op on plain speech, and never leaves a reply empty', () => {
        const plain = 'Yes, that works. You have £20 spare today, and the trainers are £60 so wait until Friday.';
        expect(cleanSpokenReply(plain)).toBe(plain);
        expect(cleanSpokenReply('')).toBe('');
        expect(cleanSpokenReply('😂😂😂')).toBe('😂😂😂');
        expect(cleanSpokenReply('*laughs*')).toBe('*laughs*');
    });

    it('works on non-English replies without damaging them', () => {
        const ar = 'عندك ٢٠ جنيه اليوم، اشتريها';
        expect(cleanSpokenReply(ar)).toBe(ar);
        expect(cleanSpokenReply('Tienes 20 euros 😄 ¡¡¡cómpralo!!!')).toBe('Tienes 20 euros ¡cómpralo!');
        expect(cleanSpokenReply('Du hast noch 20 Euro übrig, kaufe es nicht.')).toBe('Du hast noch 20 Euro übrig, kaufe es nicht.');
        expect(cleanSpokenReply('ههههههه طيب')).toBe('هه طيب');
    });

    it('composes with makeSpeakable: markdown and money still come out right', () => {
        const spoken = makeSpeakable(cleanSpokenReply('**Skip it** 🙅 *sighs* — you have £12.50 left!!!'), { language: 'en', currencyCode: 'GBP' });
        expect(spoken).toBe('Skip it — you have 12 pounds 50 pence left!');
    });
});
