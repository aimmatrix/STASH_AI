/**
 * Creates the "Pro + bank linking" survey as a real Google Form.
 *
 * How to run:
 *   1. Go to script.google.com -> New project
 *   2. Paste this whole file in, replacing what's there
 *   3. Press Run. Approve the permission prompt (it only creates a form on your Drive)
 *   4. The live URL + the edit URL are printed in the Execution log
 *
 * Source of truth for the copy: docs/surveys/pro-bank-linking-2026-09-22.md
 */
function createProSurvey() {
  var form = FormApp.create('Two minutes, and 2 weeks of Pro is yours');

  form.setDescription(
    "You'll get 2 weeks of Pro free — including after the current free period ends on " +
    "1 October. Answer honestly, especially the harsh bits; that's the useful part. " +
    "No question needs more than a sentence."
  );
  form.setProgressBar(true);
  form.setCollectEmail(false); // we ask for the sign-in email explicitly instead
  form.setConfirmationMessage(
    'Thank you — genuinely. Your 2 weeks of Pro will be on your account within 48 hours, ' +
    'and it will still be there after the free period ends on 1 October.'
  );

  // --- Section 1: how you're using it ---
  form.addPageBreakItem().setTitle("How you're using it");

  form.addMultipleChoiceItem()
    .setTitle('How often do you open STASH?')
    .setChoiceValues([
      'Most days',
      'A few times a week',
      'A few times a month',
      'I opened it once or twice',
      "I've stopped using it"
    ])
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('What’s actually in your account right now?')
    .setChoiceValues([
      'Transactions I typed in myself',
      'A bank statement I imported or scanned',
      'A connected bank account',
      'A budget',
      'A goal or savings pot',
      'Nothing much yet'
    ])
    .setRequired(true);

  form.addTextItem()
    .setTitle('If you stopped using it — what happened?')
    .setHelpText('One line is fine. "Forgot about it" is a real answer.')
    .setRequired(false);

  // --- Section 2: bank linking ---
  form.addPageBreakItem().setTitle('Bank linking');

  form.addMultipleChoiceItem()
    .setTitle('If your bank connected and every transaction appeared by itself, would that change how you use STASH?')
    .setChoiceValues([
      "Yes — I'd use it most days",
      "Yes — I'd use it more than I do now",
      'Not really',
      "No — I don't want my bank connected to an app"
    ])
    .setRequired(true);

  form.addTextItem()
    .setTitle('Which bank do you use most?')
    .setHelpText('So we connect the right ones first.')
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle("What's the biggest thing stopping you connecting your bank?")
    .setChoiceValues([
      "Nothing — I'd connect it today",
      'Security and privacy',
      "I don't trust a new app with it yet",
      "I don't think my bank is supported",
      "I didn't know I could"
    ])
    .setRequired(true);

  // --- Section 3: price ---
  form.addPageBreakItem()
    .setTitle('Is Pro worth it?')
    .setHelpText(
      'Pro is £6.99 a month. It would include bank linking, unlimited AI coaching with ' +
      'Atlas and Solon, statement imports and every premium feature.'
    );

  form.addMultipleChoiceItem()
    .setTitle('Would you pay £6.99 a month for that?')
    .setChoiceValues([
      "Yes — that's worth it",
      'Maybe — depends on whether bank linking actually works',
      'No — too expensive for me',
      "No — I wouldn't pay for a money app at all"
    ])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('What would feel like a fair price per month?')
    .setChoiceValues([
      "I'd only use it free",
      '£1 – £2.99',
      '£3 – £4.99',
      '£5 – £6.99',
      '£7 or more'
    ])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Do you pay for any other money or budgeting app right now?')
    .setChoiceValues(['Yes', 'No', 'I used to, but stopped'])
    .setRequired(true);

  // --- Section 4: making it better ---
  form.addPageBreakItem().setTitle('Making it better');

  form.addTextItem()
    .setTitle('What one thing would you fix or add first?')
    .setHelpText('Be blunt. This is the question we act on.')
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Has anything broken on you recently?')
    .setChoiceValues([
      "It crashed or wouldn't open",
      "Something didn't work properly",
      "It's been fine",
      "I haven't used it recently enough to say"
    ])
    .setRequired(true);

  // --- Section 5: the reward ---
  form.addPageBreakItem()
    .setTitle('Your 2 weeks of Pro')
    .setHelpText('We need to know which account to put it on.');

  var emailItem = form.addTextItem()
    .setTitle('The email you sign in with')
    .setHelpText("This is how we find your account — we won't add you to any mailing list for it.")
    .setRequired(true);
  emailItem.setValidation(
    FormApp.createTextValidation()
      .setHelpText('Please enter the email address you use to sign in.')
      .requireTextIsEmail()
      .build()
  );

  form.addTextItem()
    .setTitle('Your username, if you set one')
    .setRequired(false);

  Logger.log('Share this link: ' + form.getPublishedUrl());
  Logger.log('Edit it here:    ' + form.getEditUrl());
}
