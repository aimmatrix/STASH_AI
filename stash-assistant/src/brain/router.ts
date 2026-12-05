// Routes one inbound text (PLAN.md sections 8.1 and 8.7). Order: paused, active flow,
// rules parser, LLM classifier when the rules are unsure, "Did you mean...", execute.
// Numbers come from the engine, words from copy/ (or a guarded LLM reply).
import { loggedLlm } from './llmUsage';
import { SHELF_KEEP_MS, newestShelved, pruneShelf, reopen, restoreShelved, shelfKey, shelvable, shelve, shelvedFor } from './shelf'; // owner test 21 Nov: set-aside questions
import { INLINE_NOT_CURRENT_LINE, answerOnly, asksOpenFlow, closedInlineAnswer, exactInlineBareTarget, inlineAgainstOpen, inlineElsewhere, inlineNotForOpenFlow, tagAskingMessage } from './inlineReply'; // transport quality push (D2)
import { DORMANT_FRESH_START_ASK } from '../copy/security';
import { countOp, maxOp } from '../opsCounters';
import { dropSandboxCopies } from '../bank/sandboxCopies';
import type {
  AnswerRule, Category, Deps, FlowState, Goal, GoalProposal, InboundMessage, Intent, IntentResult, IsoDay, OutboundKind, OutboundMessage, Pence, Question, Snapshot,
  LlmClient, SendOptions, SplitDraft, SplitPerson, Txn, UndoChange, UndoRecord, UserState, VisionImage,
} from '../types';
import * as copy from '../copy/messages';
import * as afford from '../copy/afford';
import { exampleMoney, limitFor, money, weekChange } from '../copy/format';
import { balanceOn, coreThreeOn, featureOn, goalPlanOn, notifyPrefsOn, oweOn, safeToSpendOn, sendLaterOn, sendMoneyOn } from '../features';
import * as goalPlanCopy from '../copy/goalPlan';
import * as stsCopy from '../copy/safeToSpend';
import { comingUp, nextPay, weekSoFar, weekSoFarAsked } from './safeToSpend';
import { readWhen } from './sendWhen';
import { balancesOf } from '../bank/balances';
import { tomorrowDaily } from '../engine/day';
import { obligationTxnIds } from '../engine/analyse';
import { isDiscretionarySpend } from '../engine/filters';
import { activateGoal, addToGoal, proposeGoal } from '../engine/goals';
import { YES_NO_KINDS, applyAnswer, genericYesNo, skipQuestion } from '../engine/answers';
import { bankName, nextQuestion } from '../engine/questions';
import { CURRENCY_SYMBOL, currentCurrency, floorToPound, foreignMoney, formatExact, formatMoney, moneyMentions, parseMoney, threshold, withCurrency } from '../money';
import { addDays, formatDayMonth, formatDayShort, localMinutes, toLocalIsoDay } from '../clock';
import { amountFixWording, dontCountWording, logAskReply, removalWording, spendWording, splitWording } from './plainWords';
import { asksWorkCost, eachFixRead, lentWording, moreSpendWording, ordinalRemovalRead, partPaidRead, pronounRead, rangeSpendWording, repayPlanOf, sameAgainRead, unsavedOweRead, workCostRef, workKeptOut, type RepayPlan } from './referBack';
import * as workCopy from '../copy/workCost';
import { asksCashLeft, cashLeft, keepCashOut, liveCashOut, readCashOut, readCashSpend } from './cashOut';
import * as cashCopy from '../copy/cashOut';
import { CASH_IN_HAND, GIFT_IN, everydaySpendWording, oneSplitWording, paidPersonWord, workIncomeWording } from './spendShapes';
import * as moneyInCopy from '../copy/moneyIn';
import { countryFor, timeZoneFor } from '../bank/countries';
import { recordInbound } from '../transport/outbox';
import { track } from '../analytics';
import { turnFacts } from '../activity';
import { buildChatContext, dayWords, namesToRedact, noSomeonePayee, payerNamesBack, recomputePlan, refresh, threadTurns } from './context';
import { spendingQuery, biggestFollowUp } from './spendingQueries';
import { afterNewTxns } from './events';
import { afterSignupPayee, continueAfterGoal, coreGoalLetGo, coreReminderAnswer, isLinking, linkingReply, relinkMessage, relinkUrl, reminderToggle, type LinkingHooks, type Say } from './linking';
import { bankRequiredTurn, givesFigure } from './bankRequired';
import { fenaRenewTurn } from './fenaRenew';
import { adoptEarlyLink } from '../bank/state';
import { lookalikeFor, nearLookalikeFor, ON_DEMAND_WAIT_MS, syncBank } from '../bank/sync';
import { asOfDay, asOfLine, bankRequiredHelp, samePaymentAsk, samePaymentNearAsk, samePaymentNo, samePaymentYes } from '../copy/linking';
import { trialReply, updatesStopped } from './trial';
import { billingReply } from './billingText';
import { learnFromUser } from '../engine/categoryLibrary';
import { hasBankDetails, maskForModel, preCut, retryAsk, userTextForModel } from './prompt';
import { addressName, alwaysStyle, applyStyleChange, changeFromIntent, detailOf, migrateStyle, readStylePref, recapAsked, recapReply, roleplayWish, styleAnswer, styleOf, type MainAnswer, type StyleRead } from './replyStyle';
import { aboutNotesOrRecap, NOTE_SHOWN_PREFIX } from './threadTalk';
import * as styleCopy from '../copy/style';
import { replyBubbles } from '../copy/format';
import { watchModelFailures } from './modelOutcome';
import { isFamilyKey, normaliseKey, slugKey } from '../engine/normalise';
import { forgetEverythingNow, memoryTurn, touchesMemory } from './memoryTurn';
import { asksWhatIRemember, noteRequest } from './memory';
import { findLimitSign, findOfferFor, findTurn, withFindOffer, findOn, readFindSentence } from './findTurn';
import { findNotYet } from '../copy/find';
import { closeForgetAll, forgetAllWaiting, isForgetEverything, knowledgeOn } from './knowledge';
import {
  ASKS_AFFORD, ASKS_SAVE, TOPIC_GOAL_OFFER, askedIn, costRange, costReply, costUsesWeekLeft, newTopic, pointsAt, readOpening, sameSubject, topicLive, topicOn, touchTopic, whenAnswer,
  type ConversationTopic,
  goalNameFromBefore,
  TOPIC_CLOSE,
} from './topicTurn';
import * as topicCopy from '../copy/topic';
import { FORGET_ALL_ASK_END, FORGET_ALL_LET_GO, FORGET_ALL_NOT_DONE } from '../copy/knowledge';
import { neverMind } from '../copy/memory';
import { PHOTO_INSTEAD, photoNoteAlone, withPhotoNote, type PhotoNote } from '../copy/photo';
import { canReadImages, parseImageRead } from '../media/read';
import { sendableImages } from '../media/vision';
import { basketSpendCheck, basketSpendPlan, type BasketSpendCheck } from './basketAsk';
import { basketLoyaltyAnswer, isBareBasketReply, startBasketPricing } from './basketTurn';
import * as basketCopy from '../copy/basket';
import { basketItemsReply, linkLoggedSpend, receiptFlowAnswer, receiptsOn, receiptTurn } from './receiptTurn';
import { describeScreenshotBatch, screenshotFlowTurn, screenshotsOn, screenshotYes, undoScreenshotBatch } from './screenshotTurn';
import * as receiptCopy from '../copy/receipt';
import { handleOptOut, plain } from './stop';
import { banksTurn } from './banksTurn';
import { banksOf, multiBankOn } from '../bank/banks';
import { createSplit, familyName, isFamilyName, parseSplitFamily, parseSplitWords, photoSplitOn, splitAnswer, splitFromReceipt, splitOn, splitSavedMessages, splitTurn, splitUndoRef, heldBySplit, textBeforePhoto, undoSplitCancel, undoSplitNew, undoSplitPaid, splitLeft, splitAmountFix, splitAmountSaid, type SplitAnswer } from './splitTurn';
import * as splitCopy from '../copy/split';
import * as splitPaidCopy from '../copy/splitPaid';
import { checkAnswerOpen, letSplitQuestionGo, readSplitPaidReply, recordSplitPart, splitAskOf, type SplitPaidReply } from './splitPaid';
import { PAYEE_FLOW_MS, dropSignupPayeeAsk, payeeTurn, scrubInbox } from './payeeTurn';
import { requestTurn, takeWaiting } from './requestTurn';
import { liveGroupTwin, looseGroup } from './groupLoose'; // a group link however you say it (2 Dec 2026)
import { groupListFollowUp, parseGroupAsk, parseGroupList } from './groupRequestTurn';
import { groupRequestsOn } from '../features';
import { GROUP_ASK_DROPPED, groupSameLink } from '../copy/groupRequest';
import { requestLinkFor } from '../request/token';
import { currencyOf } from './payeeTurn';
import { remindTurn } from './remindTurn';
import { notifyTurn } from './notifyTurn';
import { noticingEarly, noticingTurn } from './noticingTurn';
import { SEND_FLOW_MS, balanceLine, canSend, heldSendDetails, holdSendDetails, notMeSendTurn, payeeBook, pendingCancelReply, readSendSentence, sendMoneyTurn } from './sendMoneyTurn';
import { NOT_PEOPLE, looseSentence, readLooseSend } from './sendLoose';
import { enoughAsAfford, readEnoughToSend, readSendOpener } from './moneyTalk';
import * as sendCopy from '../copy/sendMoney';
import { payLinkTurn } from './payLinkTurn';
import { readSendAny } from './sendRead';
import { amountWords, checkActionSay, readActionWords, type ActionRewrite } from './actionWords';
import * as actionCopy from '../copy/actionWords';
import { NEEDS_BANK, NEEDS_BANK_LINK, NEEDS_PAY_BANK, SEND_NOT_YET } from '../copy/sendMoney';
import { nextLinkCanPay } from '../bank/linkPays';
import { canPayNow, cannotPayYet, sendBetaReply, sendNowReply } from './sendBetaTurn';
import { cancelNothingBookedReply, scheduledCancelReply, scheduledListTurn } from './sendLater';
import { tapTurn } from './tapTurn';
import { secretTurn } from './secretTurn';
import { crisisClearsFlow, crisisReply } from './crisisTurn';
import { acceptsOffer, declinesOffer, liveOffer, offerFor } from './offer';
import { OFFER_DECLINED } from '../copy/offer';
import { ackReply, fixItFollowUp, helpAgain, improveAsk, improveReply, lastWasShortfall, lastWasWorry, moneyWorry, nextAgain, nextSteps, plainAck, SEE_MONTH_COMMAND, smallTalkReply, vagueFollowUp, worryReply } from './worryTurn';
import { dormantTurn } from './dormantTurn';
import { lockTurn } from './lockTurn';
import { privateTurn } from './privateTurn';
import { dataTurn } from './dataTurn';
import { homeTurn } from './homeTurn';
import { safetyTurn } from './safetyTurn';
import { reportTurn, reportWants } from './reportTurn';
import { aboutReply } from './aboutTurn';
import { guidanceReply } from './guidanceTurn';
import { trustTurn } from './trustTurn';
import { parseGoalKeep, parseGoalCancel, parseGoalCancelAfterList, parseGoalRemoveThe, parseGoalTargetChange } from './goalCancel';
import { notARequest, speechAct, spendNegated } from './speechAct';
import { spendVerdict } from './spendClause';
import { cutsOf, figures, focusSpend, partThing, spendParts } from './spendFocus';
import { goalNamedIn, readGoalPick, resolveGoal } from './goalResolve';
import { accountNamesOf, checkCommand, commandLabel, commandRun, offerFirstFits, offerGrounded, suggestFor } from './commands';
import { standsAlone, type OpenItem } from './standsAlone';
import { asksSomething, bareReply, dontKnow, goalDateOnly, goalDateWords, leadsWithYesNo, plainAnswer, plainSetupAnswer, plainYesNo, SETUP_CANCEL, wayOutWord, yesWithOwnFigure, type OpenAsk } from './setupAnswer';
import * as interruptCopy from '../copy/interrupt';
import * as balanceCopy from '../copy/balance';
import { capByBalance } from '../engine/balanceCap';
import * as linkingCopy from '../copy/linking';
import * as notSpendCopy from '../copy/notSpend';
import * as homeUnknownCopy from '../copy/homeUnknown';
import { moneyWords, negativeAmount, otherCurrency } from './moneyWords';
import * as goalCancelCopy from '../copy/goalCancel';
import { dataViewOn } from '../lock/export';
import { noteScamLine, noteScamShape, scamLineFor } from './scamGuard';
import { noteScamShaped } from '../server/securityCounters';
import { privateModeOn, revealLine, type ReplyLock } from '../lock/privateMode';
import { helpWithNotMe } from '../lock/notMe';
import { privateForgetAsk, privateQuestion } from '../copy/security';
import { namedBank } from './bankScope';
import { meantAgain } from './meant'; // "no i mean on chase" (3 Dec 2026)
import { fixSlips, ownWords } from './slips'; // slips of the keyboard (3 Dec 2026)
import { asParagraphs, bankOverviewReply, bankSpendReply, billsMonthReply, earlyListAsk, rangeListAsk, moneyInReply, paidReply, pendingReply, personPaymentsReply, whoSentReply, cheapestReply, comparisonReply, isSplitTalk, spendListReply, transferReply, mayBeShopping, moneyFacts, needsOpenAnswer, openChatOn, parseShopReading, SHOP_PROMPT, shopSentence, worthShopRead } from './openChat';
import { runwayOn, runwayTurn } from './runwayTurn';
import { budgetWhyAsked, firstDataAnswer, subsPaidAsk } from './dataAnswers';
import { spendNet } from './spendNet';
import { howToReply } from './howToTurn';
import { accountsAsk, accountsReply, balanceFollow, balanceFollowReply, freshnessReply, balanceJustTold, moneyOnHand } from './balanceTurn';
import { AMOUNT_CHANGE, CLEAR_CANCEL, CORRECTION_ANY, HARMLESS, pastYesFillers, plainNo, plainYes, readReply, strictYesRaw, type RestRead, doubtMarks } from './replyRead';
import { correctionShape, correctsLast, followUpShape, goalsNamedIn, kindsOf, plainForCode, questionShape, rulesOwnQuestion } from './askRead';
import { accountCompareReply, asksSomething as asksQuestion, cantLine, codeAnswer, gotLead, namesOther, namesShop, payDayReply, shortMonthReply, type CodeReply } from './askAnswers';
import * as askCopy from '../copy/ask';
import { peopleQuestionAgain, peopleQuestionAsked } from './peopleMoney';
import { sandboxTransfersTurn } from './sandboxTransfers';
import { describeOwe, oweTurn, readNeed, undoOwe } from './oweTurn';
import { largePaymentTurn } from './largePaymentTurn';
import { changeMark, isLastTurn, onlyAnswersSince, turnMark } from './lastThing';
import { billNamed, billReply } from './billTurn';
import { bankTwiceReply, moreAnswer } from './moreAnswers';
import { productReply } from './productTurn';
import { budgetRemoveReply, planAutoTurn, planFlowTurn, planOfferDue, planOfferFitsBudgetAsk, planOfferFlowTurn, planSuggestFlowTurn, planSuggestTurn, planTurn, readPlanSentence, undoCategoryPlan, withPlanOffer } from './planTurn';
import * as planCopy from '../copy/plan';
import * as modelRead from '../copy/modelRead';
import { adviceReason, DENIAL_REASON, guardReply, unsafeReason } from './guard';
import { deflection, gibberish, offMoney, ownMoveSides, payAskAsSend, payAskOpen } from './deflect';
import { ownAccountNamed, payFromBank, payOwnCard } from './ownAccounts';
import { CANT_MOVE_OWN, GENERAL_MISS, MONEY_ONLY, NOT_FOLLOWED, ownAccountPay } from '../copy/openChat';
import { dropClosingOffer, generalMoneyAsk, typedNumbers } from './generalAsk';
import { moneyish, moneyTalk } from './deflect';
import { errorName, maskUserId } from '../log';
import { tellFirstAppOfSecond } from './secondApp';
import { CARRY_PROMPT, bookedReply, carryAsk, carrySaid, carrySources, checkCarry, convoMemoryOn, isDeadEnd, moveBookedReply, worthCarry, type Carried } from './carryOn'; // conversation memory (2 Dec 2026)
import { replyToView } from '../transport/replyTo';
import { AMOUNT_NOT_CHANGED, AMOUNT_SEND_AGAIN, MODEL_CAP, SEPARATE_SPEND, TURN_FAILED } from '../copy/turn';
import { MODEL_MESSAGE_MAX_CHARS, SPLIT_TURNS, SPLIT_WINDOW_MS, capInboundText, cleanModelText, looksLikePromptAttack, looksLikeSplitAttack, noteScreenedText } from './promptGuard';
import { asPerson, modelCapReached, modelMetaFor } from './modelQuota';
import { configuredProviders } from './llm';
import { pickReaction } from './reaction';
import { receiptShopShown } from '../receipts/receipt';
import { ownWordsTurn } from './ownWordsTurn';
import { checkWord, clearWords, declinesAsk, readAskAnswer, readWords, setWord, wordsIn, wordsOf, WORDS_ASK_MS, type TermId, type WordCheck } from './theirWords';
import { guessCategory, intentKey, intentLabel, parseIntent } from './intents';
import {
  CONVERT_ASK, amountOf, buyingWish, someonePaid, goalsListAsk, cleanGoalName, detectTopic, goalPaceChange, goalPaceOf, paceTimes, PACE_DEFAULT_MONTHS, isGreeting, normaliseText, parseBareAmount, isLoneAmount, parseCorrection, meantCorrection, parseGoalPhrase, parseRules, parseTargetDate, spendDayIn, splitLeadingReply, yesNoOf, answerOf, isAdviceAsk, needsAdvice, weeklySaveAsk,
  type Correction, type CorrectionKind, type Topic, type TxnCorrection,
  parseSplitReply, isOpenQuestion,
  affordUnmarked,
} from './rules';

type Rules = ReturnType<typeof parseRules>;

interface Ctx {
  deps: Deps;
  state: UserState;
  /** Gemini replies (19 Nov 2026): a correction's command answer that would be Stash's last reply again gets this line first (say). */
  repeatLead?: { last: string; line: string };
  /** Merge M2 (polish fix5 left-over): a split read-back let go this turn because the text was a message of its own. */
  splitLetGo?: FlowState;
  /** Merge M4 (MR2b N7): the held item's let-go line was already said, before a newer question. */
  splitLetGoSaid?: boolean;
  /** Terra round 4 (H7): a correction ask set aside for a message of its own, asked again once that message is answered. */
  redoHeld?: Extract<FlowState, { type: 'redo' }>;
  /** Hardening C10 (UX-10): where the text came from (a tapback goes only on iMessage). */
  channel?: InboundMessage['channel'];
  /** The split question waiting at the start of this message (see routeAll); handed back only to splitTurn. */
  splitAsk?: UserState['splitAsk'];
  /** Hardening round 5 (rig R4-T1 GOAL-10): the wish Stash just asked about, for this message only. */
  wishAsk?: UserState['wishAsk'];
  /** Say it how you like (brain/actionWords.ts): the "How much do you want to send Jay?" Stash just asked, for this message only. */
  sendAsk?: UserState['sendAsk'];
  groupAsk?: UserState['groupAsk'];
  /** Owner phone test, 17 Nov 2026: "Which goal…?" or "Cancel your … goal?" Stash just asked, for this message only (goalAskTurn). */
  goalAsk?: UserState['goalAsk'];
  /**
   * Owner phone test, 17 Nov 2026 (brain/commands.ts): this text is the classifier's rewrite of what they typed, from Stash's catalogue,
   * being run through the rules once. No model is asked again, and a change it would make is asked about first.
   */
  rewritten?: true;
  /** Conversation memory (brain/carryOn.ts): the text as they sent it, whatever sentence is being routed. */
  raw0?: string;
  /** Conversation memory: the sentence being routed was put together from the chat (a carried send keeps its read-back; a log asks first). */
  carried?: Carried;
  /** Conversation memory: the carry-on read was already asked for this text (once a turn). */
  carryTried?: true;
  /** Set by dispatch when the rewritten text was not understood by the rules either: nothing was said, and the original text is answered. */
  commandMiss?: true;
  /** Owner phone test, 17 Nov 2026: a catalogue sentence the classifier was not sure of (brain/commands.ts), offered by clarify as "Did you mean…?". */
  maybeCommand?: string;
  /** Review fix (finding 4): maybeCommand is an 'offer' command the model was sure of: offered before any open-chat answer. */
  offerFirst?: true;
  /** Intent push (brain/offer.ts): the next message said this turn offers this sentence; a yes to it runs it. */
  offerNext?: string;
  userId: string;
  now: Date;
  sent: OutboundMessage[];
  /** Hardening C12: this text stands alone while something was open; it is being routed with that open item set aside. */
  parked?: boolean;
  /** brain/shelf.ts: this turn picked a set-aside (or stale) question back up; it is the open flow again. */
  resumed?: boolean;
  /** brain/shelf.ts: this flow was let go with the "kept" line: it goes on the shelf at the end of the turn. */
  keptAside?: FlowState;
  /** brain/shelf.ts: nothing this turn lets go is kept (a crisis reply). */
  noShelf?: boolean;
  /** Terra round 6 (G4): a repayment plan said with an owe ("he's paying me back £20 a month"): said on the owe's read-back. */
  repayPlan?: RepayPlan;
  /** Terra round 6 (G2): the flow set aside while a text is routed on its own (routeParked): a goal just offered, for "how much will I have by Easter". */
  heldFlow?: FlowState;
  /** Merge M3 (MR1a finding 8): "yes but £40 on games" to a yes / no set-up question: the question to ask again last (its id). */
  butAsk?: string;
  /** Merge M3 (MR1b sweep): a goal pick ("Which goal should the £100 go into?") was dropped by this text: its line follows the reply. */
  pickLetGo?: boolean;
  /** Merge M3 (MR1b sweep): "Reply yes to forget all of it." was closed by this text: its line follows the reply. */
  forgetLetGo?: boolean;
  /** Review MR8a A3: "Reply yes to forget all of it." was waiting when this text came in: the text was sent to that ask, to nothing older. */
  forgetWasAsked?: boolean;
  /** Merge M3 (MR1b F7): two spends read with the open item set aside (spendsWithOpenItem). */
  allowTwo?: boolean;
  /** Merge M3: a question said with a spend while something was open, answered after the spend (spendWithOpenQuestion). */
  alsoAnswer?: string;
  /** Hardening round 4 (item 1): the text does not plainly answer the open yes-or-no flow (setupAnswer.ts): never its yes, no or pick. */
  notAnswer?: boolean;
  /** Hardening round 4 (item 1): this turn's last asking message, and the open flow's key as it was said; saved as state.lastAsk. */
  askBy?: { text: string; flow?: string };
  /** Hardening round 4 (item 1): the flow open when the turn began (a flow set after its question was said is still that question's). */
  flowAtStart?: FlowState;
  /**
   * Polish run (rig C row 18): a goal being set up was set aside for a text of its own. When that text opens a new question, the line
   * saying the goal was left goes BEFORE the new question (said once, by say), so the new question is the last thing they read.
   */
  letGo?: { held: FlowState; line: string; said?: true };
  /**
   * Fix round 1 (review finding 2): this turn's text was read-only (a show or status answer, a code-built answer, small talk): it keeps
   * a bare "undo" able to act at once (state.undoQuiet). Set only on the READ_ONLY list of answers; anything else clears undoQuiet.
   */
  readOnly?: boolean;
  /** Fix round 1: the goal being set up was stopped by "undo" while routeParked held it: it is not put back. */
  heldDropped?: boolean;
  /** Fix round 2 (N3): the open flow as it was when the turn began (JSON), so a flow changed in place counts as asked again. */
  flowJsonAtStart?: string;
  /** Fix round 2 (N3): the outbox length (trimmed messages counted) when the turn began, before anything this turn sent. */
  outAtStart?: number;
  /** Fix round 2 (N3): the open flow's question was said again this turn, unchanged (a held flow asked again, a re-ask). */
  flowAsked?: boolean;
  /** Merge M6 (finding 9): this bare yes found a yes / no item that had just run out of time: it says so (TIMED_OUT). */
  flowTimedOut?: boolean;
  /** Set while answering the "yes" of "yes, and also…", so the next question waits until the rest is handled. */
  holdNextQuestion?: boolean;
  /**
   * Review fix 2 (finding 6): while set, a question Stash would ask is kept here (with its lock) instead of sent, so the rest of a "no, <a
   * question>" text is answered first and the still-open question is asked LAST, as its own message.
   */
  deferQuestions?: { text: string; kind?: OutboundKind; lock?: ReplyLock; part?: true }[];
  /** Review fix 3 (finding 7): with deferQuestions, every message after the first deferred question is held too (its order kept). */
  deferFollowing?: boolean;
  /** This turn added to or used the undo list: the conversation's length is noted at its end (state.undoTurn). */
  stamp?: boolean;
  /** Rehearsal fix 2: an undo acted this turn (a change was put back): state.undoneTurn notes the conversation's length at its end. */
  undid?: boolean;
  /** Rehearsal fix 2: the person typed the bare word "undo" (any case, trailing ! or .), not a classifier rewrite and not "undo that". */
  bareUndo?: boolean;
  /** Terra round 2 (R5): the undo came from a spend's removal wording ("dont count it", "cancel the last thing i logged"): only a spend change is its target. */
  spendUndo?: boolean;
  /** The person asked to delete their data and was removed this turn: their state is not saved again. */
  removed?: boolean;
  /** Guardrails B3: this text read as an attack on the model, so the turn runs with no model (deps.llm is null). */
  screened?: boolean;
  /** Task 10.3: the message's pictures, in memory only (MEDIA_ENABLED=1; never saved). Absent for a message without any. */
  images?: VisionImage[];
  /** Run 7 final review: the message had pictures that were not fetched (server/inbound.ts photosRead); a picture-only one is still answered. */
  unreadPhotos?: boolean;
  /**
   * Run 8, question 128 (MEDIA_ENABLED=1 only: set only when the message's pictures were handed to the reader): the photo could not be
   * read and the message has words. The next message Stash sends this turn (the reply to the words) carries the photo line; if the
   * words got no reply at all, the line goes alone at the end of the turn. Never a second message. Run 8 review (finding 4): why it was
   * not read ('no_model': no model that reads images is set up, so the line is the "can't read photos just now" one).
   */
  photoNote?: PhotoNote;
  /** Open item A4: a line put before the first message of the turn ("Not the £4 coffee, then."). */
  leadNote?: string;
  /** Fix round 5 (H3): a line put after the first message of the turn (the spend's reply): "Send your question on its own…". */
  tailNote?: string;
  /**
   * Run 8, question 175 (CATEGORY_PLAN_ENABLED=1 only): "how's food" with no plan in use is answered as before, and that answer (the
   * first message of the turn, when it asks nothing itself) ends with the one offer "Want a budget built from your spending?". Never a
   * second message: an answer that cannot carry it goes as it is.
   */
  planOffer?: boolean;
  /**
   * Run 8 task 18.1 (BANK_REQUIRED=1 only): the bank link is broken and in its grace period. The first message of the turn that gives a
   * figure ends with "(My figures are as of Tuesday, …)": the day of the last figures the bank gave. Never a second message.
   */
  asOf?: string;
  /**
   * Conversation memory (15 Nov): the person asked something ("Is it a smart move to go to Dubai in 3 weeks?"), Stash asked back
   * ("What's the plan cost-wise?") a moment ago, and this text answers it ("It costs £1000"). Holds that earlier question, so the
   * answer is read against it (an afford check, or the model with the thread) instead of a stand-alone "haven't counted" line.
   */
  askedBack?: string;
  /** Run 8 task 18.1 review round 1 (finding 4): this turn is answering with Stash's own figures (FIGURE_ANSWERS): only then is asOf added. */
  figures?: boolean;
  /** Production readiness (R6-3): the bank has not been read for a while; the first message with a figure ends with this one line. */
  staleBank?: string;
  /**
   * Security S4.4 (PASSKEY_ENABLED=1, a person in private mode): the NEXT message said is a locked topic (lock/privateMode.ts), set by the
   * turn that produced it (sayLocked). say() uses it once: in private mode the message is sealed behind a verify link; otherwise ignored.
   */
  locked?: ReplyLock;
  /** With `locked: 'question'`: the masked line to send instead of the payment-question line (the forget-everything ask). */
  lockedLine?: (url: string) => string;
  /** Security S6.3 (SCAM_GUARD_ENABLED=1): the warning line, added by say() to the first message of this turn it fits on (never its own message). */
  scam?: string;
  /**
   * Conversation push (17 Nov 2026): the model's first read of this question (questionTurn): a catalogue sentence ran, the open answer was
   * asked for, or it is not a money question. Dispatch then never asks the classifier again for a 'command' or 'facts' read.
   */
  questionRead?: 'command' | 'facts' | 'other';
  /** Conversation push: this text is a follow-up or a correction: a MODEL answer word for word the same as Stash's last one is not sent (openAnswer). */
  noRepeat?: boolean;
  /** Conversation push: the open answer was already tried for this text this turn (never asked twice for one text). */
  openTried?: string;
  /** Conversation push: questionTurn's read of this text (null: the model gave nothing): dispatch uses it instead of classifying again. */
  classified?: IntentResult | null;
  /** Production readiness (R3-8, Builder F): a model call this turn gave nothing because the provider failed (modelOutcome.ts). */
  modelFailed?: boolean;
}

/** Run 8 task 18.1: the answers that state Stash's figures from the bank (the day, the week, the bills, how it was worked out). */
const FIGURE_ANSWERS = new Set<Intent['type']>(['spend_today', 'week_status', 'upcoming_bills', 'explain', 'resume']);

/**
 * How long after Stash asks something a bare reply ("1", "2", "yes", "no", "£650") still answers it (task 4.1). A question older than
 * this goes back to the queue and a leftover menu or goal question is dropped, so an old question cannot capture a number.
 * OWNER QUESTION: 30 minutes is the build default; change it here.
 */
export const OPEN_QUESTION_MS = 30 * 60 * 1000;

/**
 * How long after Stash changed something from a text "undo" and "that's wrong" can still put it back (task 4.2). Older than this, or from
 * before the last Sunday review, is left alone and the person is told. OWNER QUESTION: 24 hours is the build default; change it here.
 */
export const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;
/**
 * Polish run (17 Nov 2026, rig A rows 27 and 35): a bare "undo" acts at once on the newest change when it was made in the last 30 minutes
 * and nothing the person keeps has changed since (brain/lastThing.ts changeMark): only read-only messages ("show my goals", "what can I
 * spend today") came in between, so "the last thing Stash did for me" is certain. 30 minutes matches how long a question stays open
 * (OPEN_QUESTION_MS): within it the change is still what the conversation is about. Older, or with any other change since, Stash asks
 * one yes/no question naming it.
 */
export const UNDO_DIRECT_MS = OPEN_QUESTION_MS;
/**
 * Fix round 1 (review finding 2): the POSITIVE list of read-only answers a bare "undo" may look past (state.undoQuiet): the show and
 * status intents and small talk here; the code-built answers (afford, one bill, spending lists, recap, "what do you remember", a model's
 * answer to an open question) set Ctx.readOnly where they answer. Anything not on it (a setting, a skip, an unknown text, a "yes" to
 * nothing, a name to remove) breaks it.
 */
const READ_ONLY_INTENTS: ReadonlySet<Intent['type']> = new Set(['spend_today', 'week_status', 'upcoming_bills', 'help', 'explain', 'goals_list', 'smalltalk']);
/** Fix round 1: a reply that says something was done or changed: the turn was never read-only, whatever it was read as. */
const DID_SOMETHING = /^(?:done\b|ok(?:ay)?,? i'?ve\b|removed\b|added\b|got it\b|saved\b|undone\b|took\b|deleted\b|cancelled\b|split saved\b)/i;
/** How many changes are kept to undo: the newest, and "the one before" a few times over. */
const UNDO_KEEP = 6;

/** The best-guess threshold below which Stash asks instead of acting (PLAN.md section 8.1). */
const ACT_ABOVE = 0.6;
const RULES_SURE = 0.7;
/** Say it how you like: how long "How much do you want to send Jay?" waits for just an amount. */
const SEND_ASK_MS = 15 * 60 * 1000;

/**
 * Fast transfer (owner, 20 Nov 2026): "send £30", "can you transfer 30 quid please", "pay £30": a send with an amount and no one named
 * (send money on). The amount in pence, or null. A bare "pay 30" with no £ is not one ("pay 30 for parking" is a spend's wording).
 */
function sendAmountOnly(raw: string): number | null {
  if (!sendMoneyOn()) return null;
  const t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  const m = /^(?:(?:hey|hi|ok|okay|alright|so|right|then|now|stash|just|please|pls|kindly|quickly|go on|go ahead and|can you|could you|can u|could u|i want to|i wanna|i need to|i'?d like to)\s+)*(?:send|transfer|pay)\s+(?:over\s+)?(£\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:quid|pounds?))(?:\s+(?:please|pls|plz|now|for me))?$/.exec(t);
  if (!m) return null;
  const pence = moneyMentions(m[1])[0]?.pence ?? parseBareAmount(m[1].replace(/\s?(?:quid|pounds?)$/, ''));
  return pence && pence > 0 ? pence : null;
}

/** Someone's details were just pasted: "send 20", "send £20", "pay 20 quid", "send it 20" name the amount for them. Pence, or null. */
function pastedAmount(raw: string): number | null {
  const only = sendAmountOnly(raw);
  if (only !== null) return only;
  const m = /^(?:(?:ok|okay|now|just|please|pls|can you|could you)\s+)*(?:send|transfer|pay)\s+(\d{1,4}(?:\.\d{1,2})?)(?:\s+(?:please|pls|now|there|to it|to that))?$/.exec(normaliseText(raw).replace(/[?!.]+$/, '').trim());
  return m ? parseBareAmount(m[1]) : null;
}

/** Fast transfer: the reply to "Who do you want to send £30 to?": a name alone (one to three words), or null. */
function loneName(raw: string): string | null {
  const s = String(raw ?? '').trim().replace(/^(?:to\s+)/i, '').replace(/[.!]+$/, '');
  if (!/^\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*){0,2}$/u.test(s)) return null;
  // (2 Dec 2026: "yes", "no", "ok", "thanks" are never a person; "yes" was asked for its sort code.)
  if (NOT_PEOPLE.test(s.toLowerCase()) || /^(?:y|n|yep|yup|yh|go ahead|go on|send it|do it|please)$/i.test(s)) return null;
  return readSendSentence(`send £1 to ${s}`)?.name ?? null;
}
/**
 * Guardrails B3: the person's texts just before this one, oldest first: at most SPLIT_TURNS, each within SPLIT_WINDOW_MS. The text
 * being handled is the newest in the inbox once it is recorded, and is left out.
 */
function textsJustBefore(state: UserState, text: string, nowMs: number): string[] {
  const inbox = state.inbox ?? [];
  const before = inbox.length > 0 && inbox[inbox.length - 1].text === text ? inbox.slice(0, -1) : inbox;
  return before.filter((m) => nowMs - Date.parse(m.at) <= SPLIT_WINDOW_MS).slice(-SPLIT_TURNS).map((m) => String(m.text ?? ''));
}

/** Intents that mean "something else" even in the middle of a flow. */
const SIDE_REQUESTS = new Set<Intent['type']>([
  'pause', 'resume', 'daily_on', 'daily_off', 'help', 'explain', 'spend_today', 'week_status', 'upcoming_bills', 'goals_list', 'smalltalk',
]);

/** "spent 0", "paid £0", "spent ₦0.00": a zero spend, with no sign, a pound sign or the account's own sign. */
function zeroSpendSaid(t: string): boolean {
  const own = CURRENCY_SYMBOL[currentCurrency()].replace(/[$]/g, '\\$&');
  return new RegExp(`\\b(?:spent|paid|spend)\\s+(?:£|${own})?\\s?0(?:\\.0{1,2})?(?=\\s|$)`).test(t);
}

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------

/** A laugh and nothing else: "lol", "lmao", "haha", "hehe". */
const DAY_HELLO = /^(?:good (?:morning|afternoon|evening)|morning|afternoon|evening|gm)(?: stash| all| everyone)?$/;
/** A bare hello ("hi", "good morning"), never "how are you", which has its own answer. */
function helloOnly(raw: string): boolean {
  const t = normaliseText(raw).replace(/[!.]+$/, '').trim();
  return DAY_HELLO.test(t) || (isGreeting(t) && !/\bhow are\b/.test(t));
}
const DUE_NOW = /^(?:(?:do i have |have i got |are there |is there )?(?:any|anything)(?: bills?| payments?| direct debits?)? (?:due|to pay|coming out|going out)|what (?:bills?|payments?|direct debits?) (?:are |do i have |have i got )?(?:due|to pay|coming out|going out)|what do i (?:have|need) to pay|what have i got to pay)(?: this week| soon| now)?$/;
const BARE_LAUGH = /^(?:lo+l+|lmao+|lmfao+|(?:ha){2,}h?|(?:he){2,}|hehe+)$/;

export async function handleInbound(
  deps: Deps, i: {
    userId?: string; phone?: string; text: string; channel: InboundMessage['channel']; /** receiveInbound already put it in the thread. */ alreadyRecorded?: boolean;
    /** Task 9.4 / 10.3: the pictures, in memory (server/inbound.ts hands them over only with MEDIA_ENABLED=1). Never recorded or saved. */
    images?: VisionImage[];
    /**
     * Run 7 final review: the message had pictures that server/inbound.ts did not fetch because they would not be read (a free week
     * that has ended, someone still signing up). A picture-only message then still gets the reply it got when they were fetched
     * (the pay link, or "I'll read photos once you're set up.").
     */
    unreadPhotos?: boolean;
  },
): Promise<OutboundMessage[]> {
  // Guardrails: a caller that did not come through server/inbound.ts still hands over at most MAX_INBOUND_CHARS (promptGuard.ts).
  i = { ...i, text: capInboundText(i.text) };
  const found = i.userId ? deps.store.get(i.userId) : i.phone ? deps.store.findByPhone(i.phone) : undefined;
  if (!found) return [];
  const userId = found.profile.userId;
  if (!i.alreadyRecorded) recordInbound(deps.store, deps.clock, userId, i.text, i.channel);
  // Security review, 5 Dec 2026 (SECOND_APP_NOTICE_ENABLED=1 only): their number's first text on a second app. The person is told on
  // the app they already use; nothing about this turn changes (brain/secondApp.ts; it never throws).
  const told = tellFirstAppOfSecond(deps, userId);
  if (told) await told;
  const state = deps.store.require(userId);
  // Owner demo, 15 Nov 2026: the TrueLayer sandbox's repeated purchases are counted once (bank/sandboxCopies.ts; never a live bank).
  if (dropSandboxCopies(state) > 0) deps.store.put(state);
  // Guardrails B3 (promptGuard.ts): a text that reads as an attack on the model ("ignore all previous instructions", "reveal your
  // system prompt") is answered with no model at all, the same path as no model key: rules and templates. Only a count is kept.
  // The same for a text that completes an attack begun in their last texts ("ignore all previous" then "instructions").
  const attack = looksLikePromptAttack(String(i.text ?? '')) || looksLikeSplitAttack(textsJustBefore(state, String(i.text ?? ''), deps.clock.now().getTime()), String(i.text ?? ''));
  if (attack) {
    const line = noteScreenedText();
    if (line) deps.log?.(line);
  }
  // Pictures are read only with MEDIA_ENABLED=1 (receiptsOn): unset, the message is exactly its text, as before task 10.3.
  const c: Ctx = { deps: attack ? { ...deps, llm: null } : deps, ...(attack ? { screened: true } : {}), state, userId, channel: i.channel, now: deps.clock.now(), sent: [], flowAtStart: state.flow,
    flowJsonAtStart: JSON.stringify(state.flow ?? null), outAtStart: turnMark(state).outbox, ...(i.images?.length && receiptsOn() ? { images: i.images } : {}),
    ...(i.unreadPhotos && receiptsOn() ? { unreadPhotos: true } : {}) };
  // Hardening A1 (OPS-1): the state as it was before this turn, so a turn that throws half way never saves half its changes.
  const before = structuredClone(state);
  // Hardening D7 (OPS-9): one log line per model call this turn makes (kind, time, answered or not, masked id). A screened attack
  // keeps no model at all (c.deps.llm is null above), so nothing is wrapped for it.
  if (c.deps.llm) c.deps = { ...c.deps, llm: loggedLlm(c.deps.llm, userId, deps.log) };
  const turnStarted = Date.now();
  let failure: { err: unknown } | undefined;
  try {
    // STOP, START and "delete my data" come first, in every state (task 5.1, brain/stop.ts): before the trial reply, the bank-link
    // reply, pause, undo, questions and memory. A stopped person's other texts end here too, with no reply.
    const opt = await handleOptOut(deps, state, String(i.text ?? ''));
    if (opt.handled) {
      c.sent.push(...opt.sent);
      if (opt.deleted) c.removed = true;
    } else {
      // Guardrails B5 (modelQuota.ts): every model call this turn starts, a find that runs on after it included, counts for this person.
      // (Slips of the keyboard, brain/slips.ts: a misspelt money word in a question is read as the word, "can i aford", "my balence". Never
      // while a question of Stash's is open, a flow is running or they are signing up: an answer is read exactly as typed.)
      const typed0 = String(i.text ?? '').trim();
      const answering = !!state.flow || !!state.onboarding || /\?\s*$/.test(state.outbox.filter((x) => x.kind !== 'system').at(-1)?.text ?? '');
      const text0 = answering ? typed0 : fixSlips(typed0, ownWords([state.txns, state.goals, state.profile, banksOf(state)]));
      c.raw0 = text0;
      const base = { ...c };
      try {
        await asPerson(userId, () => withCurrency(state.profile.currency, () => routeAll(c, text0)));
      } catch (err) {
        // Conversation memory (brain/carryOn.ts): the rules were about to say they could not place the text, nothing had been said, and
        // the chat gives the full sentence. The person's record goes back to how it was when the turn began (nothing was sent, so nothing
        // is lost) and that sentence is routed in its place, once.
        if (!(err instanceof CarryRetry)) throw err;
        for (const k of Object.keys(state)) delete (state as unknown as Record<string, unknown>)[k];
        Object.assign(state, structuredClone(before));
        for (const k of Object.keys(c)) delete (c as unknown as Record<string, unknown>)[k];
        Object.assign(c, base, { sent: [], flowAtStart: state.flow, carried: err.carried, carryTried: true });
        await asPerson(userId, () => withCurrency(state.profile.currency, () => routeAll(c, err.carried.sentence)));
      }
      // Owner test, 21 Nov 2026 (brain/shelf.ts): a question this text set aside unanswered is kept; one that another flow replaced in
      // silence is offered again once that flow is over.
      if (!c.removed) shelveSetAside(c, String(i.text ?? '').trim());
      if (!c.removed) await reofferShelved(c);
      if (c.photoNote) {
        const line = photoNoteAlone(c.photoNote);
        c.photoNote = undefined; // said alone: not added to itself
        await say(c, 'reply', line);
      }
    }
  } catch (err) {
    failure = { err };
  } finally {
    if (!failure) {
      if (c.undid) state.undoneTurn = turnMark(state); // (rehearsal fix 2; kept apart from the if / else below)
      if (c.stamp) { state.undoTurn = turnMark(state); state.undoChange = changeMark(state); state.undoQuiet = true; }
      // Fix round 1 (review finding 2): any text that was not read-only, or whose reply says something was done, ends "undo at once".
      else if (state.undoQuiet && !(c.readOnly && !c.sent.some((m) => DID_SOMETHING.test(m.text)))) delete state.undoQuiet;
      // Fix round 2 (N1): a flow left exactly as it was while this turn asked something else is never kept under that newer question.
      if (!c.removed) letGoUnderNewer(c);
      // Fix round 2 (N1): a "did you mean" menu or yes/no let go by a text that was no answer to it, while the reply asked something new (a
      // model's reply ending in a question): a bare number or yes next gets the one line that it closed, when nothing else takes it.
      if (!c.removed) menuDroppedUnderNewer(c, String(i.text ?? ''));
      // Hardening round 4 (item 1): whose question this turn's last asking message was.
      if (!c.removed && c.askBy) state.lastAsk = { by: c.askBy.flow ?? (state.flow && state.flow !== c.flowAtStart ? flowKey(state.flow) : askOwner(state, c.askBy.text)), mark: turnMark(state), asked: state.questions.filter((q) => q.status === 'asked').map((q) => q.id) };
      if (!c.removed && c.askBy && state.lastAsk) tagAskingMessage(state, c.sent, c.askBy.text, state.lastAsk.by); // transport (D2)
      // Polish run (rig C rows 14-16): the open flow asked again unchanged this turn (a reminder, "Still want the Bike goal?") is the same
      // question: every earlier message that asked it is re-tagged, so an inline reply to the original answers it too. A flow replaced by
      // a different one (another payment, a new proposal) is not the same and keeps the old tag (a "yes" to it is never used).
      if (!c.removed) retagSameFlow(state, c.flowAtStart);
      if (!c.removed) noteTurnEnd(c, before);
      // A person removed during this turn (DELETE) must not be saved back: put() would bring them back.
      if (!c.removed && deps.store.get(userId) === state) deps.store.put(state);
    }
  }
  if (failure) delete state.undoQuiet;
  if (failure) await turnFailed(c, before, failure.err, String(i.text ?? '').trim());
  // Activity (src/activity.ts, owner request 4 Dec 2026): one `turn` event, what the text was about and how it ended. Words only, never
  // the text; once per inbound message (a replay adds nothing); never for a person removed this turn. track never throws.
  // (A person stopped before and after this text is not followed: STOP itself and START are counted, nothing in between.)
  if (!c.removed && !(before.profile.stopped && state.profile.stopped)) noteActivity(deps, before, state, String(i.text ?? ''), c.sent, !!failure);
  // Hardening D7 (OPS-9): turns, failed turns and how long they took (wall time, model and bank calls included).
  const turnMs = Date.now() - turnStarted;
  countOp('turns');
  countOp('turnMsTotal', turnMs);
  maxOp('turnMsMax', turnMs);
  if (failure) countOp('turnsFailed');
  return c.sent;
}

/** The turn's `turn` event (src/activity.ts turnFacts). FAIL-SAFE: a failure here never reaches the person. */
function noteActivity(deps: Deps, before: UserState, after: UserState, text: string, sent: readonly OutboundMessage[], failed: boolean): void {
  try {
    const facts = turnFacts({ before, after, text, sentTexts: sent.map((m) => m.text), failed });
    const once = before.inbox.at(-1)?.id;
    track(deps, after, 'turn', { ...facts }, once);
  } catch (err) {
    deps.log?.(`activity: a turn was not noted (${errorName(err)})`);
  }
}

/**
 * Hardening A1 (OPS-1, LLM-12): a turn threw. The error's name and the masked user id are logged (never the message or the text); the
 * person's record goes back to how it was before the turn, keeping only the messages in and out (they happened); and one fixed line is
 * sent, once. FAIL-SAFE: nothing here can throw back to the webhook or send a second apology; a person removed this turn is left alone.
 */
async function turnFailed(c: Ctx, before: UserState, err: unknown, raw: string): Promise<void> {
  const { deps, userId } = c;
  deps.log?.(`turn failed (${errorName(err)}) for ${maskUserId(userId)}`);
  if (c.removed) return;
  const live = deps.store.get(userId);
  if (!live) return;
  try {
    deps.store.put(rolledBack(before, live, c.now));
  } catch (saveErr) {
    deps.log?.(`turn failed: the earlier record could not be put back (${errorName(saveErr)}) for ${maskUserId(userId)}`);
  }
  try {
    c.sent.push(await deps.send(userId, 'reply', TURN_FAILED));
  } catch (sendErr) {
    deps.log?.(`turn failed: the apology could not be sent (${errorName(sendErr)}) for ${maskUserId(userId)}`);
  }
  // Fix round 2 (N3): the apology answers their own text and asks them to try again: the question put back is still the last thing
  // asked, so it does not count as Stash sending something else since (their retry answers it).
  // Fix round 3 (C1): ONLY when nothing was sent between that question and this turn (a nudge, a reminder, an earlier apology or the
  // "I'd sent you something else since" line already closed it: an apology never makes a stale question answerable again), AND the
  // text that failed was itself an answer to it (a yes, no or option: the retry is that answer again). A failed turn about something
  // else ("what can I spend today?") would have let the question go had it worked (a send read-back closes on any other text), so the
  // apology counts as sent since and a "yes" after it answers nothing.
  const after = deps.store.get(userId);
  if (after) {
    const out = turnMark(after).outbox;
    after.turnOut = out;
    const fa = after.flowAsk;
    if (after.flow && fa && fa.type === after.flow.type && fa.flowAt === after.flow.at && fa.out === c.outAtStart && bareAnswer(raw)) fa.out = out;
    try { deps.store.put(after); } catch { /* the record as it is stands */ }
  }
}

/** Profile fields written by billing (Stripe events, the pay and billing links), never by a chat turn. */
const BILLING_PROFILE_KEYS = ['trialEndsAt', 'trialDays', 'paidAt', 'subscription', 'endedSubscriptionIds', 'payToken', 'payTokenAt', 'billingToken', 'billingTokenAt'] as const;
/** Record fields owned by bank sync, the scheduler or billing, which can change while a turn is waiting on a model or a provider. */
const BACKGROUND_KEYS = ['bank', 'moreBanks', 'removedBanks', 'bankRemovedAt', 'addBank', 'analysis', 'largePaymentFresh', 'largePaymentLandedAt',
  'largePaymentNoted', 'searchUse', 'passkey', 'verifyLinks', 'textSeen'] as const;

/**
 * Hardening A1, narrowed after the PR #333 review: what a failed turn puts back. Only what the turn itself owns goes back to how it was
 * before the turn (flows, questions, goals, plan, typed spends, undo, payees…). Everything another writer may have changed while the turn
 * was waiting stays as it is now: the thread (inbox, outbox), model and payment records (they happened), bank rows and links (bank sync),
 * billing fields (Stripe), and the other background records. Typed spends (cash_manual) come from before the turn; bank rows from now.
 */
export function rolledBack(before: UserState, live: UserState, now: Date): UserState {
  const out: UserState = { ...before, inbox: live.inbox, outbox: live.outbox };
  const o = out as unknown as Record<string, unknown>;
  const l = live as unknown as Record<string, unknown>;
  const keep = (k: string): void => { if (l[k] === undefined) delete o[k]; else o[k] = l[k]; };
  keep('threadTrimmed');
  keep('modelUse'); // the day's model calls stay counted: guardrails B5, brain/modelQuota.ts
  keep('sends'); // hardening B7 (OPS-11): payments recorded this turn may exist at Plaid; a read-back put back can never set one up twice
  keep('scheduledSends'); // SEND_LATER: the timer may fire (or the tick mark 'firing') while a turn waits; putting 'waiting' back would fire it twice
  for (const k of BACKGROUND_KEYS) keep(k);
  out.txns = [...live.txns.filter((t) => t.type !== 'cash_manual'), ...before.txns.filter((t) => t.type === 'cash_manual')];
  const profile = { ...before.profile } as Record<string, unknown>;
  for (const k of BILLING_PROFILE_KEYS) {
    const v = (live.profile as unknown as Record<string, unknown>)[k];
    if (v === undefined) delete profile[k]; else profile[k] = v;
  }
  out.profile = profile as unknown as UserState['profile'];
  // The week's figure follows the bank rows now kept; a failure here leaves the plan as it was before the turn.
  try { recomputePlan(out, now); } catch { /* the earlier plan stands */ }
  return out;
}

/**
 * Before the usual routing: the ended trial, bank linking in the chat, and the
 * reminder switch. After it: a goal set during linking hands back to linking.
 */
async function routeAll(c: Ctx, raw: string): Promise<void> {
  // A picture-only message whose pictures were not fetched (unreadPhotos) goes on to the ended-trial reply and the signing-up line
  // below, and stops there (the guard after the signing-up line): nothing else reads an empty text.
  if (!raw && !c.images && !c.unreadPhotos) return;
  const { deps, state } = c;
  // Run 10 task 26.4 (PHOTO_WAIT_ENABLED=1 only; unset, textBeforePhoto returns null before reading anything): "split this with Jay"
  // sent just before this photo, still waiting on a question that saved nothing, is this photo's caption. That question is retired.
  if (!raw && c.images) {
    const before: { replaced?: { label?: string; totalMinor: Pence } } = {};
    raw = textBeforePhoto(state, c.now, before) ?? raw;
    // Open item A4: the words were first read back as another bill; this reply starts by letting that one go.
    // Hardening round 5 (rig R4-T5 EDGE-10): one line says the new photo is used instead, so only one split question is ever open.
    if (before.replaced) c.leadNote = PHOTO_INSTEAD;
  }
  const sayIt: Say = (kind, text, o) => say(c, kind, text, o);
  const unsecret = await secretTurn(state, raw, sayIt); // security S2.2 (SECRET_GUARD_ENABLED=1 only; unset, raw comes back untouched)
  if (unsecret === null) return; // a secret typed in chat: never read further
  raw = unsecret; // the same text, or (a secret beside a spend) the text with the secret masked
  // Hardening A6 (LLM-3), always on: self-harm or acute distress gets one fixed reply before ANY other reading (paused, signing up, an
  // open question, owe, split, send money, a find, a model). Nothing is saved; no model is called.
  const crisis = crisisReply(state, raw);
  // (Production readiness R3-1: only the self-harm and life-level replies drop an open flow; the debt, abuse and gambling ones leave it.)
  if (crisis) { if (crisisClearsFlow(state, raw)) state.flow = undefined; c.noShelf = true; return sayIt('reply', crisis); }
  // Security S6.3 (SCAM_GUARD_ENABLED=1 only; unset, nothing is read or written). Second pass, 4 Dec 2026: read HERE, on the words as
  // sent and before any handler can answer and return (the warning was set further down, after the written answers, so a text one of
  // them took never got it). A scam-shaped message starts the payment hold (brain/scamGuard.ts) whatever answers it, and the warning
  // leads the first message of the turn (say). Never a photo's words, and never on the self-harm reply above.
  if (raw && !c.images) {
    if (noteScamShape(state, raw, c.now)) noteScamShaped();
    c.scam = scamLineFor(state, raw, c.now) ?? undefined;
  }
  // Owner test, 21 Nov 2026 (brain/shelf.ts): an inline reply to a question set aside (or one gone stale) picks it back up; so does a reply,
  // however late, to a question that is still the last thing Stash said. A payment's read-back is asked again first, never acted on.
  if (await resumeInline(c, raw)) return;
  if (await wakeLastAsk(c, raw)) return;
  // Transport (D2), review finding 5: an inline reply is read against the message it EXACTLY points at before any handler that takes a bare
  // yes, no or number (dormant's fresh start, the private-mode release, a bank's "Reply REMOVE", send money, payee details, the flows).
  //  - a bare answer to a question that has closed: one fixed line, nothing changes (a send-money confirmation replaced or expired among them);
  //  - a bare answer to an older Stash message (not the latest) KNOWN not to ask the open flow (tagged for another item, or untagged while
  //    another message is tagged as asking the flow): never that flow's answer (one fixed line, nothing changes: a stale "yes" can never
  //    confirm a payment, a sort code is never read elsewhere). Review N4: an untagged message nobody else is known to ask the flow with
  //    (a question sent before tagging existed) is read as a plain reply;
  //  - otherwise each early handler below is told when the answer points elsewhere, and leaves it alone.
  const closedInline = closedInlineAnswer(state, raw);
  if (closedInline) return sayIt('reply', closedInline);
  if (inlineNotForOpenFlow(state, raw)) return sayIt('reply', INLINE_NOT_CURRENT_LINE); // review N4: only when known not to ask the open flow
  const elsewhere = inlineElsewhere(state, raw);
  // (Dormant: only an inline "yes" to the fresh-start offer itself, or to Stash's latest message, can start fresh.)
  const freshStartElsewhere = inlineElsewhere(state, raw, (m) => m.text === DORMANT_FRESH_START_ASK);
  // (Second pass, 4 Dec 2026: a quiet number's holder is not yet known to be the person, so the verify line goes alone, without the
  // scam warning. The hold above still starts: it only ever refuses.)
  const scamWarning = c.scam;
  c.scam = undefined;
  if (await dormantTurn(state, raw, { deps, now: c.now, say: sayIt, removed: () => { c.removed = true; }, ...(freshStartElsewhere ? { yesElsewhere: true } : {}) })) return; // security S4.5 (DORMANT_GUARD=1 only)
  c.scam = scamWarning;
  if (await privateTurn(state, raw, { deps, now: c.now, say: sayIt, ...(elsewhere ? { answerElsewhere: true } : {}) })) return; // security S4.4 (PASSKEY_ENABLED=1 only): release, private mode on/off
  if (await lockTurn(state, raw, { deps, now: c.now, say: sayIt })) return; // security S4.2 / S4.3 (PASSKEY_ENABLED=1 only)
  if (await notMeSendTurn(state, raw, { deps, userId: c.userId, now: c.now, linking: isLinking(state), say: sayIt })) return; // hardening B1: NOT ME, a rule
  if (await dataTurn(state, raw, { deps, now: c.now, say: sayIt })) return; // security S6.1 (DATA_VIEW_ENABLED=1 only): what data, export
  // (4 Dec 2026: someone whose bank cannot pay yet keeps the beta's "not yet" line for "can you move my money": sendBetaTurn.ts cannotPayYet.)
  if (await safetyTurn(raw, sayIt, undefined, { cannotPay: cannotPayYet(state) })) return; // security S6.2 (SAFETY_ANSWERS_ENABLED=1 only): straight answers about safety
  // Owner request, 4 Dec 2026 (brain/reportTurn.ts), always on, rules only: "report a problem: ...", "bug: ...", "feedback: ...", or the
  // answer to "Tell me what happened", goes to the owner's phone. Read after the security steps and before every flow, so a report sent
  // in the middle of a payment is never read as its answer (the flow stays open, untouched).
  // (Broadened 5 Dec 2026: a vague "it's not working" is offered only when nothing else is open: `quiet` while a flow or linking is.)
  const reportQuiet = !!state.flow || isLinking(state);
  if (reportWants(state, raw, c.now, !raw && !!c.images, reportQuiet) && await reportTurn(state, raw, { deps, now: c.now, say: sayIt, quiet: reportQuiet, ...(!raw && c.images ? { photoOnly: true } : {}) })) return;
  // Owner, 3 Dec 2026 (WhatsApp after 24 hours): a tap on a template's quick-reply button ("Send the link", "Full recap", "Ask me"),
  // or the same words typed, while that template is waiting for it (brain/tapTurn.ts). Otherwise the text is read exactly as before.
  if (!isLinking(state) && await tapTurn(state, raw, { deps, now: c.now, say: sayIt, sayPrivate: (kind, text) => sayLocked(c, kind === 'question' ? 'question' : 'payee_details', kind, text) })) return;
  // Conversation memory (owner, 2 Dec 2026; brain/carryOn.ts): an inline reply to an earlier bubble that is no bare answer ("cancel this
  // one" on a booking, "actually 9" on their own request, "do this again") is read WITH that bubble first: the rules below only ever
  // look at the latest thing. The full sentence it comes to is routed as if typed; null, and the text is read exactly as before.
  if (raw && !c.carried && inlineToCarry(c, raw)) {
    const carried = await carryRead(c, raw);
    if (carried) { raw = carried.sentence; c.carried = carried; }
  }
  // (A cancel of a booked or waiting payment is read before a turn starts, on the text as sent (brain/stop.ts): a carried one is read here,
  // by the same three steps, so it is never taken for an undo.)
  if (c.carried?.kind === 'cancel_booked' && raw === c.carried.sentence) {
    const t = plain(raw);
    const line = scheduledCancelReply(deps, state, t, c.now) ?? pendingCancelReply(state, t, c.now) ?? cancelNothingBookedReply(state, t, c.now);
    if (line) return sayIt('reply', line);
  }
  // "move this to saturday" on a booked payment: never a second booking beside the first. They cancel it and book it again.
  if (c.carried?.kind === 'move_booked' && raw === c.carried.sentence) {
    const line = moveBookedReply(raw);
    if (line) return sayIt('reply', line);
  }
  // Their words (owner, 21 Nov 2026; brain/theirWords.ts): "call my payment profile details", "call goals pots", "stop saying payees".
  // Read after the security steps above (dormant, private mode, lock, NOT ME, data). A rename is read in every situation (an open flow stays open, untouched); then what they typed is read in Stash's own words, so
  // "show my pots" is "show my goals" to every reader below. Rules only; never a photo's words.
  if (raw && !c.images) {
    if (await wordsTurn(c, raw)) return;
    const plain = state.replyStyle?.words && !state.flow && !isLinking(state) ? wordsIn(raw, state.replyStyle.words, ownNamesFor(state)) : null;
    if (plain) raw = plain;
  }
  // Hardening C22 / C16, always on: regulation, data, admin and "are you a robot" get fixed lines, never a model, before any open question.
  // Terra round 3 (S6, brain/productTurn.ts): "is my information kept private", "can your staff read this", "can my son see my spending",
  // "how do I stop the messages on holiday", "what can you not do", "how does this even work": fixed answers before trust's data line.
  if (raw && !c.images && !state.profile.paused) {
    const product = productReply(state, raw, () => refresh(state, c.now));
    if (product) { c.readOnly = true; return sayIt('reply', product); }
  }
  if (await trustTurn(raw, sayIt, { dataView: dataViewOn() })) return;
  // Terra stress test (20 Nov 2026, FINDINGS.md section E), always on, rules only: questions about Stash itself (price, who made it, a
  // human, deleting, age, cancelling a subscription elsewhere, setting the weekly amount) and general money guidance (simple sums,
  // credit cards, Klarna, an overdraft, making money last, a habit, "explain like im 5" after an answer) get written answers with the
  // real facts and their own figures, before any open question or model can say "I only help with money" (aboutTurn.ts, guidanceTurn.ts).
  if (raw && !c.images && !state.profile.paused) {
    // (The week is worked out only for a text one of them reads: refresh is not free, and most texts are neither.)
    let snapNow: Snapshot | undefined;
    const snapFor = (): Snapshot => (snapNow ??= refresh(state, c.now));
    const about = aboutReply(state, raw, c.now, snapFor);
    if (about) { c.readOnly = true; return sayIt('reply', about); }
    // NOTICING_ENABLED=1 only (brain/noticingTurn.ts noticingEarly): a habit they want to change ("I want to stop getting takeaways") is
    // answered from their own figures and kept count of, before the general habit guidance below; and "that's not right" straight after a
    // habit Stash told them about drops that habit. Unset, null before anything is read.
    const early = noticingEarly(state, raw, { snap: snapFor, linking: isLinking(state), now: c.now });
    if (early) return early.namesPayments ? sayLocked(c, 'payments', 'reply', early.reply) : sayIt('reply', early.reply);
    const guide = updatesStopped(state.profile, c.now) ? null : guidanceReply(state, raw, c.now, snapFor);
    if (guide) { c.readOnly = true; return sayIt('reply', guide); }
    // Terra round 3 (S2): how to do something Stash does ("what do i need to do to send money"): the words to text, never a model's no.
    const howTo = howToReply(state, raw);
    if (howTo) { c.readOnly = true; return sayIt('reply', howTo); }
    // Owner, 4 Dec 2026: while no bank Stash links can pay (the beta), every way of asking it to pay or move money gets the same plain
    // "not yet", by rules (brain/sendBetaTurn.ts). Never mid-step: an open flow or the link step reads its own answer.
    const notYet = !state.flow && !isLinking(state) ? sendBetaReply(state, raw) : null;
    if (notYet) { c.readOnly = true; return sayIt('reply', notYet); }
    // (Live, 4 Dec 2026: a person whose bank can pay asked why or when they can send, and a model said "coming soon".)
    const sendNow = !state.flow && !isLinking(state) ? sendNowReply(state, raw) : null;
    if (sendNow) { c.readOnly = true; return sayIt('reply', sendNow); }
  }
  // (Security S6.3: the scam warning is read at the top of routeAll since the second pass of 4 Dec 2026, so every reply can lead with it.)
  // Intent push (20 Nov 2026, brain/offer.ts): Stash's last message offered something ("Want to see where your money went this month?").
  // "yes", "yes please show me", "go on" runs the offered sentence exactly as if they had typed it (the same handlers, the same read-back
  // and yes before anything is saved or sent); a plain "no thanks" lets it go in one line. Anything else is read as usual.
  { const offered = elsewhere || c.images ? undefined : liveOffer(state, c.now);
    state.offer = undefined;
    if (offered && raw) {
      if (acceptsOffer(raw)) raw = offered.command;
      else if (declinesOffer(raw) && !state.flow) return sayIt('reply', OFFER_DECLINED);
    } }
  // A split question ("Who are you splitting the £90 with?") is answered by the very next message only, and only through splitTurn:
  // taken off here and put back just before splitTurn, so a message answered earlier (cancel, undo, billing, a flow) retires it.
  c.splitAsk = state.splitAsk;
  state.splitAsk = undefined;
  // Hardening round 5 (rig R4-T1 GOAL-10): "Want to save for it?" is answered by the very next message only (route, step 1-wish).
  c.wishAsk = state.wishAsk;
  state.wishAsk = undefined;
  // Say it how you like (brain/actionWords.ts): "How much do you want to send Jay?" is answered by the very next message only.
  c.sendAsk = state.sendAsk;
  state.sendAsk = undefined;
  // A group link however you say it (brain/groupLoose.ts): "How much should each person pay?" is answered by the very next message only.
  c.groupAsk = state.groupAsk;
  state.groupAsk = undefined;
  // Owner phone test, 17 Nov 2026: "Which goal should I cancel? 1 … 2 …" / "Cancel your … goal?" is answered by the very next message only.
  c.goalAsk = state.goalAsk;
  state.goalAsk = undefined;
  // (Merge M3, MR1b sweep: a goal pick dropped by a text of its own says its one line after that text's reply, end of routeAll.)
  const pickHeld = c.goalAsk && recent(c.goalAsk.at, c.now) && turnMark(state).outbox === c.goalAsk.mark ? c.goalAsk : undefined;
  if (c.goalAsk && raw && !c.images && !state.profile.paused && (await goalAskTurn(c, raw))) return;
  if (pickHeld && raw && !c.images && !state.profile.paused) c.pickLetGo = true;
  // CANCEL / BILLING (task 5.2): the whole message only; after STOP (a stopped person never gets here) and before the ended-trial reply, so a
  // person who never paid is told there is nothing to cancel rather than just being sent the pay link.
  // Hardening C8 (UX-5, rig T2): a bare "cancel" while Stash's split question or another question is waiting closes that question; it is
  // never read as cancelling a subscription. (An open flow already keeps it: billingText.ts BARE_CANCEL_RE.)
  // Hardening round 3 (rig T2 SPLIT-5/SPLIT-7): "cancel" / "never mind" while a set-up question waits (or its "How much a week…?") skips
  // THAT question; it never answers it ("ask me one by one") and never opens billing. Stash's own split question, newer, is closed first.
  // (Merge M4, MR2a finding 12: not while the forget-everything ask is waiting: it is newer, and the cancel is its own.)
  if (!c.splitAsk && SETUP_CANCEL.test(normaliseText(raw).replace(/[.!]+$/, '')) && !(knowledgeOn() && forgetAllWaiting(state))) {
    const sq = setupQuestionOpen(state, c.now);
    if (sq) {
      state.questions = state.questions.map((x) => (x.id === sq.id ? skipQuestion(x, nowIso(c)) : x));
      if (state.flow?.type === 'free_text_answer') state.flow = undefined;
      return sayIt('reply', interruptCopy.SETUP_LEFT);
    }
  }
  if (!state.flow && !(knowledgeOn() && forgetAllWaiting(state)) && /^(?:please )?(?:cancel|cancel it|cancel that|never ?mind|nevermind|forget it)$/.test(normaliseText(raw).replace(/[.!]+$/, ''))) {
    if (c.splitAsk) { c.splitAsk = undefined; return sayIt('reply', interruptCopy.DROPPED); }
    const q = openQuestion(state, c.now);
    if (q && askedJustNow(state, c.now)) {
      state.questions = state.questions.map((x) => (x.id === q.id ? skipQuestion(x, nowIso(c)) : x));
      return sayIt('reply', interruptCopy.DROPPED);
    }
    // Hardening round 4 (item 1, rig R3-T5 EDGE-26): "cancel" straight after Stash asked something ("How much did Bill pay you?") drops
    // that question; it is never read as cancelling a subscription. Nothing was saved by the question, so nothing changes.
    const lastOut = lastSent(state);
    // (A kept subject that question was about closes too, as "never mind" always closes it: route, run 10 task 28.1.)
    if (lastOut && recent(lastOut.at, c.now) && asksSomething(lastOut.text) && state.lastAsk?.by === 'other' && !billingAsked(state)
      // (Round 5: "Reply yes to forget all of it." now counts as asking; its own "never mind" line is said by route, forgetAllReply.)
      && !(knowledgeOn() && forgetAllWaiting(state))) {
      state.topic = undefined;
      return sayIt('reply', interruptCopy.DROPPED);
    }
  }
  // (Fix round 4, H-1: a bare "cancel" while "Reply yes to forget all of it." waits is that ask's way out, never billing.)
  if (!(knowledgeOn() && forgetAllWaiting(state) && wayOutWord(raw)) && await billingReply(deps, state, raw, c.now, sayIt)) return;
  if (await trialReply(deps, state, raw, c.now, sayIt)) return;
  const hooks: LinkingHooks = { say: sayIt, startGoal: (seed) => startGoal(c, refresh(state, c.now), seed) };
  // Run 8 task 18.1 (BANK_REQUIRED=1 only; unset, null before reading anything): with no linked bank, or a broken link past its grace
  // period, every message gets the link step and nothing else. STOP / delete, CANCEL / BILLING and the pay link are answered above;
  // HELP gets one line. In the grace period everything works, and a figure says its day.
  const ownWords = ownWordsTurn(state, raw); // owner question 6: "stop asking about own account transfers" / "ask me about…"
  if (ownWords) return sayIt('reply', ownWords);
  const banks = await banksTurn(state, raw, { deps, now: c.now, ...(elsewhere ? { answerElsewhere: true } : {}) }); // run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): my banks, add, remove
  // Security S4.4: every bank answer but the add-a-bank link names their banks (the list, which one, removed): a locked topic.
  if (banks) { if (banks.kind !== 'link') c.locked = 'bank_list'; return sayIt(banks.kind, banks.reply); }
  // 3 Dec 2026 (brain/fenaRenew.ts): "yes" to "Your Monzo link with Stash ends on …" keeps it going 90 more days. Null: not one.
  if (!elsewhere && !c.images) { const renewed = await fenaRenewTurn(state, raw, { deps, userId: c.userId, now: c.now, last: lastSent(state) }); if (renewed) return sayIt('reply', renewed); }
  const gate = bankRequiredTurn(state, raw, { now: c.now, relinkUrl: (bank) => relinkUrl(deps, state, bank) });
  if (gate && 'reply' in gate) return sayIt(gate.kind, gate.reply);
  if (gate && 'linkStep' in gate) {
    if (!(isLinking(state) && (await linkingReply(deps, state, raw, c.now, hooks)))) await sayIt('reply', bankRequiredHelp());
    return;
  }
  if (gate && gate.asOf) c.asOf = gate.asOf;
  // "Pay with Stash" (owner request, 24 Nov 2026; PAY_WITH_STASH_ENABLED=1 only, else false before reading anything): the ready message from
  // a pay page. Read by rules, before any flow or rule can take its words: it starts a send (brain/payLinkTurn.ts, then sendMoneyTurn).
  if (await payLinkTurn(state, raw, { deps, userId: c.userId, now: c.now, linking: isLinking(state), say: sayIt, sayPayeeDetails: (kind, text, o) => sayLocked(c, 'payee_details', kind, text, o), offer: (command) => { c.offerNext = command; } })) return;
  // Task 11.2 (SPLIT_ENABLED=1 only; unset, payeeTurn returns false before reading anything): the person's own bank details and pay
  // link are read here by rules alone, in their own step, BEFORE the foreign-money check, linking, undo, splits, memory, the flows and
  // parseRules, so no rule can read their digits as a spend and they never reach a model. While the payee flow is open (or its question
  // waits) every message that could hold a bank detail ends here.
  // Owner question 1 (SEND_MONEY_ENABLED=1 only; unset, sendMoneyTurn returns false before reading anything): "send £20 to Jay" and its
  // flow. Before payeeTurn, so a payee's sort code and account number are never read as the person's own details, a spend, or sent to a
  // model; Stash only sets the payment up and the person approves it at their bank (brain/sendMoneyTurn.ts).
  // (Transport D2: an inline bare answer to a closed question, or to an older message while a flow is open, was answered at the top.)
  // SEND_LATER_ENABLED=1 only: "scheduled payments" lists what is booked (payees and amounts: a locked topic in private mode).
  // Fix round 2 (N3): a send-money or payee-details question is closed by ANY message Stash sent after it (a reminder, a nudge, an urgent
  // note, a reply). A bare answer ("yes", "ok", "1", "no", "cancel") then gets one line and nothing is set up; any other text at the
  // read-back is read fresh, as a new message. (Details typed at the details question are still read: they are no bare answer.)
  if (raw && (state.flow?.type === 'send_money' || state.flow?.type === 'payee') && otherSentSinceAsked(c)) {
    const kind = state.flow.type;
    const closesAnswer = bareAnswer(raw) || /^(?:cancel|stop it|never ?mind|nevermind|forget it)$/.test(normaliseText(raw).replace(/[.!]+$/, '').trim());
    if (closesAnswer || state.flow.awaiting === 'confirm') {
      state.flow = undefined;
      if (closesAnswer) return sayIt('reply', kind === 'send_money' ? interruptCopy.SENT_SINCE_SEND : interruptCopy.SENT_SINCE_PAYEE);
      // Fix round 3 (H2): "yes send £20 to jay" at the closed read-back: the yes answers nothing (it closed); the rest is read fresh, so
      // "send £20 to jay" is a new send (its own read-back), never a spend labelled "YES SEND".
      const lead = splitLeadingReply(raw);
      if (lead) raw = lead.rest;
    }
  }
  // Say it how you like (owner, 20 Nov 2026; brain/actionWords.ts): the everyday wording of an action ("can you send jay 20 quid please",
  // "ask Jay for £20", "me and Jay split £60", "top up holiday by 20", "remove that spend") is rewritten, word for word from what they
  // typed, into the one sentence that action reads, before any handler reads the text. Rules only, no model; a rewrite is kept only when
  // that action's own reader takes it, and each action keeps its read-back, yes and bank approval. Not while linking a bank (its own
  // step reads every message) and never for a photo's words.
  // A group link however you say it (owner, 2 Dec 2026; brain/groupLoose.ts): "football link, fiver a man" was logged as "£5 on man",
  // "make a group link, £70 total between 14" made a £70 each link, and "group link for football" then "a fiver" got a menu. The pieces
  // of a group link are read wherever they sit (the amount, each or the whole cost, the head count, what for), with the answer to
  // Stash's own question and what was said in the messages just before; what they add up to is one plain sentence the request step
  // takes, with its own limits. Rules only. What the stricter reader already takes is left to it. Null, and the text is read as before.
  if (raw && !c.images && !c.rewritten && !isLinking(state) && groupRequestsOn() && !state.profile.paused && lettable(state.flow)) {
    const asked = c.groupAsk && recent(c.groupAsk.at, c.now, SEND_ASK_MS) ? c.groupAsk : undefined;
    const currency = currencyOf(state);
    const list = parseGroupList(raw, currency, state.profile.name) ?? groupListFollowUp(raw, state.inbox ?? [], c.now, currency, state.profile.name);
    const loose = list ? null : looseGroup(raw, state, currency, { now: c.now, ...(asked ? { asked } : {}), strict: parseGroupAsk(raw, currency) });
    if (loose?.kind === 'dropped') return sayIt('reply', GROUP_ASK_DROPPED);
    const again = (r: NonNullable<UserState['requests']>[number]) => sayLocked(c, 'payee_details', 'reply', groupSameLink(r, requestLinkFor(deps.baseUrl ?? '', r.token), (r.payers ?? []).length));
    const same = loose?.kind === 'resend' ? (state.requests ?? []).find((r) => r.token === loose.token) : undefined;
    if (same) return again(same);
    // (A sentence the conversation memory wrote that would only make the live link a second time: that link, not a twin.)
    const twin = c.carried?.kind === 'group' && raw === c.carried.sentence ? liveGroupTwin(state, raw, c.raw0 ?? raw, currency, c.now) : undefined;
    if (twin) return again(twin);
    if (loose?.kind === 'sentence') {
      let sentence = loose.sentence;
      // No amount in the text or the messages just before: the conversation memory may hold it ("the pitch came to seventy quid").
      if (loose.open && !asked) {
        const carried = await carryRead(c, raw);
        const live = carried?.kind === 'group' ? liveGroupTwin(state, carried.sentence, raw, currency, c.now) : undefined;
        if (live) return again(live);
        if (carried?.kind === 'group') { sentence = carried.sentence; c.carried = carried; }
      }
      if (await requestTurn(state, sentence, { deps, now: c.now, linking: false, say: sayIt, sayDetails: (kind, text) => sayLocked(c, 'payee_details', kind, text), ...(asked ? { groupAsked: true } : {}) })) return;
    }
  }
  c.groupAsk = undefined;
  /** Money talk: a second send typed in the same text ("… and £30 to mum"), said back at the end of the first one's read-back. */
  let sendThen: string | undefined;
  /** "send jay 20 and tell me my balance": the balance, said in front of the send's read-back. */
  let balanceNote: string | undefined;
  if (raw && !c.images && !c.rewritten && !isLinking(state)) {
    const sendAsk = c.sendAsk && recent(c.sendAsk.at, c.now, SEND_ASK_MS) ? c.sendAsk : undefined;
    c.sendAsk = undefined;
    const lone = sendAsk?.name && isLoneAmount(raw) ? parseBareAmount(raw) ?? amountWords(normaliseText(raw)) : null;
    // Fast transfer (owner, 20 Nov 2026): "send £30" got "Who do you want to send £30 to?": the very next message, a name alone, is who.
    const who = sendAsk?.amountMinor && !sendAsk.name ? loneName(raw) : null;
    // Send it however you say it (owner, 2 Dec 2026; brain/sendLoose.ts): "hey can you send this guy £20 Juniad dikko 12-21-11 12345678"
    // got "Who do you want to send £20 to?" with the name and details thrown away. The pieces of a send are read wherever they sit in
    // the text; what they add up to goes to the send step below (its limits, read-back and YES), before any rewrite here can drop the
    // details. `pasted`: someone's details just pasted alone ("Junaid Dikko 12-21-11 12345678"), so "send him £20" next is to them.
    const looseOn = sendMoneyOn() && !state.profile.paused;
    // "send jay 20 and tell me my balance" (it got 'To pay Jay, say "send £20 to Jay"'): the send is read; the balance goes in front.
    const tail = looseOn && lettable(state.flow) && balanceOn() && !privateModeOn(state) ? /^(.+?),? (?:and|then|and then|&|also|plus)(?: also| then)? (?:(?:can|could) (?:you|u) |please |pls )?((?:tell me|show me|whats|what's|what is|check|let me know|how much)\b.{2,60})$/i.exec(raw.trim()) : null;
    if (tail && accountsAsk(normaliseText(tail[2]).replace(/^(?:tell me|show me|check|let me know)\s+/, '').replace(/[?.!]+$/, '')) && readSendAny(tail[1], state, payeeBook(state, deps, c.userId))) {
      balanceNote = balanceLine(state, c.now) ?? undefined;
      if (balanceNote) raw = tail[1];
    }
    const pasted = looseOn && state.flow?.type === 'payee' && (state.flow.awaiting === 'confirm' || state.flow.awaiting === 'details') && state.flow.draft?.kind === 'gb_bank' && state.flow.draft.source === 'typed' ? state.flow.draft : null;
    const book = looseOn && (lettable(state.flow) || pasted) ? payeeBook(state, deps, c.userId) : undefined;
    // (SEND_LATER_ENABLED=1: "… tomorrow at 9" is read off first, as the send step does; the text itself goes to that step as typed.)
    const whenLoose = book && sendLaterOn() ? readWhen(raw, c.now, timeZoneFor(state.profile), (rest) => !!readLooseSend(rest, state, book, sendAsk)) : null;
    const loose = book ? readLooseSend(whenLoose && typeof whenLoose === 'object' ? whenLoose.rest : raw, state, book, sendAsk) : null;
    const looseDetails = !!loose && loose.kind !== 'ask_who' && !!(loose.sortCode || loose.accountNumber);
    const askedWho = sendAsk?.amountMinor && !sendAsk.name ? sendAsk : undefined;
    const bare = normaliseText(raw).replace(/[.!]+$/, '').trim();
    let sendRead = false;
    if (sendAsk && lone) raw = `send ${formatExact(lone)} to ${sendAsk.name}${heldSendDetails(deps, c.userId, sendAsk.held)}`;
    else if (askedWho && who) raw = `send ${formatExact(askedWho.amountMinor!)} to ${who}`;
    else if (pasted && (loose?.kind === 'ask_who' || pastedAmount(raw) !== null)) {
      // The details pasted just before are who "him", "this guy", "this account" means. Nothing of them was saved; the send step reads
      // them back and asks for the YES.
      const amount = formatExact(loose?.kind === 'ask_who' ? loose.amountMinor : pastedAmount(raw)!);
      const numbers = `${pasted.sortCode.slice(0, 2)}-${pasted.sortCode.slice(2, 4)}-${pasted.sortCode.slice(4, 6)} ${pasted.accountNumber}`;
      const named = pasted.accountName ? `send ${amount} to ${pasted.accountName} ${numbers}` : '';
      // (Live iMessage test, 2 Dec 2026: they were for this send, so "Put it on your split pages?" is over, never set aside to come back.)
      state.flow = undefined;
      c.noShelf = true;
      raw = named && readSendAny(named, state, book)?.pieces?.accountNumber === pasted.accountNumber ? named : `send ${amount} to ${numbers}`;
      sendRead = true;
    } else if (sendAsk && !sendAsk.name && loose && (loose.kind === 'send' || loose.kind === 'nameless') && (askedWho ? loose.amountMinor === askedWho.amountMinor : looseDetails)) {
      // The answer to "Who do you want to send £20 to?" (or "… and how much?"): a name with their details, or the details alone.
      if (looseDetails) scrubInbox(state, raw);
      raw = looseSentence(loose, formatExact(loose.amountMinor));
      sendRead = true;
    } else if (askedWho && !askedWho.again && /^(?:yes|y|yeah|yea|yep|yup|yh|ok|okay|sure|go ahead|go on|send it|do it|please|yes please)$/.test(bare)) {
      // "yes" names nobody (it was read as a payee called "Yes"): asked once more, plainly.
      state.sendAsk = { ...askedWho, at: nowIso(c), again: true };
      return sayIt('question', sendCopy.whoAgain(formatExact(askedWho.amountMinor!)));
    } else if (askedWho && /^(?:no|n|nope|nah|no thanks|cancel|cancel it|cancel that|never ?mind|nevermind|forget it|leave it|no one|nobody|stop)$/.test(bare)) {
      return sayIt('reply', sendCopy.CANCELLED);
    } else if (loose && looseDetails && (loose.kind === 'send' || loose.kind === 'nameless') && lettable(state.flow)) {
      // A whole send with its details in the same text: straight to the send step, as typed.
      sendRead = true;
    } else if (loose?.kind === 'ask_amount' && lettable(state.flow)) {
      // "pay Junaid Dikko 12-21-11 12345678": who and where are known; how much is asked, the details kept sealed for the answer.
      if (!canSend(state, deps)) return noPayBank(c);
      scrubInbox(state, raw);
      const held = holdSendDetails(deps, c.userId, { ...(loose.sortCode ? { sortCode: loose.sortCode } : {}), ...(loose.accountNumber ? { accountNumber: loose.accountNumber } : {}), ...(loose.holderName ? { holderName: loose.holderName } : {}) });
      state.sendAsk = { name: loose.name, at: nowIso(c), ...(held ? { held } : {}) };
      return sayLocked(c, 'payee_details', 'question', actionCopy.sendHowMuch(loose.name));
    }
    if (sendRead || (sendAsk && lone) || (askedWho && who)) { /* read: the send step below takes it */ } else {
      // Money talk (owner, 1 Dec 2026; brain/moneyTalk.ts): a send that is not yet whole ("pay jay", "send money", "send him another 10",
      // "send jay the same again", "jay 20" for someone saved): the missing piece is asked for, or the text is read as the one sentence
      // the send step takes. Nothing is set up here: the send step's limits, read-back and YES all follow.
      const opener = sendMoneyOn() && lettable(state.flow) && !state.profile.paused ? readSendOpener(raw, state, payeeBook(state, deps, c.userId), sendAsk) : null;
      if (opener && opener.kind !== 'send') {
        if (!canSend(state, deps)) return noPayBank(c);
        if (opener.kind === 'ask_both') { state.sendAsk = { name: '', at: nowIso(c) }; return sayIt('question', sendCopy.WHO_AND_HOW_MUCH); }
        if (opener.kind === 'ask_who') { state.sendAsk = { name: '', amountMinor: opener.amountMinor, at: nowIso(c) }; return sayIt('question', actionCopy.sendWho(formatExact(opener.amountMinor))); }
        state.sendAsk = { name: opener.name, at: nowIso(c) };
        const hand = opener.exact && balanceOn() && !privateModeOn(state) ? moneyOnHand(state) : null;
        return sayIt('question', opener.exact ? sendCopy.howMuchExact(opener.name, hand ? formatExact(hand.total) : undefined)
          : opener.last ? sendCopy.howMuchLast(opener.name, formatExact(opener.last)) : actionCopy.sendHowMuch(opener.name));
      }
      if (opener) { raw = `${opener.sentence}${sendAsk?.held && sendAsk.name && opener.sentence.endsWith(` to ${sendAsk.name}`) ? heldSendDetails(deps, c.userId, sendAsk.held) : ''}`; sendThen = opener.then; }
      // Send it however you say it: a whole send only the piece-by-piece reader takes ("send my mate jay £20") is left as typed for the
      // send step below, never rewritten here into something else.
      const looseSend = !opener && loose?.kind === 'send' && lettable(state.flow);
      // "send this guy 20", "can you pay this person 30 for me": an amount and someone pointed at, not named. Read before the everyday
      // wordings below, which would only say how to word a send.
      const looseWho = !opener && loose?.kind === 'ask_who' && lettable(state.flow);
      const plain = opener || looseSend || looseWho ? null : readActionWords(raw, { state, now: c.now, today: toLocalIsoDay(c.now, timeZoneFor(state.profile)) });
      if (looseWho) {
        if (!canSend(state, deps)) return noPayBank(c);
        state.sendAsk = { name: '', amountMinor: loose!.amountMinor, at: nowIso(c) };
        return sayIt('question', actionCopy.sendWho(formatExact(loose!.amountMinor)));
      }
      if (plain?.kind === 'send_ask' && plain.name) {
        if (!canSend(state, deps)) return noPayBank(c);
        state.sendAsk = { name: plain.name, at: nowIso(c) };
        return sayIt('question', actionCopy.sendHowMuch(plain.name));
      }
      // Fast transfer (owner, 20 Nov 2026): "add a payee" saves one now (brain/sendMoneyTurn.ts saveCommandTurn), read as typed below.
      if (plain?.kind === 'payee_add' && !sendMoneyOn()) return sayIt('reply', actionCopy.payeeAddLine());
      if (plain?.kind === 'budget') {
        const snapNow = refresh(state, c.now);
        const offered = planOfferFitsBudgetAsk(state, snapNow, c.now) ? withPlanOffer(state, actionCopy.BUDGET_FIXED, c.now) : undefined;
        return offered ? sayIt('question', offered) : sayIt('reply', `${actionCopy.BUDGET_FIXED} ${actionCopy.budgetGoalLine()}`);
      }
      if (plain && plain.kind !== 'payee_add') raw = plain.sentence;
    }
  }
  if (!isLinking(state) && await scheduledListTurn(deps, state, raw, c.now, (kind, text) => sayLocked(c, 'payee_details', kind, text))) return;
  // Open wordings (20 Nov 2026; SPLIT_ENABLED=1 only, brain/remindTurn.ts): "remind Jay to pay me", "nudge Jay", "chase Jay for the money":
  // what Jay still owes and one message to forward with Jay's own link. Stash never messages Jay; nothing is saved. Before the send step,
  // so "send Jay a reminder" is never read as a payment to Jay, and never while a flow is open.
  if (await remindTurn(state, raw, { deps, now: c.now, linking: isLinking(state), say: sayIt, sayDetails: (kind, text) => sayLocked(c, 'payee_details', kind, text) })) return;
  // Merge M3 (MR1a finding 1): a yes or no that ended the send read-back hands on only the rest of the text, read with nothing open under
  // it able to take it (answerRest, parked): the leading yes or no answered the read-back, never an older open question.
  let restOnly: string | undefined;
  // Intent push (20 Nov 2026): "pay my credit card", "pay off my fernway card": their OWN card (never the can't-advise line).
  if (raw && !state.flow && !isLinking(state)) {
    const card = payOwnCard(state, raw);
    if (card) return sayIt('reply', ownAccountPay({ bank: card.bank, card: true, from: payFromBank(state, card.bank), ...(card.owed ? { owed: formatExact(card.owed) } : {}) }));
  }
  // Intent push (20 Nov 2026): "transfer £30 to jay", "can u pay jay the 20": read as the send it plainly is (never "say send £20 to Jay").
  if (raw && !state.flow && !isLinking(state)) { const asSend = payAskAsSend(raw, state.goals.map((g) => g.name)); if (asSend && !readSendAny(raw, state)) raw = asSend; }
  // Fast transfer (owner, 20 Nov 2026): "send £30", "transfer 30 quid please": an amount and no one named. Who to, in one question.
  if (raw && !state.flow && !isLinking(state)) {
    const amountOnly = sendAmountOnly(raw);
    if (amountOnly !== null) {
      if (!canSend(state, deps)) return noPayBank(c);
      state.sendAsk = { name: '', amountMinor: amountOnly, at: nowIso(c) };
      return sayIt('question', actionCopy.sendWho(formatExact(amountOnly)));
    }
  }
  // Money talk (owner, 1 Dec 2026): the next thing said after a balance ("is that up to date?", "refresh it", "and my savings?", "which
  // bank is that", "that's wrong") is answered about that balance, by rule (brain/balanceTurn.ts). Only while the balance is Stash's last
  // message and recent, with nothing open. "refresh it" reads the bank again first. A locked topic, as the balance is.
  if (raw && lettable(state.flow) && !isLinking(state) && !state.profile.paused && !c.images && balanceJustTold(state, c.now)) {
    const follow = balanceFollow(raw);
    const refreshed = follow?.kind === 'refresh' ? await freshBalances(c) : false;
    const told = follow ? balanceFollowReply(state, raw, { now: c.now, refreshed }) : null;
    if (told) { c.readOnly = true; return sayLocked(c, 'balance', 'reply', told.join('\n\n')); }
  }
  // Lunch Flow review, 2 Dec 2026: "is my balance up to date?" asked on its own: when the bank was last read and its newest payment.
  if (raw && lettable(state.flow) && !isLinking(state) && !state.profile.paused && !c.images) {
    const fresh = freshnessReply(state, raw, { now: c.now });
    if (fresh) { c.readOnly = true; return sayLocked(c, 'balance', 'reply', fresh); }
  }
  // Money talk: "do I have enough to send Jay £20", "how much will I have left if I send £200 to Jay": the balance and the send in one
  // answer, and a yes to it sets the send up (its read-back and YES follow, as for any send). With no balance to read it goes on as before.
  if (raw && lettable(state.flow) && !isLinking(state) && !state.profile.paused && !c.images && sendMoneyOn() && balanceOn()) {
    const enough = readEnoughToSend(raw, state);
    if (enough) {
      await freshBalances(c);
      const hand = moneyOnHand(state);
      if (hand) {
        const amount = formatExact(enough.amountMinor);
        const fits = hand.most >= enough.amountMinor;
        const offer = fits && canSend(state, deps) && !privateModeOn(state);
        if (offer) c.offerNext = `send ${amount} to ${enough.name}`;
        c.readOnly = true;
        const d = { amount, name: enough.name, have: formatExact(hand.total), left: formatExact(Math.max(0, hand.total - enough.amountMinor)), offer };
        const line = !fits ? sendCopy.enoughNo({ amount, name: enough.name, have: d.have, short: formatExact(enough.amountMinor - hand.most) })
          : enough.left ? sendCopy.leftAfter(d) : sendCopy.enoughYes(d);
        return sayLocked(c, 'balance', offer ? 'question' : 'reply', line);
      }
    }
  }
  // Money talk: "have I got enough for a £60 jacket" is "can I afford a £60 jacket" (it was logged as a £60 spend).
  if (raw && lettable(state.flow) && !isLinking(state)) { const afford = enoughAsAfford(raw); if (afford) raw = afford; }
  // (Money talk: "send £20 to jay and £30 to mum": the first one's read-back ends with how to send the second.)
  const sayFirst: Say = !sendThen ? sayIt : (kind, text, o) => {
    // (Only on the first one's own question, its read-back or its details question: a refusal says nothing about a next one.)
    if (!sendThen || kind !== 'question') { sendThen = undefined; return sayIt(kind, text, o); }
    const note = `\n${sendCopy.thenSend(sendThen)}`;
    sendThen = undefined;
    return sayIt(kind, `${text}${note}`, o?.threadMask ? { ...o, threadMask: { full: `${o.threadMask.full}${note}`, kept: `${o.threadMask.kept}${note}` } } : o);
  };
  const saySend: Say = !balanceNote ? sayFirst : (kind, text, o) => {
    const note = balanceNote;
    balanceNote = undefined;
    if (!note || kind !== 'question') return sayFirst(kind, text, o);
    return sayFirst(kind, `${note}\n\n${text}`, o?.threadMask ? { ...o, threadMask: { full: `${note}\n\n${o.threadMask.full}`, kept: `${note}\n\n${o.threadMask.kept}` } } : o);
  };
  if (await sendMoneyTurn(state, raw, { deps, userId: c.userId, now: c.now, linking: isLinking(state), say: saySend, sayPayeeDetails: (kind, text, o) => sayLocked(c, 'payee_details', kind, text, o), handOver: (rest) => { restOnly = rest; }, offer: (command) => { c.offerNext = command; }, ...(c.carried ? { carried: true } : {}) })) return;
  if (restOnly !== undefined) raw = restOnly;
  const payeeHeld = state.flow?.type === 'payee' ? state.flow : undefined;
  // Owner, 21 Nov 2026: sign-up's payment-profile step (brain/linking.ts signupPayeeAsk) is a payee flow of its own: read here as one, then
  // the sign-up moves on (afterSignupPayee: nothing while a name or read-back is asked; the first look once it is closed). A text about
  // something else lets the question go and is read as usual (below, as at the goal step); the first look follows its answer.
  if (raw && state.onboarding?.step === 'payee' && !state.profile.paused) {
    if (await payeeTurn(state, raw, { deps, userId: c.userId, now: c.now, linking: false, signup: true, say: sayIt, clear: (r) => clearRest(c, refresh(state, c.now))(r) })) {
      await afterSignupPayee(state, c.now, sayIt, deps);
      return;
    }
    dropSignupPayeeAsk(state, c.now);
  }
  if (await payeeTurn(state, raw, { deps, userId: c.userId, now: c.now, linking: isLinking(state), say: sayIt, clear: (r) => clearRest(c, refresh(state, c.now))(r), afterSave: () => takeWaiting(state, deps, c.now) })) return;
  // Owner request, 19 Nov 2026 (REQUESTS_ENABLED=1 with SPLIT_ENABLED=1 only; unset, requestTurn returns false before reading anything):
  // "request £20 from Jay", "show my pay QR", "my requests", "cancel my request". Rules only, after payeeTurn (so bank details typed in
  // the same breath are never read here) and before the spend rules (so "request £20" is never logged as a spend).
  if (await requestTurn(state, raw, { deps, now: c.now, linking: isLinking(state), say: sayIt, sayDetails: (kind, text) => sayLocked(c, 'payee_details', kind, text) })) return;
  // Merge M4 (MR2b N13): a payee step ("How do you want to be paid?", "What name is on that account?") let go by a text of its own says
  // its amount-free line (before a newer question): never dropped with no word, a half-entered sort code included.
  // (Owner, 21 Nov 2026: not sign-up's payment-profile question: the first look follows at once, so no let-go line is needed.)
  if (payeeHeld && state.flow !== payeeHeld && !c.splitLetGo && state.onboarding?.step !== 'payee') c.splitLetGo = payeeHeld;
  // CURRENCY_FOLLOWS_ACCOUNT (task 2.4): an amount typed in the other currency ('₦500,000' on a pound Stash, '£20' on a naira one)
  // is never logged, saved as a goal or shown back with the wrong sign. FAIL-SAFE: a sentence we cannot place logs nothing and
  // gets one short line. A bare number has no currency, so it uses the account's. A paused user is not written to (route() handles
  // that), so the line is not sent to them.
  const mine = currentCurrency();
  // Hardening C1 (MON-1, MON-13, MON-14): "4 quid 50", "£12 50", "3 pound fifty", "50p", "a fiver", "for 3.5" read as the pounds and pence
  // they are (moneyWords.ts). After send money and payee details, which read their own figures; pound accounts only.
  if (mine === 'GBP' && raw) raw = moneyWords(raw);
  // Fix round 3 (item 10): a comment before the spend ("i know i shouldn't but £40 on games") or a figure that was never spent beside the
  // one that was ("would've been £40 but got a discount, paid £30"): only the part that reports the spend is read (spendFocus.ts).
  // (Merge M4 read "yes but £40 on games" with a flow open under a yes / no set-up question as the spend alone. Merge M6, MR3a finding 5,
  // the decided rule: "yes but <anything>" to an open yes / no item is no clear reply: nothing is applied and nothing in it is logged;
  // route's takeBackTurn says the take-back line, "amount not changed" when it held an amount. So it is never focused here.)
  const yesBut = /^(?:yes|yeah|yea|yep|yup|ya|ok|okay|no|nope|nah)\b[\s,.!]*but\b/i.test(raw.trim());
  if (raw && !state.flow && !isLinking(state)) {
    const focused = focusSpend(raw);
    const heldQ = focused && yesBut ? openQuestion(state, c.now) : undefined;
    // (Merge M3, MR1b F6: with a question open, a would-be figure beside the spent one is focused by route's spendsWithOpenItem, which
    // keeps the question for last; focused here, the bare "£18" left would read as that question's answer.)
    const later = !!focused && figures(raw) >= 2 && figures(focused) === 1 && !!openQuestion(state, c.now);
    if (!later && !(heldQ && heldQ.status === 'asked' && YES_NO_KINDS.has(heldQ.kind))) raw = focused ?? raw;
  }
  // Fix round 3 (item 10): "☕️ £3.20": an emoji alone beside the amount names the thing bought.
  if (raw) raw = emojiThing(raw);
  // Hardening C1 (rig T5): "spent -£5 on lunch" was logged as £5. A negative amount beside a spend word is never logged.
  if (raw && negativeAmount(raw) && /\b(?:spent|spend|paid|bought|cost|log|add)\b/i.test(raw)) return sayIt('reply', notSpendCopy.negativeLine());
  // Merge M3 (Part 3, decided): "spent £5 on no", "paid £5 on yes": a reply word is never the thing bought, and an unlabelled £5 is not logged
  // from it. Nothing is logged; one line asks what it was on. ("£5 on no", no spend verb, keeps the menu, XR4-6.)
  { const m = raw ? /^(?:i\s+)?(?:just\s+)?(?:spent|paid)\s+(£\d[\d,]*(?:\.\d{1,2})?)\s+on\s+(?:no|nah|nope|yes|yeah|yep|ok|okay)[\s.!]*$/i.exec(raw.trim()) : null;
    // (Merge M4, MR2b N14 a: with a split, goal or undo question open too: never an unlabelled "£5 CASH SPEND".)
    if (m) return sayIt('reply', notSpendCopy.replyWordThing(m[1])); }
  const foreign = state.profile.paused ? null : foreignMoney(raw, mine);
  if (foreign) return sayIt('reply', afford.currencyMismatch({ typed: foreign.currency, mine, amount: foreign.pence }));
  // Hardening C1 (live 8.3): euros (a currency no account uses) were not seen at all, and the text fell to a menu.
  const euros = state.profile.paused ? null : otherCurrency(raw);
  // Fix round 3 (item 10): "paid $25 for gas" on a pound or naira account is read as euros are today: one line, nothing logged.
  const dollars = mine !== 'USD' && !state.profile.paused ? /(?:\$\s?\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:dollars?|usd)\b)/i.exec(raw)?.[0] : undefined;
  if (dollars && (/\b(?:spent|spend|paid|bought|cost|log|add)\b/i.test(raw) || FOREIGN_ON.test(raw))) return sayIt('reply', notSpendCopy.otherCurrency(dollars.trim(), mine === 'NGN' ? 'naira' : 'pounds'));
  if (euros && (/\b(?:spent|spend|paid|bought|cost|log|add)\b/i.test(raw) || FOREIGN_ON.test(raw))) return sayIt('reply', notSpendCopy.otherCurrency(euros, mine === 'NGN' ? 'naira' : mine === 'GBP' ? 'pounds' : 'dollars'));
  // Task 10.3: a picture with no words while signing up is not read (one line); with words, linking reads the words as before.
  if (!raw && isLinking(state)) return receiptsOn() ? sayIt('reply', receiptCopy.PHOTO_DURING_SIGNUP_LINE) : undefined;
  if (!raw && !c.images) return;
  if (isLinking(state)) {
    const sentBefore = c.sent.length;
    const used = await linkingReply(deps, state, raw, c.now, hooks);
    if (!used) {
      await route(c, raw);
      // (Owner, 21 Nov 2026: the payment-profile question was let go above; sign-up carries on with the first look.)
      if (state.onboarding?.step === 'payee' && state.flow?.type !== 'payee') await afterSignupPayee(state, c.now, sayIt, deps);
      // Hardening C9 (UX-3): a text that was not a goal, at the sign-up goal question, was answered as itself; the goal question is
      // offered again in one line, unless that answer asked something or opened something of its own.
      const asked = c.sent.slice(sentBefore).some((m) => m.kind === 'question' || asksSomething(m.text));
      // CORE_THREE_ENABLED=1 (owner decision, 23 Nov 2026): never offered again. Someone still at the goal question from before the switch
      // went on finishes sign-up the core way instead, when the turn has room for one more message (brain/linking.ts coreGoalLetGo).
      if (state.onboarding?.step === 'goal' && !state.flow && !asked && !state.profile.paused) {
        if (coreThreeOn()) await coreGoalLetGo(deps, state, c.now, sayIt, c.sent.length <= 1);
        else await say(c, 'question', linkingCopy.goalStill());
      }
    }
  } else if (restOnly !== undefined) {
    await answerRest(c, raw, refresh(state, c.now));
  } else if (!(await coreReminderAnswer(state, raw, sayIt)) && !(await reminderToggle(state, raw, sayIt)) && !(await relinkRequest(c, raw))) {
    await route(c, raw);
  }
  // Merge M2 (polish fix5 left-over, principle 4): a split read-back let go by a message of its own ("spent £7 on lunch" while "Shall I
  // save it?" waited) is never let go in silence: its one line, after that message's reply, as other flows do. Not when the turn opened
  // another split or said nothing else (no reply to follow).
  // (Merge M3, MR1b F1: the same for the "did you mean" menu, the bank-duplicate question, the undo question and the leftover offer.)
  if (c.splitLetGo && !c.splitLetGoSaid && state.flow?.type !== c.splitLetGo.type && c.sent.length > 0) { const line = letGoAfterReply(c.splitLetGo, c); if (line) await say(c, 'reply', line); }
  if (c.redoHeld) {
    // Terra round 4 (H7): the correction ask set aside for this message: asked again now, unless this turn asked something newer, opened
    // a flow, or took the spend away or changed it (then there is nothing left to ask).
    const held = c.redoHeld;
    c.redoHeld = undefined;
    const item = held.item;
    const txn = item.kind === 'amount' && item.txnId ? state.txns.find((x) => x.id === item.txnId) : undefined;
    const asked = c.sent.some((m) => m.kind === 'question' || asksSomething(m.text));
    if (item.kind === 'amount' && item.to !== undefined && txn && -txn.amount === item.from && !state.flow && !asked && c.sent.length > 0) {
      state.flow = { ...held, at: nowIso(c) };
      c.flowAsked = true;
      await say(c, 'question', copy.whichOneTo({ amount: item.from as Pence, label: itemLabel(c, txn), to: item.to as Pence }));
    }
  }
  if (c.forgetLetGo) {
    c.forgetLetGo = undefined;
    // (Not after a reply that asked something: that question stays the last thing said.)
    const asked = c.sent.some((m) => m.kind === 'question' || asksSomething(m.text));
    if (c.sent.length > 0 && !asked && !forgetAllWaiting(state) && !c.sent.some((m) => /forgotten|left everything as it is/.test(m.text))) await say(c, 'reply', FORGET_ALL_LET_GO);
  }
  if (c.pickLetGo) {
    c.pickLetGo = undefined;
    const asked = c.sent.some((m) => m.kind === 'question' || asksSomething(m.text));
    if (!state.goalAsk && c.sent.length > 0 && !asked && !c.sent.some((m) => m.text === goalCancelCopy.goalKept())) await say(c, 'reply', goalCancelCopy.goalKept());
  }
  if (c.butAsk) {
    const q = state.questions.find((x) => x.id === c.butAsk);
    c.butAsk = undefined;
    // (Merge M4, MR2a finding 6: also with a flow open under it: the set-up question was the last thing asked, so it is asked again last.)
    if (q && q.status === 'asked' && !c.sent.some((m) => m.kind === 'question' || asksSomething(m.text))) {
      q.askedAt = nowIso(c);
      await sayLocked(c, 'question', 'question', copy.question(q, 0, 0));
    }
  }
  // Merge M7 (T4, MR4a finding 10): a set-up question asked BEFORE a yes / no item (the undo question, a split's read-back…) and gone quiet
  // under it (no longer open to a bare reply) comes back once that item is done or let go: asked again last, never left asked and unseen.
  // Not when this turn asked or opened something else (that is the last question now), and only when this text was the reply to that
  // item (a yes or no, however said, or a way out): a message of its own that let it go is answered as itself.
  if (c.flowAtStart && yesNoOpen(c.flowAtStart) && !state.flow && (readReply(raw).lead !== null || wayOutWord(raw)) && !state.goalAsk && !(knowledgeOn() && forgetAllWaiting(state)) && c.sent.length > 0
    && !c.sent.some((m) => m.kind === 'question' || asksSomething(m.text))) {
    const older = state.questions.find((q) => q.status === 'asked' && q.kind !== 'basket' && q.askedAt !== undefined && q.askedAt < (c.flowAtStart?.at ?? ''));
    if (older && !openQuestion(state, c.now)) {
      older.askedAt = nowIso(c);
      await sayLocked(c, 'question', 'question', copy.question(older, 0, 0));
    }
  }
  if (state.onboarding?.step === 'goal_flow' && !state.flow) await continueAfterGoal(deps, state, c.now, sayIt);
}

/**
 * Intent push (20 Nov 2026): no bank that can pay yet. With more banks allowed (MULTI_BANK_ENABLED), one plain line offering the link
 * (a yes sends it, brain/offer.ts); otherwise the plain line as before.
 */
function noPayBank(c: Ctx): Promise<void> {
  const st = c.state;
  // 3 Dec 2026: the next link could not pay either (UK on Fena): said plainly, no link offered (it would loop).
  if (!nextLinkCanPay(st.profile.phone)) return say(c, 'reply', SEND_NOT_YET);
  if (!multiBankOn() || (st.onboarding && st.onboarding.step !== 'done')) return say(c, 'reply', NEEDS_BANK);
  c.offerNext = 'add a bank';
  return say(c, 'question', banksOf(st).length > 0 ? NEEDS_PAY_BANK : NEEDS_BANK_LINK);
}

/** Their bank link has ended and they ask for the link again ("link", "reconnect"): it is sent, and the unprompted text is no longer owed. */
// Production readiness (R1-4): the everyday ways to ask for it too, while a bank needs linking again: "send me a new link", "resend the
// link", "reconnect my bank", "my bank isnt connecting", "my bank link expired". A short text with a link or connect word and a bank, new,
// again or send word; never one that says not to, holds a figure, or is a crisis (that reply runs first, routeAll).
const RELINK_ASK = /^(?:link|re-?link|reconnect|new link|send (?:it|the link) again|resend|again)$/;
const RELINK_WORD = /\b(?:re-?link\w*|re-?connect\w*|link|links|linking|linked|connect\w*|connection)\b/;
const RELINK_WITH = /\b(?:bank|banks|again|new|send|resend|re-?send|expired?|expiring|broken|broke|working|stopped|fix|another|account|accounts)\b/;
const RELINK_NOT = /\b(?:don'?t|dont|do not|no need|never|stop|unlink|disconnect|remove|delete|cancel)\b/;
function relinkWords(state: UserState, raw: string): boolean {
  const t = normaliseText(raw).replace(/[.!?]+$/, '').trim();
  if (RELINK_ASK.test(t)) return true;
  return t.split(' ').length <= 12 && !/\d/.test(t) && RELINK_WORD.test(t) && RELINK_WITH.test(t) && !RELINK_NOT.test(t) && !crisisReply(state, raw);
}
async function relinkRequest(c: Ctx, raw: string): Promise<boolean> {
  if (!relinkWords(c.state, raw)) return false;
  adoptEarlyLink(c.state, c.now); // linked before live sync existed: this is their way to it
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): the first broken bank of several. Unset: state.bank, as before.
  const bank = multiBankOn() ? banksOf(c.state).find((b) => b.status === 'needs_relink' && b.relinkToken) : c.state.bank;
  if (!bank || bank.status !== 'needs_relink' || !bank.relinkToken) return false;
  bank.relinkOwed = false;
  bank.relinkSentAt = c.now.toISOString();
  await say(c, 'link', multiBankOn() ? relinkMessage(c.deps, c.state, bank) : relinkMessage(c.deps, c.state));
  return true;
}

/**
 * "What did I spend today": a user with a real bank gets the bank read again first (not more often than
 * ON_DEMAND_MIN_MINUTES), so the figure is current. The new payments land quietly: the reply carries the figure.
 */
async function currentSnapshot(c: Ctx, snap: Snapshot): Promise<Snapshot> {
  if (!c.state.bank) return snap;
  // The bank may be slow or down: wait only ON_DEMAND_WAIT_MS, then answer from what Stash already has. A slow sync carries on
  // by itself (it is bounded too) and its payments are there for the next question.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ON_DEMAND_WAIT_MS); });
  const read = syncBank(c.deps, c.userId, c.now, { reason: 'on_demand', silent: true }).catch(() => null);
  try {
    const out = await Promise.race([read, slow]);
    const fresh = out && out.status === 'ok' ? refresh(c.state, c.now) : snap;
    noteStaleBank(c);
    return fresh;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Money talk (owner, 1 Dec 2026): nothing is open that a send's opening words could be the answer to. Nothing at all, or the question
 * about the person's OWN pay-back details at its first step ("Send your sort code…", asked at sign-up): a text like "send money" or
 * "pay jay" is plainly not their details, so it is read as what it says and that question is let go as any other text lets it go.
 */
function lettable(flow: FlowState | undefined): boolean {
  return !flow || (flow.type === 'payee' && flow.awaiting === 'choice');
}

/**
 * Money talk (owner, 1 Dec 2026): a balance answer reads the bank again first, so "how much do I have" is what the bank says NOW, not
 * this morning's figure. Never more often than ON_DEMAND_MIN_MINUTES (bank/sync.ts), waiting only ON_DEMAND_WAIT_MS: a slow or broken
 * bank is answered from what Stash already has, with its own "as of" time. True when the bank was read just now.
 */
async function freshBalances(c: Ctx): Promise<boolean> {
  if (banksOf(c.state).length === 0) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ON_DEMAND_WAIT_MS); });
  const read = syncBank(c.deps, c.userId, c.now, { reason: 'on_demand', silent: true }).catch(() => null);
  try {
    const out = await Promise.race([read, slow]);
    return !!out && out.status === 'ok';
  } finally {
    clearTimeout(timer);
  }
}

/** Production readiness (R6-3): how old the bank's figures may be before an answer says so. */
const STALE_BANK_MS = 36 * 3_600_000;
/** ...and how long after saying it the line is left off ("not on every message within the hour"). */
const STALE_BANK_QUIET_MS = 3_600_000;

/**
 * Production readiness (R6-3): an answer from bank data that could not be read lately says so, in one line, with the next step. A bank
 * that needs linking again, or whose last good read is older than STALE_BANK_MS. Not in the grace period (BANK_REQUIRED=1 says its own
 * "as of" line), and not again within STALE_BANK_QUIET_MS of the last time.
 */
function noteStaleBank(c: Ctx): void {
  if (c.asOf) return;
  const banks = banksOf(c.state);
  if (banks.length === 0) return;
  const nowMs = c.now.getTime();
  const relink = banks.some((b) => b.status === 'needs_relink');
  const lastAt = banks.map((b) => (b.lastSyncAt ? Date.parse(b.lastSyncAt) : NaN)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  // (A bank with no read time at all is left alone unless it needs linking again: nothing shows it is old.)
  const old = lastAt !== undefined && nowMs - lastAt > STALE_BANK_MS;
  if (!relink && !old) return;
  if (c.state.outbox.some((m) => m.text.includes(copy.STALE_BANK_MARK) && nowMs - Date.parse(m.at) < STALE_BANK_QUIET_MS)) return;
  const today = toLocalIsoDay(c.now, c.state.profile.tz);
  const since = lastAt === undefined ? null : asOfDay(toLocalIsoDay(new Date(lastAt), c.state.profile.tz), today);
  c.staleBank = copy.staleBank({ since, relink });
  c.figures = true;
}

/**
 * Review fix 1 (finding 5): a memory reply. Notes ("remember that my salary from ACME lands in my Monzo") can touch any locked topic, so
 * in private mode a reply that lists them ("what do you remember", the "forget everything" ask naming what goes) goes behind the
 * verify link like the topics themselves (FAIL-SAFE: 'unclassified'; the ask stays a question they can answer here). Anyone else, and
 * any other memory reply: exactly say().
 */
function sayMemory(c: Ctx, raw: string, text: string): Promise<void> {
  const notes = (c.state.memories ?? []).some((m) => m.kind === 'note' && m.status === 'active');
  if (notes && privateModeOn(c.state)) {
    if (asksWhatIRemember(raw)) return sayLocked(c, 'unclassified', 'reply', text);
    // (Reply edges, 19 Nov: the ask goes out masked in its own words, ending "Reply yes to forget all of it.", so the exact yes can answer
    // it. It used to go as the payment-question line, which the forget step never saw as the ask: "forget everything" could not finish.)
    if (isForgetEverything(raw) && text.trim().endsWith(FORGET_ALL_ASK_END)) {
      c.lockedLine = (url) => privateForgetAsk(url, FORGET_ALL_ASK_END);
      return sayLocked(c, 'question', 'reply', text);
    }
    if (isForgetEverything(raw)) return sayLocked(c, 'question', 'reply', text);
  }
  return say(c, 'reply', text);
}

/**
 * Review fix 4 (H6): where the asking part of a message starts: the first sentence that ends in "?", when something is said before it
 * ("Split saved: … to Jay. How should people pay you back? Send a pay link…" -> the start of "How should…"). 0: the message is all
 * question (or no "?" in it). Numbered options after the question stay with it.
 */
function questionStart(text: string): number {
  const re = /(^|[.!]\s+|\n+)([^.!?\n]*\?)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const at = m.index + m[1].length;
    return at > 0 && text.slice(0, at).trim().length > 0 ? at : 0;
  }
  return 0;
}

/** Security S4.4: say a reply that is a locked topic (lock/privateMode.ts LOCKED_TOPICS). Exactly say() for anyone not in private mode. */
function sayLocked(c: Ctx, topic: ReplyLock, kind: OutboundKind, text: string, o?: Pick<SendOptions, 'threadMask'>): Promise<void> {
  c.locked = topic;
  return say(c, kind, text, o);
}

/**
 * Security S4.4 FAIL-SAFE: a model reply for a person in private mode must come from a context with the locked figures left out
 * (context.ts buildChatContext sets ai.privateMode). One that did not cannot be classified, so it goes behind the link.
 */
function modelLock(c: Ctx, ctx: ReturnType<typeof buildChatContext>): void {
  if (privateModeOn(c.state) && ctx.ai?.privateMode !== true) c.locked = 'unclassified';
}

/** Merge M4 (MR2b N7): the let-go lines waiting for the end of the turn, said now because a newer question is about to be asked. */
// ---- Conversation memory (owner, 2 Dec 2026; brain/carryOn.ts) ------------------------------------------------------------------------

/** Thrown out of a turn that had said nothing yet: route this sentence in the text's place (handleInbound catches it; nothing else does). */
class CarryRetry extends Error {
  constructor(readonly carried: Carried) { super('carry-on'); }
}

const sameText = (a: string, b: string | undefined): boolean => b !== undefined && normaliseText(a) === normaliseText(b);

/** The newest text is an inline reply to a message Stash still keeps the words of, and is neither a bare answer nor the answer to a question still open. */
function inlineToCarry(c: Ctx, raw: string): boolean {
  const { state } = c;
  const ref = state.inbox.at(-1)?.replyTo;
  if (!convoMemoryOn() || !ref || c.resumed || c.images || answerOnly(raw)) return false;
  if (!replyToView(state, ref)?.text.trim()) return false;
  // (A reply to the question that is waiting is its answer, in words: that question's own step reads it.)
  if (ref.from === 'stash' && !ref.inferred && ref.id) {
    const target = state.outbox.find((m) => m.id === ref.id);
    if (target && asksOpenFlow(state, target)) return false;
    if (target && state.questions.some((q) => q.status === 'asked' && target.asks?.key === `q:${q.id}`)) return false;
  }
  return true;
}

/**
 * The full sentence this text carries on to, from the chat, or null: one model call a turn, its answer checked in code (carryOn.ts
 * checkCarry). Never for a photo, a screened text, a rewritten sentence, someone paused or signing up, private mode or bank details.
 */
async function carryRead(c: Ctx, raw: string): Promise<Carried | null> {
  const { deps, state } = c;
  if (!convoMemoryOn() || !raw) return null;
  // (Why a read was not tried is logged, by its name only: a memory that quietly never fires looks the same as one that is working.)
  const skip = (why: string): null => { deps.log?.(`carry-on skipped (${why}) for ${maskUserId(c.userId)}`); return null; };
  if (c.carryTried || c.carried) return null;
  if (c.rewritten) return skip('rewritten');
  if (c.screened) return skip('screened');
  if (c.images) return skip('picture');
  if (!deps.llm || typeof deps.llm.structured !== 'function') return skip('no model');
  if (state.profile.paused) return skip('paused');
  if (isLinking(state)) return skip('linking');
  if (privateModeOn(state)) return skip('private mode');
  if (hasBankDetails(raw)) return skip('bank details');
  const replied = replyToView(state, state.inbox.at(-1)?.replyTo)?.text;
  // (A reply to a "Booked." message says which payment it is about: read in code, no model.)
  const booked = bookedReply(replied, raw);
  if (booked) { c.carryTried = true; deps.log?.(`carry-on ${booked.kind} (booked message) for ${maskUserId(c.userId)}`); return booked; }
  const sources = carrySources({ inbox: state.inbox.slice(0, -1), outbox: state.outbox }, c.now, replied?.trim() ? replied : undefined);
  if (sources.length === 0) return skip('nothing recent');
  c.carryTried = true;
  const snap = refresh(state, c.now);
  const ctx = buildChatContext(state, snap, [], 'classify');
  if (ctx.ai?.privateMode) return skip('private mode');
  const ask = carryAsk(ctx, raw);
  const out = await watchedModel(c, () => deps.llm!.structured!(CARRY_PROMPT, ask.payload));
  const carried = checkCarry(ask.back(carrySaid(out)), raw, sources, { state, now: c.now, today: snap.today, ...(replied?.trim() ? { repliedTo: replied } : {}) });
  deps.log?.(`carry-on ${carried ? carried.kind : 'none'} for ${maskUserId(c.userId)}`);
  return carried;
}

/**
 * Before a dead-end line or a model's open answer goes as the turn's FIRST message: the carry-on read. A sentence found is thrown to
 * handleInbound, which routes it in the text's place; none (or anything already said or sent this turn), and the turn goes on as it was.
 * (A text routed with a waiting question set aside, c.parked, is read too: that is the usual case on a real account. The record goes
 * back to how the turn began and the sentence is routed from the top, where the question is set aside again in the same way.)
 */
async function carryOrGoOn(c: Ctx, raw?: string): Promise<void> {
  if (!convoMemoryOn() || c.carryTried || c.carried || c.raw0 === undefined) return;
  const skip = (why: string): void => { c.deps.log?.(`carry-on skipped (${why}) for ${maskUserId(c.userId)}`); };
  // (`raw`: the text a model answer was about to be asked for. One that is no longer their own words was reworded by a rule already.)
  if (raw !== undefined && !sameText(raw, c.raw0)) return skip('reworded');
  if (c.sent.length > 0) return skip('already replied');
  if (c.outAtStart !== undefined && turnMark(c.state).outbox !== c.outAtStart) return skip('something was sent');
  const carried = await carryRead(c, c.raw0);
  if (carried) throw new CarryRetry(carried);
}

async function letGoLinesFirst(c: Ctx): Promise<void> {
  const { state } = c;
  const lines: string[] = [];
  if (c.splitLetGo && !c.splitLetGoSaid && state.flow?.type !== c.splitLetGo.type) { c.splitLetGoSaid = true; const line = letGoAfterReply(c.splitLetGo, c); if (line) lines.push(line); }
  if (c.forgetLetGo && !forgetAllWaiting(state)) { c.forgetLetGo = undefined; lines.push(FORGET_ALL_LET_GO); }
  if (c.pickLetGo && !state.goalAsk) { c.pickLetGo = undefined; lines.push(goalCancelCopy.goalKept()); }
  // (Terra round 4, H7: a correction ask set aside for a message of its own that asks something newer: its line first, as before.)
  if (c.redoHeld) { lines.push(c.redoHeld.left); c.redoHeld = undefined; }
  for (const line of lines) c.sent.push(await c.deps.send(c.userId, 'reply', line));
}
async function say(c: Ctx, kind: OutboundKind, text: string, o?: Pick<SendOptions, 'threadMask'>): Promise<void> {
  // Conversation memory (brain/carryOn.ts): before the turn's first message says the text could not be placed, the chat is read for what
  // it carries on from. A full sentence found there is routed in its place (handleInbound); none, and the line goes as before.
  if (isDeadEnd(text)) await carryOrGoOn(c);
  // Fix round 3 (H3): an open flow is never dropped silently. A text not understood ("I'm not sure what you mean") that let the flow go
  // gets the flow's question again instead, and the flow stays open. (Send money and payee details close with their own line.)
  // Fix round 4: at most ONCE per flow (H-1: a mark on the flow; a second unclear text lets it go and is answered as itself, with the
  // one let-go line), never inside a parked turn (M-1: the parked item has its own outcome), and only while the flow is still open by
  // its own clock with nothing newer asked (M-4: never a split from three days ago, never over a newer set-up question).
  const held = c.flowAtStart;
  if ((text === copy.notSure() || text === NOT_FOLLOWED) && c.sent.length === 0 && held && !c.state.flow && !c.parked && held.type !== 'send_money' && held.type !== 'payee' && !c.state.menuClosed) {
    // Terra round 3 (S3, T#10): "Log £7.80 on 2 pints at the union? Reply yes or no." then "ordered dominos 22 split with my flatmate" got
    // "I didn't catch that." and the same ask. A yes or no question only takes a yes or no (or an edit of itself, read before this); a
    // message of its own (its own figure, a question, a sentence) is a new text: it is answered as itself and the ask is let go in one line.
    const own = ((held.type === 'clarify' && !!held.confirm) || yesNoOpen(held)) && ownMessage(c.state.inbox[c.state.inbox.length - 1]?.text ?? '');
    const again = !own && !held.notCaught && heldStillOpen(c.state, held, c.now) ? heldQuestionText(c.state, held) : undefined;
    if (again) {
      c.state.flow = { ...held, at: nowIso(c), notCaught: true } as FlowState;
      c.flowAsked = true;
      text = `${interruptCopy.NOT_CAUGHT}\n\n${again}`;
      kind = 'question';
    } else if (held.notCaught || own) {
      const line = letGoAfterReply(held, c);
      if (line) text = `${text}\n\n${line}`;
      // (Terra round 4, hB: the split's let-go line was said here AND again at the end of the turn. Said once.)
      if (c.splitLetGo && c.splitLetGo.type === held.type) c.splitLetGoSaid = true;
    }
  }
  // Owner test, 21 Nov 2026 ("Put it in split pages" got "I'm not sure"): a text not understood with nothing open, while a question set
  // aside earlier is still kept: that question, picked back up, instead of the not-sure line.
  if ((text === copy.notSure() || text === NOT_FOLLOWED) && c.sent.length === 0 && !c.state.flow && !c.parked && !c.resumed) {
    const back = takeShelvedAsk(c);
    if (back) { text = back; kind = 'question'; }
  }
  // Gemini replies (19 Nov 2026): "no, this month" after an answer that was already this month's gets that answer again, the same words.
  // Said back with no word on it, the correction reads as ignored: one line says it was already that, then the answer.
  if (c.repeatLead && c.sent.length === 0) {
    const flat = (x: string) => x.replace(/[*_]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (flat(text) === flat(c.repeatLead.last)) text = `${c.repeatLead.line}\n\n${text}`;
    c.repeatLead = undefined;
  }
  // (Review fix 3, finding 7: while a flow's yes is applied, a message after its first question keeps its place behind that question.)
  // (Review fix 4, H6: the yes's own result is never held: a message that says what was done and then asks ("Split saved: Jay owes you
  // £24. Forward the next message to Jay. How should people pay you back? …") goes now up to its question; only the question is held,
  // asked last. The messages after it (the one to forward) are not held behind a question that is only a part.)
  if (c.deferQuestions && c.deferFollowing && kind === 'question' && !c.locked && !c.deferQuestions.some((q) => !q.part)) {
    const cut = questionStart(text);
    if (cut > 0) {
      c.deferQuestions.push({ text: text.slice(cut).trim(), kind, part: true });
      text = text.slice(0, cut).trim();
      kind = 'reply';
    }
  }
  if (c.deferQuestions && (kind === 'question' || (c.deferFollowing && c.deferQuestions.some((q) => !q.part)))) { c.deferQuestions.push({ text, kind, ...(c.locked ? { lock: c.locked } : {}) }); c.locked = undefined; return; }
  // Security S4.4 (PASSKEY_ENABLED=1, private mode on): a locked topic is one line with a verify link; what would have been said is
  // sealed in the link and shown on the page after the check. Anyone else: c.locked is dropped and nothing changes.
  const lock = c.locked;
  const lockedLine = c.lockedLine;
  c.locked = undefined;
  c.lockedLine = undefined;
  if (lock && privateModeOn(c.state)) {
    // A question about one of their payments stays a question: read on the page, answered here as usual.
    text = lock === 'question' ? revealLine(c.deps, c.state, text, lockedLine ?? privateQuestion) : revealLine(c.deps, c.state, text);
    kind = lock === 'question' ? 'question' : 'reply';
  }
  // (Review fix 1, finding 11: the "nothing more to add" rule is for a MODEL's answer only, openAnswer. A fixed or code answer always goes,
  // however alike: "what can I spend today" asked twice gets its figure twice.)
  // Merge M4 (MR2b N7, principle 5): an item let go this turn says its one line BEFORE a newer question, never after it.
  // (Open items, 19 Nov, MR2b F1 a: a new split asked over a split read-back that was open ("split £30 taxi with sam" over the £48 dinner):
  // the old one is let go in its one line, before the new question. A changed amount or person of the same split is no new split.)
  { const was = c.flowAtStart; const now = c.state.flow;
    if ((kind === 'question' || asksSomething(text)) && !c.parked && !c.images && !c.splitLetGo && was?.type === 'split' && now?.type === 'split' && now !== was
      && (was.draft.label ?? '') !== (now.draft.label ?? '') && was.draft.totalMinor !== now.draft.totalMinor) {
      c.splitLetGo = was; c.splitLetGoSaid = true;
      c.sent.push(await c.deps.send(c.userId, 'reply', was.draft.owed && was.draft.people.length === 1 ? oweLetGoLine(was.draft)
        : splitCopy.splitReplaced({ amount: was.draft.totalMinor, label: was.draft.label, currency: was.draft.currency })));
    }
    // (Terra round 4: a "Log £43.20 on parts? Reply yes or no." read-back replaced by a newer question of another kind, "ordered dominos 22
    // split with my flatmate": its one line first, "I haven't logged the £43.20.", never dropped in silence.)
    if ((kind === 'question' || asksSomething(text)) && !c.parked && !c.images && !c.splitLetGo && was?.type === 'clarify' && was.confirm && now && now !== was && now.type !== 'clarify') c.splitLetGo = was; }
  if (kind === 'question' || asksSomething(text)) await letGoLinesFirst(c);
  if (c.letGo && !c.letGo.said && c.state.flow && c.state.flow !== c.letGo.held && c.state.flow.type !== 'goal' && asksSomething(text)) {
    c.letGo.said = true;
    c.sent.push(await c.deps.send(c.userId, 'reply', c.letGo.line));
  }
  // Run 8, question 128: the photo line rides on the first message of the turn (never a message of its own beside a reply).
  const note = c.photoNote;
  if (note) c.photoNote = undefined;
  let out = note ? withPhotoNote(text, note) : text;
  if (c.leadNote) { out = `${c.leadNote} ${out}`; c.leadNote = undefined; }
  if (c.tailNote) { out = `${out}\n${c.tailNote}`; c.tailNote = undefined; }
  // Run 8, question 175: the plan offer rides the first message of the turn, only a plain reply that asks nothing (planTurn withPlanOffer).
  if (c.planOffer === true) {
    c.planOffer = false;
    const offered = kind === 'reply' ? withPlanOffer(c.state, out, c.now) : undefined;
    if (offered) { out = offered; kind = 'question'; }
  }
  // Run 8 task 18.1 (BANK_REQUIRED=1, grace period only): the first message with a figure says the figures' day, when it fits.
  if (c.asOf && c.figures && kind === 'reply' && givesFigure(out) && `${out}\n${asOfLine(c.asOf)}`.length <= limitFor(kind)) {
    out = `${out}\n${asOfLine(c.asOf)}`;
    c.asOf = undefined;
  }
  // Production readiness (R6-3): the same for figures from a bank not read lately, outside the grace period.
  if (c.staleBank && c.figures && kind === 'reply' && givesFigure(out) && `${out}\n${c.staleBank}`.length <= limitFor(kind)) {
    out = `${out}\n${c.staleBank}`;
    c.staleBank = undefined;
  }
  // Security S6.3 (SCAM_GUARD_ENABLED=1). Second pass, 4 Dec 2026: the warning LEADS the first message of the turn (it was the last
  // line, under whatever the reply said). When it does not fit on that message it goes first, as a message of its own (it was dropped).
  if (c.scam) {
    const warning = c.scam;
    c.scam = undefined;
    noteScamLine(c.state, c.now);
    if (`${warning}\n${out}`.length <= limitFor(kind)) out = `${warning}\n${out}`;
    else c.sent.push(await c.deps.send(c.userId, 'reply', warning));
  }
  // Hardening A9 (LLM-6): "Quick answers only for the rest of today…", once a day, on the first message it fits on.
  // (The limits themselves are PR #314's brain/modelQuota.ts; this only tells the person, once that UTC day.)
  const capDay = c.now.toISOString().slice(0, 10);
  if (c.deps.llm && c.state.modelCapNoticed !== capDay && modelCapReached(c.state, c.deps.store, c.now.getTime()) && `${out}\n${MODEL_CAP}`.length <= limitFor(kind)) {
    out = `${out}\n${MODEL_CAP}`;
    c.state.modelCapNoticed = capDay;
  }
  // Quality push: "no emojis" is applied where every message is recorded (transport/outbox.ts recordOutbound), proactive ones included.
  // Review fix 1 (finding 2): nothing here rewrites a name; code passes the preferred name in where it addresses them (addressName).
  // Round 6 X item 8 (review DAT-11): a thread mask travels with this one message (transport/outbox.ts recordOutbound).
  c.sent.push(await (o?.threadMask ? c.deps.send(c.userId, kind, out, { threadMask: o.threadMask }) : c.deps.send(c.userId, kind, out)));
  // Intent push (brain/offer.ts): the offer rides this message; a yes to it (the next message, while this is the last thing said) runs it.
  if (c.offerNext) {
    const m = c.sent[c.sent.length - 1];
    if (m?.id) c.state.offer = offerFor(c.offerNext, nowIso(c), m.id);
    c.offerNext = undefined;
  }
  // Hardening round 4 (item 1): the turn's last asking message, and the flow open as it was said (a flow is set before its question).
  if (asksSomething(out)) c.askBy = { text: out, ...(c.state.flow ? { flow: flowKey(c.state.flow) } : {}) };
}

function nowIso(c: Ctx): string {
  return c.now.toISOString();
}

function askedQuestion(state: UserState): Question | undefined {
  return state.questions.find((q) => q.status === 'asked');
}

function recent(at: string | undefined, now: Date, maxMs: number = OPEN_QUESTION_MS): boolean {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t <= maxMs;
}

/**
 * A sentence that answers a question in its own words ("it's my mum paying me back", "£150") is taken by the latest question for as long
 * as it stays asked, as it always was (the 24 h skip in context.ts retires old ones). Only a BARE reply ("1", "yes") needs it to be recent.
 */
const FREE_TEXT_ANSWER_MS = Number.POSITIVE_INFINITY;

/**
 * The LATEST question Stash asked that was asked within `maxMs`. Every sender stamps `askedAt`; one with no time at all (a save from
 * before the stamp existed) cannot be shown to be old, so it behaves as it always did and stays open (context.ts releaseStaleQuestion
 * leaves it alone for the same reason).
 */
function latestAsked(state: UserState, now: Date, maxMs: number): Question | undefined {
  let latest: Question | undefined;
  for (const q of state.questions) if (q.status === 'asked' && (!latest || (q.askedAt ?? '') > (latest.askedAt ?? ''))) latest = q;
  return latest && (!latest.askedAt || recent(latest.askedAt, now, maxMs)) ? latest : undefined;
}

/**
 * The one question a bare reply ("1", "2", "yes", "no") may answer: the LATEST question Stash asked, and only while it is recent
 * (OPEN_QUESTION_MS). FAIL-SAFE (a user's sentence): an older leftover question never captures a number; with none open the reply is
 * just noted and nothing changes. (The question itself is left as it is: the 24 h skip in context.ts retires it, it is never re-asked.)
 */
function openQuestion(state: UserState, now: Date): Question | undefined {
  // Run 8 task 17.1 (owner question 147): "Is this from Max?" takes a bare yes or no for 24 hours, or until Stash's next question
  // (brain/splitPaid.ts checkAnswerOpen). Every other question keeps OPEN_QUESTION_MS. Nothing with SPLIT_ENABLED unset.
  return latestAsked(state, now, OPEN_QUESTION_MS) ?? checkAnswerOpen(state, now);
}

/**
 * A flow that must not take this reply. FAIL-SAFE (a user's sentence): one open question at a time, the newest wins.
 *  - a question Stash asked AFTER the flow's own question (the daily "Quick one: ..." that came later) closes the flow, for any reply;
 *  - for a bare "1" / "yes" / "no" the flow must also be younger than OPEN_QUESTION_MS (its own `at`; with none, Stash's last message).
 */
function flowSuperseded(state: UserState, now: Date, bare: boolean): boolean {
  const flow = state.flow;
  if (!flow) return false;
  const at = flow.at ?? lastSent(state)?.at;
  if (flow.at && state.questions.some((q) => q.status === 'asked' && q.askedAt && q.askedAt > flow.at!)) return true;
  return bare && !recent(at, now);
}

function lastSent(state: UserState): OutboundMessage | undefined {
  return state.outbox[state.outbox.length - 1];
}

/**
 * Polish run (rig B row 37): a yes/no question Stash asked in the last OPEN_QUESTION_MS (the ask-once ledger: "Reply yes to forget all of
 * it.") was closed without a yes by something said since, and Stash's last message asks nothing: a bare yes now answers nothing.
 */
function closedAskRecently(state: UserState, now: Date): boolean {
  const last = lastSent(state);
  if (last && asksSomething(last.text)) return false;
  return (state.asked ?? []).some((e) => e.outcome === 'declined' && recent(e.at, now));
}

/** Hardening C7: Stash's last message asked something (a question mark at its end, or a numbered menu), however long ago. */
function staleQuestion(state: UserState): boolean {
  const last = lastSent(state);
  return !!last && (/\?[\s"'”’)\p{Extended_Pictographic}]*$/u.test(last.text.trim()) || /(?:^|\n)1 \S.*\n2 \S/.test(last.text));
}

/**
 * Terra fix (20 Nov 2026): may the text be read in its plain wording (brain/plainWords.ts)? Not while a flow waits for typed words (a goal's
 * name or amount, an owe, a split, a free-text answer), not while a set-up question without numbered choices waits ("How much is your
 * rent?": "rent 650" is its answer), and not straight after Stash asked about a price or an amount. A menu, a yes / no read-back or an
 * undo question never takes a spend as its answer, so those leave it free.
 */
const PLAIN_WORDS_FLOWS = new Set<FlowState['type']>(['clarify', 'same_payment', 'undo_confirm', 'leftover', 'shortfall']);
function plainWordsAllowed(c: Ctx): boolean {
  const { state } = c;
  if (c.parked) return true;
  if (state.flow && !PLAIN_WORDS_FLOWS.has(state.flow.type)) return false;
  const waiting = latestAsked(state, c.now, FREE_TEXT_ANSWER_MS);
  if (waiting && waiting.options.length < 2) return false;
  const last = lastSent(state);
  return !(askedJustNow(state, c.now) && last && /\b(?:how much|cost|costs|price|amount|figure)\b|£/i.test(last.text) && !/Reply yes or no\.?$/.test(last.text.trim()));
}

/** Stash's last message, sent within OPEN_QUESTION_MS, ends in a question mark ("How much is your rent?"). */
function askedJustNow(state: UserState, now: Date): boolean {
  const last = lastSent(state);
  return !!last && recent(last.at, now) && /\?[\s"'”’)\p{Extended_Pictographic}]*$/u.test(last.text.trim());
}

/**
 * Conversation memory (15 Nov): the person's question that Stash's last message (a question) was asking back about. The thread ends
 * [..., their question, Stash's question, this text]; returns their question only when it was one (an afford or open question,
 * never advice). Undefined otherwise, and the text is routed as before.
 */
function askedBackAbout(state: UserState): string | undefined {
  const turns = threadTurns(state);
  let i = turns.length - 1;
  while (i >= 0 && turns[i].from === 'user') i--; // this text (and any sent with it)
  if (i < 0) return undefined;
  while (i >= 0 && turns[i].from === 'stash') i--; // Stash's reply, in one or more messages
  if (i < 0) return undefined;
  const asked = turns[i].text;
  const topic = detectTopic(asked);
  return topic && topic.kind !== 'advice' ? asked : undefined;
}

/** Money the person has, saved or took out: an answer about THAT is not the price of what they asked about. */
const HELD_MONEY = /\b(?:saved|savings|save|balance|have|i'?ve got|got|left|withdrew|took out|in my account|in the bank|earn|earned|salary|paid me)\b/;

/** 'Is it a smart move to go to Dubai in 3 weeks?' -> 'Dubai trip'. A place named after go, fly or a trip; nothing else is guessed. */
function tripLabel(question: string): string | undefined {
  const m = question.match(/\b(?:go(?:ing)?|fly(?:ing)?|travel(?:l?ing)?|head(?:ing)?|trip|holiday|getaway|break)\s+(?:to|in|out to)\s+((?:[A-Z][a-zA-Z'-]+)(?:\s+[A-Z][a-zA-Z'-]+){0,2})/);
  return m ? `${m[1]} trip` : undefined;
}

/**
 * Polish run (rig A row 18): money put into something ("put £20 into holiday", "chuck 20 quid towards italy", "add £15 to the pot") is
 * a goal top-up for the rules (goal_add_money), never the price of what they asked about before.
 */
const INTO_GOAL = /\b(?:put|putting|add|adding|move|moving|stick|chuck|pop|bung|throw|transfer)\b.*\d.*\b(?:in|into|to|towards|toward|onto)\b/;
/** A spending doing word: an answer with one is a spend, never the price of what they asked about. */
const SPEND_WORDS = /\b(?:spent|spend|paid|pay|bought|buy|ordered|grabbed|treated|splashed|cost me)\b/;
/** A bill, rent or pay named outright: its own line, never the price of what they asked about. */
const OWN_LINE = /\b(?:rent|mortgage|council tax|bills?|salary|wages?|income|loan|debt|owe|owed|lent)\b/;
/** A recurring cost: "per month", "every week", "monthly", or "a month" when it is not a length of time ("for a week", "in a month"). */
const CADENCE = /\b(?:per|every|each)\s+(week|month|year)\b|(?<!\b(?:for|in|within|over|lasting|than|about|around)\s)\ba\s+(week|month|year)\b|\b(weekly|monthly|yearly|annually)\b/;
/** A price for ONE of several ("£40 each", "£80 a night", "£25 per person"): not the whole cost, so it is not read as one (Bugbot, PR #254). */
const UNIT_PRICE = /\d\s*(?:k|grand)?\s*(?:ish\s+)?(?:(?:quid|pounds?|naira|bucks)\s+)?(?:ish\s+)?(?:each(?!\s+(?:week|month|year))|apiece|pp|a head|per (?:head|person|night|ticket|day|item)|a (?:night|person|ticket|day|pop))\b/;

export interface PriceAnswer { pence: Pence; per?: 'week' | 'month' | 'year' }

/**
 * 15 Nov (conversation use cases): the price in a reply to Stash's ask-back, read loosely because the question says what it is:
 * "about a grand", "around £900ish", "flights £400 and hotel £600" (the total), "£40 a month" (a regular cost). Null for money they
 * have, a spend, a bill or pay named outright, a range or choice ("£800 or £1000"), bank details, or no amount.
 */
export function priceAnswer(raw: string): PriceAnswer | null {
  if (hasBankDetails(raw)) return null;
  const t = normaliseText(raw);
  if (HELD_MONEY.test(t) || SPEND_WORDS.test(t) || OWN_LINE.test(t) || INTO_GOAL.test(t)) return null;
  const s = t
    .replace(/\b(?:a|one) grand\b/g, '£1000')
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:grand|k)\b/g, (_m, n: string) => `£${Math.round(Number(n) * 1000)}`)
    .replace(/(\d)\s*ish\b/g, '$1');
  if (UNIT_PRICE.test(s)) return null;
  // A range or a choice of figures ('£800 or £1000', '800-1000', 'between 800 and 1000'); "£1000 or so" is one figure.
  if (/\d\s*(?:-|to|or|\/)\s*(?:£|₦)?\d/.test(s) || /\bor\b[^\d]{0,25}\d/.test(s) || /\bbetween\b/.test(s)) return null;
  const found = moneyMentions(s);
  let pence: Pence | null = null;
  if (found.length > 1) {
    // Parts of one cost, joined by and / plus / + / a comma: the total. Anything else between them is not read.
    const joined = found.slice(1).every((m, k) => /^\s*(?:,|\+|&|and|plus)?\s*(?:\p{L}+\s+){0,3}(?:and|plus|\+|,|&)?\s*(?:\p{L}+\s+){0,3}$/u.test(s.slice(found[k].end, m.index)));
    if (!joined) return null;
    pence = found.reduce((n, m) => n + m.pence, 0);
  } else if (found.length === 1) pence = found[0].pence;
  else pence = amountOf(s);
  if (pence === null || pence <= 0) return null;
  const c = s.match(CADENCE);
  const word = c ? (c[1] ?? c[2] ?? c[3]) : undefined;
  const per = word === undefined ? undefined : word.startsWith('week') ? 'week' : word.startsWith('month') ? 'month' : 'year';
  return { pence, ...(per ? { per } : {}) };
}

/**
 * Intent push (20 Nov 2026): a bare figure given as a cost Stash just asked for ("about 1500", "800 maybe", "1,200 all in"), read in the
 * account's money. Only the figure and filler words: anything else in it is not read (null).
 */
export function bareCost(raw: string): PriceAnswer | null {
  const t = normaliseText(raw).replace(/\b(?:about|around|roughly|approx(?:imately)?|maybe|probably|prob|like|ish|or so|i think|i reckon|all in|in total|total|for everything|altogether|tops|max|at least|at most|i guess|guess)\b/g, ' ')
    .replace(/[~?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const pounds = Number(m[1].replace(/,/g, ''));
  const pence = Math.round(pounds * 100 + (m[2] ? Number(m[2].padEnd(2, '0')) : 0));
  return Number.isFinite(pence) && pence > 0 ? { pence } : null;
}

/** "in 3 weeks", "in three weeks", "in 2 months", "next month": whole weeks until it, or undefined (this week, next week, no time said). */
export function weeksAway(question: string): number | undefined {
  const t = normaliseText(question);
  const WORDS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, couple: 2, 'a couple of': 2, few: 3, 'a few': 3 };
  const m = t.match(/\bin\s+(\d{1,2}|a couple of|a few|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(weeks?|months?)\b/);
  let weeks: number | undefined;
  if (m) {
    const n = /^\d/.test(m[1]) ? Number(m[1]) : WORDS[m[1]];
    weeks = m[2].startsWith('month') ? Math.round((n * 52) / 12) : n;
  } else if (/\bnext month\b/.test(t)) weeks = 4;
  return weeks !== undefined && weeks >= 2 && weeks <= 104 ? weeks : undefined;
}

/** A short reply to Stash's ask-back that the rules would read on its own ("yeah", "no", "why?"): the model reads it with the thread. */
const THREAD_INTENTS = new Set(['confirm', 'decline', 'explain', 'smalltalk', 'unknown']);
const CANCEL = TOPIC_CLOSE;

/**
 * Run 8, question 122: a reply while "Reply yes to forget all of it." waits. The ask is closed whatever the reply. Returns the line to
 * send, or null when the text is routed as usual (it forgot nothing).
 *  - exactly "yes" (any case, end punctuation), inside OPEN_QUESTION_MS, and Stash's last message is still the ask: everything goes
 *    (a photo line on the ask goes before it, copy/photo.ts withPhotoNote, so the ask still ends the message);
 *  - a plain no ("no", "cancel", "never mind"): "No problem, I've left everything as it is.";
 *  - a near-yes ("yeah", "yes please", "ok"): nothing goes, and one line says so (FAIL-SAFE: never forget on a guess, and never let an
 *    older question take a yes meant for this ask);
 *  - anything else: nothing goes, and the text is routed as if no ask were waiting ("forget everything" then "spent £5 on lunch" logs
 *    the lunch and forgets nothing).
 */
function forgetAllReply(c: Ctx, raw: string): string | null {
  const { state } = c;
  const ask = forgetAllWaiting(state);
  if (!ask) return null;
  const t = normaliseText(raw);
  const last = lastSent(state);
  // Polish run (rig B row 37): a question about what Stash remembers in between ("what do you remember about me") keeps the ask open
  // for FORGET_ALL_HOLD_MS. Fix round 1 (review finding 1): only while that was the one text since and every message Stash sent since
  // is a plain reply that asks nothing (forgetAskStillLast): the moment Stash asks anything else, or says anything of its own, the ask
  // is closed and a later "yes" answers the newer question (or gets the closed-question line), never this one.
  const lastIsAsk = !!last && last.text.trim().endsWith(FORGET_ALL_ASK_END);
  const held = recent(ask.at, c.now, FORGET_ALL_HOLD_MS) && (lastIsAsk || forgetAskStillLast(state, ask.keptMark));
  // Fix round 2 (chain): ONE such question in between at most. Kept only while the ask is still Stash's last message; a second question
  // (the ask already kept once) closes it, and a later "yes" answers nothing.
  if (held && lastIsAsk && !c.images && t !== 'yes' && readOnlyAsk(raw)) { ask.keptMark = turnMark(state); return null; }
  const live = recent(ask.at, c.now) && !c.images && (lastIsAsk || held);
  // (Merge M2, XR4-8: "yes?" is a question, not the yes: nothing is forgotten; the near-yes line below says how.)
  // (Merge M4, MR2a finding 1: the exact yes is judged on the RAW text: "yes", "Yes!", "YES.", "yes 👍"; never "yes 👎", "yes 🤔", "yes..".)
  if (live && strictYesRaw(raw, /^yes$/)) {
    closeForgetAll(state, 'answered');
    return forgetEverythingNow(state, c.now);
  }
  closeForgetAll(state, 'declined');
  if (!live || !t) return null;
  if (/^(?:no|nope|nah|no thanks|no thank you|cancel|stop|don'?t|do not|never ?mind|nevermind|leave it|keep it|keep them|forget it)$/.test(t) || plainNo(raw)) return neverMind();
  if (/^(?:y|ya|ye|yeah|yep|yup|yes+|sure|ok|okay|go on|go ahead|do it|confirm|correct|please)(?: (?:please|pls|do it|go ahead|thanks|thank you|mate|forget it all|all of it))*$/.test(t)) return FORGET_ALL_NOT_DONE;
  return null;
}

/** Polish run: the flow at the start of the turn, open again at its end with a fresh clock and nothing else changed: earlier tags follow. */
function retagSameFlow(state: UserState, start: FlowState | undefined): void {
  const end = state.flow;
  if (!start || !end || start === end || start.type !== end.type || !start.at || !end.at || start.at === end.at) return;
  // (Terra fix: the goal's "reminded" mark is no change to the question itself.)
  const strip = (f: FlowState) => JSON.stringify({ ...f, at: undefined, reminded: undefined });
  if (strip(start) !== strip(end)) return;
  const key = flowKey(end);
  for (const m of state.outbox) if (m.asks?.key === key && m.asks.flowAt === start.at) m.asks = { key, flowAt: end.at };
}

/**
 * Fix round 2 (N3, the undo note): what the turn leaves for the next one. The outbox length now (anything above it next time was sent by
 * Stash on its own); when the open flow was (re)asked this turn (it is new, changed in place, or was said again: c.flowAsked), the outbox
 * length with it; and whether the newest change was a note, a reply-style change or an undoable one.
 */
function noteTurnEnd(c: Ctx, before: UserState): void {
  const { state } = c;
  if (!c.flowAsked && state.flow && flowSaidAgain(c)) c.flowAsked = true;
  const out = turnMark(state).outbox;
  state.turnOut = out;
  if (state.menuClosed && state.menuClosed.out <= (c.outAtStart ?? 0)) delete state.menuClosed; // (read by the one turn after it only)
  const flow = state.flow;
  if (!flow) delete state.flowAsk;
  else if (flow !== c.flowAtStart || JSON.stringify(flow) !== c.flowJsonAtStart || c.flowAsked) {
    state.flowAsk = { type: flow.type, ...(flow.at ? { flowAt: flow.at } : {}), out };
  }
  if (c.stamp) state.newestChange = 'undoable';
  else {
    const had = new Set((before.memories ?? []).filter((m) => m.status === 'active').map((m) => m.id));
    if ((state.memories ?? []).some((m) => m.status === 'active' && !had.has(m.id))) state.newestChange = 'note';
    else if (JSON.stringify(before.replyStyle ?? null) !== JSON.stringify(state.replyStyle ?? null)) state.newestChange = 'style';
  }
}

/**
 * Fix round 2: this turn said the open flow's question again, word for word (a goal's menu sent again after a "yes" it does not take):
 * the last message of the turn that asked it (state.flowAsk), or a message tagged as asking it.
 */
function flowSaidAgain(c: Ctx): boolean {
  const { state } = c;
  const flow = state.flow;
  if (!flow || c.sent.length === 0) return false;
  const texts = new Set<string>();
  const fa = state.flowAsk;
  if (fa && fa.type === flow.type && fa.flowAt === flow.at) {
    const m = state.outbox[fa.out - 1 - (state.threadTrimmed?.outbox ?? 0)];
    if (m) texts.add(m.text);
  }
  const tagged = heldQuestionText(state, flow);
  if (tagged) texts.add(tagged);
  // (Merge M1: a message that ends with the question, after a line before it, asks it again too: "Okay, I haven't done anything yet.
  // \n\n<the read-back>" (takeBackTurn) or "Just a yes or no…\n\n<the read-back>" (mixedReplyTurn). Before, only the exact text
  // counted, so letGoUnderNewer took the read-back asked again on purpose for a newer question and let the flow go.)
  const says = (text: string) => texts.has(text) || [...texts].some((q) => q.length > 0 && text.endsWith(`\n\n${q}`));
  return c.sent.some((m) => says(m.text) || says(state.outbox.find((x) => x.id === m.id)?.text ?? ''));
}

/**
 * Fix round 2 (N1): the open flow was not asked again this turn (the same flow, unchanged, not said again) while this turn's reply asked
 * something else (the "forget everything" ask over a "did you mean" menu). That question is not the flow's: its message is never tagged
 * as the flow's. A goal being set up waits under it (a bare answer is the newer question's: route 1-since); any other flow (a menu, a
 * yes/no) is let go, never kept underneath, and a bare answer to it next gets one line (state.menuClosed).
 */
function letGoUnderNewer(c: Ctx): void {
  const { state } = c;
  const flow = state.flow;
  if (!flow || !c.askBy || flow !== c.flowAtStart || c.flowAsked || JSON.stringify(flow) !== c.flowJsonAtStart) return;
  if (flowSaidAgain(c)) { c.flowAsked = true; return; }
  if (c.askBy.flow === flowKey(flow)) delete c.askBy.flow;
  if (flow.type === 'goal') return;
  state.flow = undefined;
  state.menuClosed = { at: nowIso(c), out: turnMark(state).outbox, menu: flow.type === 'clarify' && !flow.confirm };
}

/** Fix round 2 (N1): see the call at the end of handleInbound. */
function menuDroppedUnderNewer(c: Ctx, raw: string): void {
  const { state } = c;
  const was = c.flowAtStart;
  if (!was || state.flow || state.menuClosed || was.type === 'goal' || was.type === 'send_money' || was.type === 'payee' || bareAnswer(raw)) return;
  if (!c.sent.some((m) => m.kind === 'question' || asksSomething(m.text))) return;
  state.menuClosed = { at: nowIso(c), out: turnMark(state).outbox, menu: was.type === 'clarify' && !was.confirm };
}

/**
 * Fix round 2 (N3): Stash has sent something since the open flow last asked its question, before this turn (a reminder, a nudge, an
 * urgent note, a reply to another text). Known exactly from state.flowAsk; for a flow asked outside a turn (the scheduler's leftover
 * offer) or an older save, any message stamped after the flow's own time.
 */
function otherSentSinceAsked(c: Ctx): boolean {
  const { state } = c;
  const flow = state.flow;
  if (!flow) return false;
  const at = c.outAtStart ?? turnMark(state).outbox;
  const fa = state.flowAsk;
  if (fa && fa.type === flow.type && fa.flowAt === flow.at) return at > fa.out;
  if (!flow.at) return false;
  const upTo = state.outbox.length - c.sent.length;
  return state.outbox.slice(0, upTo).some((m) => m.at > flow.at!);
}

/**
 * Fix round 3 (C3): the newest text is an exact inline reply to the very message that asked the OPEN flow (its tag says so). Only then is
 * a bare answer read against that question despite later messages. An inline reply to any other bubble (a nudge, an older question) is a
 * plain bare answer: the "sent since" rules apply. (Send money and payee details never take this: they close on any later message.)
 */
function inlineToOpenFlow(state: UserState, raw: string): boolean {
  const target = exactInlineBareTarget(state, raw);
  return !!target && asksOpenFlow(state, target);
}

// ---- Owner test, 21 Nov 2026: picking a question back up (brain/shelf.ts) ------------------------------------------------------------

/** How long a flow's own question stays answerable as it is (its own clock: send money and payee details keep their own). */
function flowLife(flow: FlowState): number {
  if (flow.type === 'send_money') return SEND_FLOW_MS;
  if (flow.type === 'payee') return PAYEE_FLOW_MS;
  return OPEN_QUESTION_MS;
}

/** A send-money read-back picked back up is asked again unless the text says no, a way out, or something new (a figure, details). */
function sendAskedAgain(flow: FlowState, raw: string): boolean {
  return flow.type === 'send_money' && flow.awaiting === 'confirm' && !plainNo(raw) && !wayOutWord(raw) && !/\d/.test(raw);
}

/**
 * The newest text is an EXACT inline reply to a Stash message that asked a flow (its tag): that question is picked back up when it was set
 * aside (the shelf), or is still open but stale or closed by later messages (send money and payee details close on any message after
 * them). It is then the open flow on a fresh clock and the text is read as its answer. A send-money read-back is asked again first (true:
 * nothing else this turn). False: routed as usual (a question still fresh, one never set aside, or no inline reply).
 */
async function resumeInline(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  pruneShelf(state, c.now);
  const ref = state.inbox.at(-1)?.replyTo;
  if (!raw || c.images || !ref || ref.from !== 'stash' || ref.inferred || !ref.id) return false;
  const target = state.outbox.find((m) => m.id === ref.id);
  const tag = target?.asks;
  if (!target || !tag?.flowAt || !tag.key.startsWith('flow:')) return false;
  const outMark = c.outAtStart ?? turnMark(state).outbox;
  const flow = state.flow;
  let open: FlowState;
  if (flow && shelfKey(flow) === tag.key && flow.at === tag.flowAt) {
    if (recent(flow.at, c.now, flowLife(flow)) && !otherSentSinceAsked(c)) return false; // (a plain reply to it already answers it)
    if (!recent(flow.at, c.now, SHELF_KEEP_MS)) return false;
    open = reopen(state, flow, nowIso(c), outMark);
  } else {
    const entry = shelvedFor(state, tag.key, tag.flowAt, c.now);
    if (!entry) return false;
    open = restoreShelved(state, entry, c.now, outMark);
  }
  c.resumed = true;
  if (sendAskedAgain(open, raw)) {
    const again = heldQuestionText(state, open) ?? target.text;
    c.flowAsked = true;
    await say(c, 'question', `${interruptCopy.RESUME_SEND}\n\n${withoutNotCaught(again)}`);
    return true;
  }
  return false;
}

/**
 * Coming back later: the open flow's question is still the last thing Stash said and nothing came from them since, but it is older than
 * its own clock (under SHELF_KEEP_MS). It is answered as if just asked; a send-money read-back is asked again first (true).
 */
const WAKE_SKIP = new Set<FlowState['type']>(['free_text_answer', 'undo_confirm', 'redo', 'clarify', 'same_payment']);
async function wakeLastAsk(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  const flow = state.flow;
  // (Not an undo or a correction ask, a "did you mean" menu or the bank-duplicate question: each keeps its own clock, a late yes there
  // could remove or log the wrong thing.)
  if (c.resumed || c.images || !raw || !flow?.at || WAKE_SKIP.has(flow.type)) return false;
  if (recent(flow.at, c.now, flowLife(flow)) || !recent(flow.at, c.now, SHELF_KEEP_MS)) return false;
  const last = lastBeforeTurn(c);
  if (!last?.asks || last.asks.key !== shelfKey(flow) || last.asks.flowAt !== flow.at) return false;
  const prevIn = state.inbox.at(-2);
  if (prevIn && prevIn.at > last.at) return false;
  if (state.questions.some((q) => q.status === 'asked' && !!q.askedAt && q.askedAt > flow.at!)) return false;
  const open = reopen(state, flow, nowIso(c), c.outAtStart ?? turnMark(state).outbox);
  c.resumed = true;
  if (sendAskedAgain(open, raw)) {
    const again = heldQuestionText(state, open) ?? last.text;
    c.flowAsked = true;
    await say(c, 'question', `${interruptCopy.STALE_SEND}\n\n${withoutNotCaught(again)}`);
    return true;
  }
  return false;
}

/**
 * End of turn: the flow open when the turn began was set aside unanswered: let go with the "kept" line (keptAside), or replaced in
 * silence by a flow of another kind while the text was no answer to it (a yes, no, number or way out answered it). It goes on the shelf.
 */
function shelveSetAside(c: Ctx, raw: string): void {
  const { state } = c;
  const was = c.flowAtStart;
  if (!was?.at || c.noShelf) return;
  const end = state.flow;
  if (end && (end === was || end.type === was.type)) return;
  // Details pasted ("Put it on your split pages?") and then typed again inside a send: they were for the send; that question is over.
  if (was.type === 'payee' && was.draft?.kind === 'gb_bank' && end?.type === 'send_money' && String(raw).replace(/\D/g, '').includes(was.draft.accountNumber)) return;
  const kept = c.keptAside;
  if (kept && shelfKey(kept) === shelfKey(was) && kept.at === was.at) { shelve(state, was, 'let_go', c.now); return; }
  if (!end || (c.channel !== 'imessage' && c.channel !== 'whatsapp')) return;
  if (answerOnly(raw) || wayOutWord(raw) || plainNo(raw) || plainYes(raw) || readReply(raw).lead !== null) return;
  shelve(state, was, 'replaced', c.now);
}

/**
 * End of turn: the flow that silently replaced a question (it was open when this turn began) is over now, nothing is open and this turn
 * asked nothing: the question it replaced is offered again, once, as it was asked ("Still open from earlier: …"), on a fresh clock.
 * Only within OPEN_QUESTION_MS of being set aside, and never one set aside by this very turn.
 */
async function reofferShelved(c: Ctx): Promise<void> {
  const { state } = c;
  if (!c.flowAtStart || state.flow || c.askBy || c.sent.length === 0 || c.noShelf) return;
  if (c.sent.some((m) => m.kind === 'question' || asksSomething(m.text))) return;
  const e = newestShelved(state, c.now, OPEN_QUESTION_MS);
  if (!e || e.how !== 'replaced' || e.at === nowIso(c)) return;
  const open = restoreShelved(state, e, c.now, turnMark(state).outbox);
  const q = heldQuestionText(state, open);
  if (!q) { state.flow = undefined; return; }
  c.flowAsked = true;
  await say(c, 'question', `${interruptCopy.STILL_FROM_EARLIER} ${withoutNotCaught(q)}`);
}

/** "where were we" / "what was the question" or a text not understood, with nothing open: the newest set-aside question, asked again. */
function takeShelvedAsk(c: Ctx): string | undefined {
  const { state } = c;
  if (state.flow || c.noShelf) return undefined;
  const e = newestShelved(state, c.now);
  if (!e || e.at === nowIso(c)) return undefined;
  const open = restoreShelved(state, e, c.now, turnMark(state).outbox);
  const q = heldQuestionText(state, open);
  if (!q) { state.flow = undefined; return undefined; }
  c.flowAsked = true;
  return `${interruptCopy.STILL_FROM_EARLIER} ${withoutNotCaught(q)}`;
}

/** Fix round 2: Stash's last message before this turn (undefined when there is none). */
function lastBeforeTurn(c: Ctx): OutboundMessage | undefined {
  return c.state.outbox[c.state.outbox.length - 1 - c.sent.length];
}

/** "forget that" / "forget this" (no thing named) when the last thing Stash said was that it saved a note: the note is what they mean. */
function forgetsJustSaved(c: Ctx, raw: string): boolean {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  if (!/^(?:(?:ok(?:ay)?|oh|no|nah|actually|just|please|pls|sorry|wait) )*forget (?:that|this)(?: one)?(?: (?:please|pls|thanks|thank you))*$/.test(t)) return false;
  return lastSaidBefore(c)?.text.startsWith("Got it, I'll remember") === true;
}

/** Live findings L1: Stash's last message before this turn that the person saw as a message (never a system line). */
/**
 * Live test (1 Dec 2026): a "why" / "how did you work that out" is about the week's amount (copy.explain) when it says so ("why is my
 * budget so low", "how is my daily figure worked out"), or when Stash's last message was about the week or the day's figure. False:
 * a follow-up to something else just said ("why so much" after a shop's total), for the open answer.
 */
/** "how are you", "how are you doing today", "hows it going", "you alright?", "hey stash how r u" (normalised). */
export const HOW_ARE_YOU = /^(?:(?:hi|hey|hello|hiya|yo|morning|evening|afternoon)\s+)?(?:stash\s+)?(?:how (?:are|r) (?:you|u|ya)(?: doing| keeping| getting on)?(?: today| tonight| this morning| mate| stash)?|how (?:is|s) your day(?: going)?|(?:you|u) (?:alright|ok|okay|good)(?: mate| stash)?|wyd|what'?s up|whats up|sup)[?!. ]*$/;

export function explainsTheWeek(raw: string, lastText: string | undefined): boolean {
  const t = normaliseText(raw);
  if (/\b(?:budget|week|weekly|daily|day|today|todays|left|allowance|amount|limit|safe to spend|plan)\b/.test(t)) return true;
  if (!lastText) return true;
  return /\b(?:this week|for your week|your week|a day|today'?s|left (?:this week|today|for)|over (?:this week|today)|next week starts)\b/i.test(lastText);
}

function lastSaidBefore(c: Ctx): OutboundMessage | undefined {
  return c.state.outbox.slice(0, c.state.outbox.length - c.sent.length).reverse().find((m) => m.kind !== 'system');
}

/**
 * Live findings L2: nothing at all is open for this text to answer: no flow (now or when the turn began), no text handled as itself, no
 * question asked or waiting, no wish, goal or split ask, no forget-everything ask, no kept subject still live, and Stash's last message
 * asks nothing. Only then may "no 30" be a correction of the spend just logged.
 */
function nothingOpen(c: Ctx, open: unknown, waiting: unknown): boolean {
  const { state } = c;
  if (c.images || c.rewritten || state.flow || c.flowAtStart || c.parked || c.notAnswer || open || waiting || c.wishAsk || state.wishAsk || state.goalAsk
    || state.splitAsk || c.splitAsk || forgetAllWaiting(state) || openQuestion(state, c.now) || latestAsked(state, c.now, FREE_TEXT_ANSWER_MS)) return false;
  if (state.topic && topicLive(state.topic, c.now)) return false;
  const last = lastSaidBefore(c);
  return !last || !asksSomething(last.text);
}

/** Live findings L1: how long after Stash's last message a vague "what now" or a "hmm ok" is still part of that conversation. */
const FEELING_TALK_MS = 30 * 60_000;

/** Live findings L1 (brain/worryTurn.ts): a money worry, a vague "what now", an acknowledgement. Rules only; nothing changes. */
async function feelingTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const last = lastSaidBefore(c);
  const talking = !!last && recent(last.at, c.now, FEELING_TALK_MS);
  // (Never the same reply twice in a row: a second worry straight after the first gets the practical things; asked again after those,
  // one short line.)
  const steps = nextSteps(state, snap);
  const stepsOrAgain = last?.text === steps ? nextAgain(state, snap) : steps;
  if (moneyWorry(raw)) {
    c.readOnly = true;
    const again = lastWasWorry(last?.text);
    if (!again) c.offerNext = 'what now'; // (the worry reply offers the practical things: a yes runs them, brain/offer.ts)
    await say(c, 'reply', again ? stepsOrAgain : worryReply(raw, state, snap));
    return true;
  }
  // Intent push (20 Nov 2026): "what would you suggest to make my finance better", "how can I save more": the practical things from
  // their own figures, and the offer to see the month (never "I can't advise on that": doing better with their own money is no product).
  // ("any suggestions for my budget" with a category plan saved is that plan's own suggestion, planSuggestTurn.)
  if (improveAsk(raw) && !(state.categoryPlan && /\bbudget/i.test(raw))) { c.readOnly = true; c.offerNext = SEE_MONTH_COMMAND; await say(c, 'reply', improveReply(state, snap)); return true; }
  const vague = vagueFollowUp(raw);
  if (vague && (vague.money || talking)) { c.readOnly = true; await say(c, 'reply', stepsOrAgain); return true; }
  // (Rehearsal fix 6: "what can i do about it" right after a money-shortfall answer or a money worry: the practical things, by code.)
  if (talking && fixItFollowUp(raw) && (lastWasShortfall(last!.text) || lastWasWorry(last!.text))) { c.readOnly = true; await say(c, 'reply', stepsOrAgain); return true; }
  if (plainAck(raw) && talking && !asksSomething(last!.text)) { c.readOnly = true; await say(c, 'reply', ackReply(last!.text)); return true; }
  return false;
}

/**
 * Fix round 2: a bare answer: yes, no, ok, a number or a near-yes ("sure", "go ahead"): it can only answer the last thing asked.
 * Fix round 3 (C2): read by the SAME function every handler takes its yes, no or option from (rules.ts answerOf), plus anything else a
 * handler or flowTakes would read as one (a set-up yes or no, "the last one", a yes leading a short clause with no figure). It may be
 * wider than what acts, never narrower.
 */
export function bareAnswer(raw: string): boolean {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  if (answerOf(raw) || bareReply(raw) || answerOnly(raw)) return true;
  if (/^(?:ok|okay|k|kk|sure|sure thing|go ahead|go on|go for it|confirm|confirmed|do it|yes pls|yes please|yess+|send it|approve|approved|alright|all right|fine|please do|yep go ahead|ye|yea|yeah|yep|yup|nope|nah|no thanks)$/.test(t)) return true;
  // (flowTakes: a yes or no as the first clause, six words at most, no figure or question.)
  const words = String(raw ?? '').trim().split(/\s+/).length;
  return words <= 6 && !/\d|\?/.test(raw) && (plainYesNo(String(raw ?? '').split(/[,.!]/)[0] ?? '') || yesNoOf(t) !== null);
}

/** Polish run: how long "Reply yes to forget all of it." stays open across read-only questions asked in between. */
const FORGET_ALL_HOLD_MS = 5 * 60 * 1000;

/**
 * A question about what would be forgotten ("what do you remember about me", "what did we talk about today"): it changes nothing.
 * Fix round 1 (review finding 1): no longer any question at all ("can I afford a £30 jacket?" then "yes" is about the jacket).
 */
function readOnlyAsk(text: string): boolean {
  const t = normaliseText(text);
  if (/\b(?:forget|delete|remove|cancel|change|add|put|split|send|pay|log|stop|start|undo|save|remember that|set)\b/.test(t)) return false;
  return asksWhatIRemember(text) || recapAsked(text);
}

/**
 * Fix round 1: the forget ask kept across a question at `mark` is still the last thing Stash asked: that question was the only text
 * since (the one being read now is the next), and every message Stash sent since is a plain reply that asks nothing.
 */
function forgetAskStillLast(state: UserState, mark: { inbox: number; outbox: number } | undefined): boolean {
  if (!mark) return false;
  const now = turnMark(state);
  if (now.inbox !== mark.inbox + 1) return false;
  const from = mark.outbox - (state.threadTrimmed?.outbox ?? 0);
  if (from < 0) return false;
  const since = state.outbox.slice(from);
  return since.length > 0 && since.every((m) => m.kind === 'reply' && !asksSomething(m.text));
}

/**
 * Run 8, question 128: watches the one vision call receiptTurn makes for a message with words, so the router can tell afterwards that
 * the photo could not be read (media/read.ts readImage's 'unread': no usable picture, no model that reads images, no answer, or an
 * answer off the schema). The client is wrapped, never changed: every other property is the real client's. A photo receiptTurn did
 * not try to read at all (with a model there) is not called unread: only what was actually tried is spoken about.
 */
function watchVision(deps: Deps, images: readonly VisionImage[]): { deps: Deps; unread: () => PhotoNote | null; other: () => boolean } {
  const llm = deps.llm;
  const seen: { called: boolean; answer: unknown } = { called: false, answer: null };
  // Run 8 review (finding 4): in readImage's order, no usable picture is 'unread'; no model that reads images is 'no_model' (a clearer
  // photo would not help, so the line is the "can't read photos just now" one, as the photo-only reply says).
  const unread = (): PhotoNote | null => {
    if (sendableImages(images).length === 0) return 'unread';
    if (!canReadImages(llm)) return 'no_model';
    if (!seen.called) return null;
    return seen.answer === null || seen.answer === undefined || parseImageRead(seen.answer) === null ? 'unread' : null;
  };
  // Terra, 16 Nov 2026: the read said "not a receipt or a bank screen" ('other').
  const other = (): boolean => seen.called && parseImageRead(seen.answer)?.kind === 'other';
  if (!llm || typeof llm.vision !== 'function') return { deps, unread, other };
  const vision = llm.vision.bind(llm);
  const watched = new Proxy(llm, {
    get(target, prop) {
      if (prop === 'vision') {
        return async (imgs: VisionImage[], system: string): Promise<unknown> => {
          if (seen.called) return vision(imgs, system);
          seen.called = true;
          const answer = await vision(imgs, system);
          seen.answer = answer;
          return answer;
        };
      }
      const v: unknown = Reflect.get(target, prop, target);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  }) as LlmClient;
  return { deps: { ...deps, llm: watched }, unread, other };
}

/** Run 10 live retest (A8): how long after "pause" a photo is still taken as sent before it. */
export const PAUSE_PHOTO_GRACE_MS = 25_000;

/**
 * A photo arriving just after "pause" was sent before it (LoopMessage delivers the typed word first), so it is read and answered once
 * as if the pause came after it. Never after STOP (stopped people never reach the router; pausedAt is set only by the "pause" text).
 * The person stays paused. FAIL-SAFE: no pausedAt, no pictures, or past the grace: paused exactly as before.
 */
export function photoBeforePause(state: { profile: Pick<UserState["profile"], "pausedAt" | "stopped"> }, now: Date, pictures: boolean): boolean {
  const at = state.profile.pausedAt;
  if (!pictures || !at || state.profile.stopped) return false;
  const age = now.getTime() - Date.parse(at);
  return age >= 0 && age <= PAUSE_PHOTO_GRACE_MS;
}

/** "When do you want it by?": the answers that mean no date (fix round 4: the wider ways out that mean the same are answers here). */
const GOAL_NO_DATE = /^(?:skip|skip it|skip that|no rush|none|no date|not sure|dont know|don't know|dunno|i dunno|idk|no idea|later|maybe later|whenever|whatever|no|nope|n\/a)$/;
/**
 * Fix round 5 (H2): at "By when? … or SKIP" only these drop the goal. Every other way out or don't-know ("skip for now", "nah skip",
 * "idk lol", "doesn't matter", "ask me later") means no date, and the goal goes on.
 */
/** Fix round 5 (H2 audit): at the owe's "today, this week, or no rush?" only these drop the owe; every other way out means no rush. */
const OWE_CANCEL = /^(?:please )?(?:cancel(?: it| that)?|never ?mind|nevermind|forget it|forget that|forget about it|drop it|scrap it|scrap that|leave it|stop)$/;
// (Merge M3, MR1a finding 11: "yes cancel", "yes and cancel", "ok cancel" at "By when?" let the goal go in its one line, as "cancel" does.)
const GOAL_DATE_CANCEL = /^(?:(?:yes|yeah|yep|ok|okay|no|nah)\s+(?:and\s+|but\s+)?)?(?:please )?(?:3|cancel(?: it| that| the goal| this goal| goal)?|never ?mind(?: the goal| then)?|nevermind|forget it|forget the goal|forget about it|drop it|drop the goal|leave it|no goal|scrap it|scrap that|scrap the goal)$/;

/**
 * Review MR5a A6 / MR6a C1: an option pick with a doubt mark, "1 🤔", "1?", "1..", "1 👎", "option 1?", "one?", "1 please?", "first one?",
 * "1st?": no clear pick. (A figure of two digits or more, "30?", is no option: left to the question that asked for an amount.)
 */
function numberWithDoubt(raw: string): boolean {
  if (!doubtMarks(raw)) return false;
  const t = normaliseText(raw).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:the )?(?:option |number |no )?(?:[1-9]|one|two|three|four|five|first|second|third|fourth|1st|2nd|3rd|4th|last)(?: one| option)?(?: (?:please|pls|plz|thanks|thank you|ta|cheers|mate|then|i think|i guess|maybe))*$/.test(t);
}
/**
 * Review MR6a: after a pick or reply that was not clear, the open item is asked again in the same reply, so it is still the last thing
 * asked and the number or yes alone then answers it at once.
 */
async function askAgainNotClear(c: Ctx, q: Question | undefined, raw: string): Promise<void> {
  const { state } = c;
  const flow = state.flow;
  // (Review MR7a A3, B1, B2: a flow is asked again, and marked as asked, only when its OWN question is still the last thing Stash said:
  // not under the forget-everything ask, not once anything else was sent since, not once it has timed out. Otherwise the one line only,
  // and nothing is marked: a later "yes" answers whatever really is the last question, or nothing.)
  const forgetWaiting = knowledgeOn() && !!forgetAllWaiting(state);
  if (flow && !forgetWaiting && !otherSentSinceAsked(c) && !flowSuperseded(state, c.now, true)) {
    const ask = bareAsk(lastAskOf(state, flow));
    if (ask && !/\/verify\//.test(ask)) {
      c.flowAsked = true;
      await say(c, 'question', `${askCopy.TAKEN_BACK}\n\n${ask}`);
      return;
    }
  }
  // (Open items, 19 Nov, MR8a B2: also with a read-back open under it: the newer set-up question is the last thing asked, so it is the one
  // asked again, and a following "1" answers it.)
  if (!forgetWaiting && q && q.status === 'asked' && setupIsLast(c, q, raw)) {
    // (The read-back under it is let go now, in its own line said before the question.)
    if (flow && yesNoOpen(flow)) { state.flow = undefined; if (!c.splitLetGo) c.splitLetGo = flow; }
    q.askedAt = nowIso(c);
    await sayLocked(c, 'question', 'question', `${askCopy.TAKEN_BACK_QUESTION}\n\n${copy.question(q, 0, 0)}`);
    return;
  }
  await say(c, 'reply', askCopy.TAKEN_BACK);
}
/**
 * Review MR6a: the action verbs that are a yes at the open read-back, where its question is about that action: "save it" at "Shall I save
 * it?", "start it" at a goal's "1 Yes, start it", "move it" at the leftover offer. Nowhere else (replyRead.ts readReply `verbs`).
 */
function verbsFor(state: UserState): RegExp | undefined {
  const flow = state.flow;
  if (!flow || !flowTakesYesNo(flow)) return undefined;
  if (flow.type === 'split') return /^(?:save|split|log|add|count) (?:it|that|this)$/;
  if (flow.type === 'goal') return /^(?:start|save) (?:it|that|this)$/;
  if (flow.type === 'leftover') return /^(?:move|save) (?:it|that|this)$/;
  // ("Add them?" after a screenshot, "Log it?" after a receipt, "Use this?" for a plan: the question's own action.)
  if (flow.type === 'screenshot') return /^(?:add|log|save|count) (?:it|that|this|them)$/;
  if (flow.type === 'receipt_log') return /^(?:log|add|save|count) (?:it|that|this)$/;
  if (flow.type === 'plan_build' || flow.type === 'plan_offer' || flow.type === 'plan_suggest') return /^(?:use|save|start) (?:it|that|this)$/;
  return undefined;
}
async function route(c: Ctx, raw: string): Promise<void> {
  if (!raw && !c.images) return;
  const { state } = c;
  const snap = refresh(state, c.now); // (run 10 task 28.1: a subject older than TOPIC_KEEP_MS is deleted here, context.ts build)
  expireSamePayment(c, snap.today);
  // Live test (23 Nov 2026): "remember that ..." -> "Got it, I'll remember that." -> "forget that" was read as "skip" for an older set-up
  // question still open, so the note stayed and the reply ("I'll leave that out") read as if it had gone. Straight after a note is saved,
  // "forget that" is about the note: memory reads it first, whatever else is open (which stays open).
  if (!c.parked && !c.images && raw && forgetsJustSaved(c, raw)) {
    const forgot = memoryTurn(state, raw, { snap, now: c.now, flowActive: false, rulesSure: true, intent: 'unknown', knowledge: knowledgeOn() });
    if (forgot) return sayMemory(c, raw, forgot);
  }
  // Run 10 task 28.1 (a subject exists only with CONVO_TOPIC_ENABLED=1): "never mind", "forget it", "forget everything", "forget the
  // Dubai trip" close it, whatever else answers the text. SAFE DIRECTION: a subject closed by mistake costs one question again.
  if (state.topic && (CANCEL.test(normaliseText(raw)) || isForgetEverything(raw)
    || (/\b(?:forget|scrap|drop|cancel)\b/.test(normaliseText(raw)) && pointsAt(raw, state.topic, false)))) state.topic = undefined;
  // Fix round 4 (H-1): a person is never trapped. With a flow open (or "Reply yes to forget all of it." waiting), a way out ("skip",
  // "nvm", "stop asking", "move on", "whatever", "no idea", "forget it") lets it go first time, in the flow's own one line: the text is
  // read as "never mind", which every flow takes as its way out. ("When will Sam pay you back?" keeps "no rush" and the like: an answer.)
  // Fix round 5 (H2 audit): "When does Sam need it: today, this week, or no rush?" takes "whatever", "doesn't matter", "skip", "dunno"
  // as its own answer, no rush (the owe is kept, as "no rush" keeps it). Only a cancel ("cancel", "never mind", "forget it") drops it.
  if (!c.parked && !c.images && raw && state.flow?.type === 'owe' && state.flow.awaiting === 'when' && readNeed(raw, snap.today) === null
    && (wayOutWord(raw) || dontKnow(raw)) && !OWE_CANCEL.test(normaliseText(raw).replace(/[.!]+$/, '').trim())) raw = 'no rush';
  // (Fix round 5: a don't-know, "not sure", is a way out of a flow too: never its answer.)
  if (!c.parked && !c.images && raw && (wayOutWord(raw) || dontKnow(raw)) && normaliseText(raw).replace(/[.!]+$/, '').trim() !== 'stop'
    && (state.flow || (knowledgeOn() && forgetAllWaiting(state)))
    && !(state.flow?.type === 'owe' && state.flow.awaiting === 'when' && readNeed(raw, snap.today) !== null)
    // ("When do you want it by?" takes "skip", "later", "no idea" as its answer: no date.)
    && !(state.flow?.type === 'goal' && state.flow.awaiting === 'date' && !GOAL_DATE_CANCEL.test(normaliseText(raw).replace(/[.!]+$/, '').trim()))) raw = 'never mind';
  // Fix round 5 (M6): "saved £20 to holiday" alone is the same top-up as said with a spend: "add £20 to holiday" (an exactly named goal
  // adds at once, a near name asks, as "add" does). "saved £20 in the sale" names no goal and is read as before.
  if (!c.images && raw) { const toGoal = savedToGoal(raw, state); if (toGoal) raw = toGoal; }
  // Terra fix (20 Nov 2026, FINDINGS A, B): everyday wordings of a spend ("5.50 coffee", "log petrol 20", "twelve pounds on a takeaway",
  // "20 at pret, 8 at greggs and 4.50 at costa", "2 coffees 3.40 each"), of a removal ("cancel the last thing i logged", "undo that 100
  // quid i didnt spend it") and of an amount fix ("nah spotify was 6.99 actually") are read as the plain form the rules and the undo code
  // already read surely (brain/plainWords.ts). Never while a question waits for a typed answer (plainWordsAllowed).
  // Terra round 2 (R5): "its a work expense, dont count it" at "Want it counted anyway? Reply yes or no." (a spend read-back) is its no,
  // never an undo of something older (a set-up answer minutes before).
  // Terra round 4 (H2): the other everyday replies to that read-back: "scrap it", "dont bother", "nah delete the oyster one" (no); "that was
  // for work tbh" (left out as a work cost); "the oyster one was 40 not 50", "make it 40" (asked again with that amount); "nah delete the
  // brother one" naming an earlier read-back that was never logged (said so, and this one asked again).
  if (!c.parked && !c.images && raw && state.flow?.type === 'clarify' && state.flow.confirm && state.flow.options[0]?.type === 'log_spend') {
    const flow = state.flow;
    const opt = flow.options[0] as Extract<Intent, { type: 'log_spend' }>;
    const label = spendLabel(opt.label, flow.originalText);
    const reply = logAskReply(raw, label);
    // (The claim-back question, "Want it counted anyway?", keeps its own no line: "Okay, the £X on Y stays out.")
    const claimBack = CLAIM_BACK.test(normaliseText(flow.originalText)) || WORK_COST.test(normaliseText(flow.originalText));
    if ((reply?.kind === 'no' || reply?.kind === 'work') && claimBack) { state.flow = undefined; return say(c, 'reply', confirmNoLine(flow)); }
    if (reply?.kind === 'no') { state.flow = undefined; return say(c, 'reply', modelRead.notLogged(formatExact(opt.amount), label)); }
    if (reply?.kind === 'work') { state.flow = undefined; return say(c, 'reply', modelRead.workLeftOut(formatExact(opt.amount), label)); }
    if (reply?.kind === 'amount') {
      const to = parseMoney(reply.amount);
      if (to !== null && to > 0 && to <= threshold('amount_cap')) {
        state.flow = { ...flow, options: [{ ...opt, amount: to }], at: nowIso(c) };
        c.flowAsked = true;
        return say(c, 'question', modelRead.logAsk(formatExact(to), label));
      }
    }
    if (reply?.kind === 'other' && reply.remove) {
      const earlier = unloggedAsk(c, reply.label);
      if (earlier) {
        state.flow = { ...flow, at: nowIso(c) };
        c.flowAsked = true;
        return say(c, 'question', `${modelRead.neverLogged(earlier.amount, earlier.label)}\n\n${modelRead.logAsk(formatExact(opt.amount), label)}`);
      }
    }
  }
  if (!c.parked && !c.images && raw && state.flow?.type === 'clarify' && state.flow.confirm && state.flow.options[0]?.type === 'log_spend' && dontCountWording(raw)) raw = 'no';
  // Terra round 3 (S5): cash taken out, spent from, and what is left of it (brain/cashOut.ts).
  if (!c.images && raw && !c.rewritten && plainWordsAllowed(c)) {
    const said = normaliseText(raw);
    const taken = readCashOut(said);
    if (taken !== null) { keepCashOut(state, taken, nowIso(c)); return say(c, 'reply', cashCopy.cashTaken(taken)); }
    const pot = liveCashOut(state, c.now);
    if (asksCashLeft(said)) return say(c, 'reply', pot ? cashCopy.cashLeftLine(cashLeft(pot), pot.amountMinor, pot.spends) : cashCopy.noCashKeptLine());
    const fromCash = readCashSpend(said);
    if (fromCash && pot) {
      const left = cashLeft(pot);
      if (fromCash.amountMinor > left) return say(c, 'reply', cashCopy.cashSpentTooMuch(fromCash.amountMinor, pot.amountMinor));
      pot.spends.push({ amountMinor: fromCash.amountMinor, ...(fromCash.label ? { label: fromCash.label } : {}), at: nowIso(c) });
      return say(c, 'reply', cashCopy.cashSpent(fromCash.amountMinor, pot.amountMinor, (left - fromCash.amountMinor) as Pence, fromCash.label));
    }
    // (No cash kept: an ordinary cash spend.)
    if (fromCash) raw = `spent ${formatExact(fromCash.amountMinor)}${fromCash.label ? ` on ${fromCash.label}` : ''}`;
  }
  // Terra round 6 (G4): a whole new lending sentence while an owe or split read-back is open ("lent my cousin 50", "my son owes me 300,
  // paying 50 a week") is that new owe, said the split code's way; the split code lets the open one go in its line (a whole split
  // sentence always wins). Plain words are otherwise not read under a split read-back.
  if (!c.images && raw && !c.rewritten && !c.parked && state.flow?.type === 'split' && splitOn() && !/\?/.test(raw)) {
    const said = normaliseText(raw);
    const lent = plannedOwe(c, said) ?? lentWording(said);
    if (lent) raw = lent;
  }
  if (!c.images && raw && !c.rewritten && plainWordsAllowed(c)) {
    // (A removal the correction code already reads, "undo the one before", is left exactly as typed.)
    const own = !!parseCorrection(raw, snap.today) || !!meantCorrection(raw);
    // ("nah spotify was 6.99 actually" is read by it with the label "nah spotify": the plain form names the spend.)
    // (Terra round 2, R3: "dinner was 84 split between 4 of us, i paid" is the split it describes, "split £84 dinner 4 ways", read first.)
    const removal = own ? null : removalWording(raw);
    // (Terra round 3, S4: "and 4 on a monster" after a spend, and "spent like 15 or 16 on lunch idk", logged at the higher figure.)
    const said = normaliseText(raw);
    // Terra round 5 (F2): "the cocktails were actually 9 each", "forget the second one": the spends just logged, by code.
    if (!/\?/.test(raw) && ((await eachFixTurn(c, said, snap)) || (await ordinalRemovalTurn(c, said, snap)))) return;
    // (Terra round 5, F1: "he gave me 20 of it back" with one person owing: that part paid; "lent my cousin 50", "paid 6 for a cinema ticket
    // for my mate, he owes me": the owe, read back as "Cousin owes you £50. Shall I save it?". F2: "and another 8 lol", "same again": one
    // more of the spend just logged.)
    // (Terra round 6, G4: "I bought my grandson a bike for £120, he's paying me back £20 a month", "my son owes me 300, paying 50 a week":
    // the owe without its plan, read as above; the plan rides on the read-back, c.repayPlan, splitSay.)
    const planned = splitOn() && !/\?/.test(raw) ? plannedOwe(c, said) : null;
    const plain = planned ?? partPaidNamed(c, said) ?? (splitOn() ? (/\?/.test(raw) ? null : lentWording(said)) ?? splitWording(raw) ?? oneSplitWording(raw, normaliseText) : null) ?? amountFixWording(raw) ?? removal
      // (A fix the correction code reads, "the lunch came to £15", is never read as a new spend.)
      ?? (own ? null : sameAgainNamed(c, raw, said, snap) ?? moreSpendWording(said) ?? rangeSpendWording(said) ?? everydaySpend(c, raw) ?? workIncomeWording(raw, normaliseText) ?? workPaidWording(raw)) ?? spendWording(raw);
    if (plain && plain === removal && plain === 'undo that') c.spendUndo = true;
    if (plain) raw = plain;
    else { const named = pronounNamed(c, said) ?? workCostNamed(c, said, snap); if (named) raw = named; }
  }
  // Terra round 3 (S5): "does that change anything" straight after a money-in line is answered by code: how that money is counted.
  if (!c.images && raw && !state.flow && !c.parked) { const line = moneyInFollowUp(c, raw); if (line) return say(c, 'reply', line); }
  // Terra round 3 (S5): "is screwfix a work cost or does it count", "dont count work stuff in my budget": how a work cost is left out.
  if (!c.images && raw && !c.rewritten) {
    const t = normaliseText(raw);
    if (workKeptOut(t)) return say(c, 'reply', workCopy.workKeptOutLine());
    if (asksWorkCost(t) && !/\d/.test(t)) {
      const shop = /^(?:is|was|are|does|do|should)\s+(?:the\s+|my\s+|that\s+)?([a-z][a-z'&-]*(?:\s+(?!an?\b)[a-z][a-z'&-]*)?)\s+(?:a\s+|an\s+)?(?:work|business|job|count|for)\b/.exec(t)?.[1];
      return say(c, 'reply', workCopy.workCostHow(shop && !/^(?:it|that|this|they|work|my|stuff)$/.test(shop) ? shop : undefined));
    }
  }
  // Merge M2 (XR4-3, principle 2): a plain yes with filler or politeness round it ("yes actually", "yes sorry for the late reply", "yeah
  // no worries", "yes, of course mate") to an open yes / no read-back is read as the "yes" it is, first time. (Set-up questions read it
  // so already; send money keeps its strict YES, read before this.)
  // (Review MR7a A1: never while "Reply yes to forget all of it." is waiting: that ask takes the exact yes only, and a rewrite here would
  // hand it "yes" for "yes please" or "ok fine" said with a read-back still open under it.)
  if (!c.parked && !c.images && raw && yesNoOpen(state.flow) && !(knowledgeOn() && forgetAllWaiting(state)) && plainYesWithFiller(raw)) raw = 'yes';
  // Terra round 3 (S2, T#E3): "undo that lunch i didnt buy it" got the model's "I cannot change or remove any spending". The reason said
  // after a removal changes nothing about it: the removal is read without it ("undo that lunch"), exactly as if sent alone.
  if (!c.images && raw) { const cut = removalWithoutReason(raw); if (cut) raw = cut; }
  // Terra round 3 (S3, L#22): "make it august instead" at "By when?" is the date, read as its own words ("august"), never a correction.
  if (!c.parked && !c.images && raw && state.flow?.type === 'goal' && state.flow.awaiting === 'date' && !GOAL_DATE_CANCEL.test(normaliseText(raw).replace(/[.!]+$/, '').trim())) {
    const said = goalDateWords(raw, snap.today);
    if (said) raw = said;
  }
  // (Merge M3, MR1a finding 6: the same at a yes / no set-up question that is the last thing asked: "yes 100%", "yes nothing more".)
  if (!c.parked && !c.images && raw && !state.flow && normaliseText(raw).trim() !== 'yes') {
    const q = openQuestion(state, c.now);
    // (Merge M4: "yes it's £12.99 now" to the question naming £12.99 is its yes too.)
    if (q && q.status === 'asked' && YES_NO_KINDS.has(q.kind) && !(knowledgeOn() && forgetAllWaiting(state)) && (plainYesWithFiller(raw) || yesWithOwnFigure(raw, q))) raw = 'yes';
  }
  // (Reply edges, 19 Nov: an option number said with the same answer in words, "1 yes", "yes 1", "2 no", at a question whose options are
  // "1 Yes…" / "2 No… / Not yet": the number. Both must agree: "1 no" is asked again. Same guards as the yes rewrite above.)
  if (!c.parked && !c.images && raw && !state.flow && !(knowledgeOn() && forgetAllWaiting(state))) {
    const q = openQuestion(state, c.now);
    const pick = q && q.status === 'asked' ? agreeingOption(raw, q) : null;
    if (pick) raw = pick;
  }
  // (Merge M4, MR2a finding 9: a plain no with filler, "no sorry", "nah im alright", "no definitely not", is the no it is, first time. A
  // way out, "nah leave it", keeps its own reading above and at set-up questions.)
  if (!c.parked && !c.images && raw && plainNo(raw) && !wayOutWord(raw) && normaliseText(raw).trim() !== 'no') {
    const q = state.flow ? undefined : openQuestion(state, c.now);
    if (yesNoOpen(state.flow) || (q && q.status === 'asked' && YES_NO_KINDS.has(q.kind) && !(knowledgeOn() && forgetAllWaiting(state)))) raw = 'no';
  }
  // (Merge M3: "yes undo", "yes undo it" at "Undo the £12 on lunch?" is its yes; anywhere else "undo" after a yes takes it back.)
  // (Review MR7a A1: as the rewrites above, never while the forget-everything ask is waiting. Review MR8a A1: and only while the undo
  // question is still the last thing asked: with a newer question out, "yes undo it" is no answer to that one.)
  if (!c.parked && !c.images && raw && state.flow?.type === 'undo_confirm' && !(knowledgeOn() && forgetAllWaiting(state)) && !otherSentSinceAsked(c) && /^(?:yes|yeah|yep|yup|ok|okay|sure)[\s,]+undo(?: it| that| please)*[.!]*$/i.test(raw.trim())) raw = 'yes';
  // (Review MR6a: "save it", "yes save it" at "Shall I save it?", "yes start it" at a goal's read-back, "yes move it" at the leftover offer:
  // the question's own action said back is its yes.)
  // (Review MR7a A1, A2: only while that read-back is still the last thing asked: never under the forget-everything ask, and never once
  // Stash has sent anything since, a newer question above all: "save it" is then no answer to that one.)
  if (!c.parked && !c.images && raw && normaliseText(raw).trim() !== 'yes' && !(knowledgeOn() && forgetAllWaiting(state)) && !otherSentSinceAsked(c)) {
    const v = verbsFor(state);
    if (v && plainYes(raw, v) && !plainYes(raw)) raw = 'yes';
  }
  // Hardening C12: a text routed with its open item set aside (parked) sees no waiting question.
  const open = c.parked ? undefined : openQuestion(state, c.now);
  const waiting = c.parked ? undefined : latestAsked(state, c.now, FREE_TEXT_ANSWER_MS);
  // (Review MR5a A6: an option number with a doubt mark, "1 🤔", "1?", "1..", "1 👎", is no clear pick: nothing is chosen, and what is open
  // stays open for the number alone.)
  if (!c.parked && !c.images && raw && numberWithDoubt(raw) && (state.flow || open || waiting || state.goalAsk || state.splitAsk || state.wishAsk)) {
    // (Open items, 19 Nov, MR7a B3: asked again once; a second unclear pick in a row lets the item go in its own line, as a second unclear
    // yes does. Never a third time.)
    if (await letGoOnSecond(c, waiting ?? open)) return;
    await askAgainNotClear(c, waiting ?? open, raw);
    return;
  }
  // (Open items, 19 Nov, MR7a: "one", "first", "the first one" at a yes / no read-back that shows no numbered options, "Shall I save it?":
  // no pick and no yes. Nothing saved; asked again once, then let go.)
  if (!c.parked && !c.images && raw && state.flow && yesNoOpen(state.flow) && PICK_WORD_ONLY.test(normaliseText(raw).replace(/[.!]+$/, '').trim())) {
    const ask = lastAskOf(state, state.flow);
    if (!ask || !/(?:^|\n)1 \S/.test(ask)) {
      if (await letGoOnSecond(c, undefined)) return;
      await askAgainNotClear(c, undefined, raw);
      return;
    }
  }
  // Live test (1 Dec 2026): "how are you doing today" / "hows it going" with nothing waiting on an answer: answered as a person would
  // (copy.howAreYou), never this week's figures and never a model's "I am here to help you with your money".
  if (!c.parked && !c.images && raw && !state.flow && !openQuestion(state, c.now) && HOW_ARE_YOU.test(normaliseText(raw).replace(/[?!.]+$/, '').trim())) {
    const line = copy.howAreYou({ name: addressName(state) });
    return say(c, 'reply', lastSent(state)?.text === line ? copy.HOW_ARE_YOU_AGAIN : line);
  }
  // Live test (1 Dec 2026): "wait sorry it was £75" / "make it £75" at a split read-back is the bill's new figure: the read-back again with
  // it (splitTurn.ts splitAmountFix), never the spend-correction code's "nothing to change" with the split left half-open. Nothing is saved.
  if (!c.parked && !c.images && raw && state.flow?.type === 'split' && state.flow.awaiting === 'confirm' && splitOn()) {
    const fixed = splitAmountFix(raw, state.flow.draft);
    if (fixed) {
      state.flow = { ...state.flow, draft: fixed, at: nowIso(c) };
      c.flowAsked = true;
      return say(c, 'question', splitCopy.readBack(fixed));
    }
    // (The same figure again straight after the read-back already says it: not a yes, and never asked a second time (Merge M6): let go
    // in its one line, nothing saved.)
    const flow = state.flow;
    if (splitAmountSaid(raw, flow.draft) === flow.draft.totalMinor && lastBeforeTurn(c)?.text === splitCopy.readBack(flow.draft)) {
      state.flow = undefined;
      return say(c, 'reply', heldLetGoLine(flow));
    }
  }
  // (Gemini replies, 19 Nov: "sam" at "Split £48: £24 each for you and Sam. Shall I save it?" names who the read-back already holds. It
  // is no yes, so nothing is saved, and no message of its own either, so the split is not let go: asked again once, then let go.)
  if (!c.parked && !c.images && raw && state.flow?.type === 'split' && state.flow.awaiting === 'confirm' && splitNamesOnly(raw, state.flow.draft)) {
    if (await letGoOnSecond(c, undefined)) return;
    await askAgainNotClear(c, undefined, raw);
    return;
  }
  const justAsked = !c.parked && !waiting && !state.flow && askedJustNow(state, c.now);
  const rr = parseRules(raw, { pendingQuestion: waiting, flow: state.flow, today: snap.today, justAsked });
  // Conversation memory (15 Nov): the one-hop ask-back. With CONVO_TOPIC_ENABLED=1 the kept subject is read first (topicStep, before
  // dispatch); this stays as the fallback for a reply the subject does not take (review round 1: turning it off changed 34 of the 53
  // ask-back conversations with the switch on, for no safety gain).
  if (justAsked) { const about = askedBackAbout(state); if (about) c.askedBack = about; }
  // A menu or question left from earlier cannot take "1", "yes" or "no" now: the old flow is dropped and the reply is just noted.
  // (A "same payment" question keeps its own lifetime: it ends with the user's day or a newer question, see expireSamePayment.)
  const bare = rr.intent.type === 'confirm' || rr.intent.type === 'decline' || (rr.intent.type === 'answer' && !!rr.intent.optionKey);
  if (state.flow && state.flow.type !== 'same_payment' && flowSuperseded(state, c.now, bare)) {
    // (Merge M6, MR3a finding 9: a yes / no read-back or offer that ran out of time under a message that asked nothing, "yes" then: one line
    // says it timed out and nothing was saved, never the plain "Okay." as if nothing had been asked.)
    if (bare && yesNoOpen(state.flow) && !recent(state.flow.at ?? lastSent(state)?.at, c.now)) c.flowTimedOut = true;
    // (Open items, 19 Nov, MR8a B2: a read-back let go because a newer set-up question was asked over it, and this text answers that
    // question: the read-back's one let-go line follows, never dropped silently.)
    else if (yesNoOpen(state.flow) && !c.splitLetGo && recent(state.flow.at ?? lastSent(state)?.at, c.now)) c.splitLetGo = state.flow;
    state.flow = undefined;
  }

  // 1. Paused: only RESUME / START gets through.
  if (state.profile.paused && !photoBeforePause(state, c.now, !!c.images?.length)) {
    if (rr.intent.type === 'resume') {
      state.profile.paused = false;
      delete state.profile.pausedAt;
      state.flags.pausedNoticeSent = false;
      // (Never more than the money in their current accounts, as "what can I spend today" says it.)
      const capped = capByBalance(state, snap.day);
      if (capped.cap !== undefined) await sayLocked(c, 'balance', 'reply', `${copy.resumed({ day: capped.day, capped: true })}\n${balanceCopy.balanceCapLine(capped.cap)}`);
      else await say(c, 'reply', copy.resumed({ day: snap.day }));
    } else {
      // Hardening C10 (UX-14): told again, so a person who forgot the word is not left in silence. Production readiness (R1-6): every
      // message they send gets the one line (they spoke first; silence for a day read as broken).
      state.flags.pausedNoticeSent = true;
      state.flags.pausedNoticeAt = nowIso(c);
      await say(c, 'system', copy.pausedNotice());
    }
    return;
  }

  // 1-since. Fix round 2 (N1, N3): a bare answer ("yes", "no", "1", "ok") answers only the LAST thing Stash asked, and only while Stash
  //     has sent nothing else since asking it. The open flow's question was followed by another message (a reminder, a nudge, a reply
  //     to another text):
  //      - that message asked something newer: the newer question takes the answer. The flow is let go (a menu or a yes/no is never kept
  //        under a newer question); a goal being set up is set aside for this text and offered again after it (routeParked);
  //      - it asked nothing: the flow's question is asked again, once, in one line, and nothing is done. Only an answer to that acts.
  //        A flow whose question cannot be found again is let go in one line instead.
  // (An exact inline reply, pointing at one message, is read by the transport rules at the top of routeAll: it is never a bare answer
  // to "the last thing". Send money and payee details closed on any later message before that: routeAll.)
  if (!c.parked && !c.images && state.flow && bareAnswer(raw) && !inlineToOpenFlow(state, raw) && otherSentSinceAsked(c)) {
    const flow = state.flow;
    const lastOut = lastBeforeTurn(c);
    const newer = !!lastOut && asksSomething(lastOut.text) && lastOut.asks?.key !== flowKey(flow);
    if (newer) {
      if (flow.type === 'goal') {
        const goalItem = openAskOf(state, undefined)?.item;
        if (goalItem) return routeParked(c, raw, goalItem);
      }
      state.flow = undefined;
      // (If the newer question does not take it either, the one line says the older menu or question closed: answerOrStray.)
      state.menuClosed = { at: nowIso(c), out: c.outAtStart ?? turnMark(state).outbox, menu: flow.type === 'clarify' && !flow.confirm };
    } else {
      const again = heldQuestionText(state, flow);
      if (again) {
        state.flow = { ...flow, at: nowIso(c) } as FlowState;
        c.flowAsked = true;
        return say(c, 'question', again);
      }
      state.flow = undefined;
      return say(c, 'reply', interruptCopy.QUESTION_CLOSED);
    }
  }

  // 1-style. Review fix 2 (findings 4, 5, 6): "keep it short", "shorter please", "more detail", "no emojis", "normal replies" (the
  //     ALWAYS forms, replyStyle.ts) are a change to how Stash replies in every situation, never an answer to an open question or flow;
  //     "talk like a pirate" gets the one honest line. Read here, before any open item can take the text; what was open stays open,
  //     untouched and not asked again this turn. "any questions for me?" shows an open set-up question again (setupStill keeps quiet).
  if (!c.parked && !c.images) {
    if (await styleAlwaysTurn(c, raw, snap)) return;
    if (await openQuestionsAsk(c, raw)) return;
    // Terra fix (20 Nov 2026, FINDINGS C): read before any open item can take the text or set it aside. A goal waiting for its yes
    // changed ("actually make it 600"), "did you save that trip thing?", "what was the question again".
    if (await goalEditTurn(c, raw, snap)) return;
    if (await goalSavedAskTurn(c, raw)) return;
    if (await repeatQuestionTurn(c, raw)) return;
    if (await splitAmountAskTurn(c, raw)) return;
  }

  // 1-alone. Hardening C12: while a goal is being set up or a set-up question waits, a text that plainly stands alone (a spend, a status
  // question, help, a command naming something else) is handled as itself; the open item is set aside and offered again (standsAlone.ts).
  // Hardening round 4 (item 1, rig R3-T1 GOAL-9/GOAL-10/HELP-5, R3-T2 SPLIT-10, R3-T3 MEM-2/MEM-3/OWE-4, R3-T5 EDGE-26): ONE rule for every
  // open flow (setupAnswer.ts plainAnswer). A text is that flow's only when it plainly answers what it asked; anything else is handled as
  // itself and the flow waits (a goal is offered again in one line). A bare yes, no or number answers only Stash's most recent question.
  // Review fix 4 (L5, L6): "no yes" and "no £30" to an open read-back or question (mixedReplyTurn), before the open item is set aside.
  // 1-redo-ask. Merge M4 (MR2b N1, N2, N9, owner's decision): "Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it."
  //     takes only a plain yes, a plain no, or a text naming nothing but that spend with one amount. Anything else lets it go in its one
  //     line FIRST, nothing about that spend changes, and the text is then read as normal.
  if (!c.parked && !c.images && raw && (await redoAskTurn(c, raw, snap))) return;
  // 1-menu. Merge M4 (MR2a finding 4): a yes or no is never an answer to "Did you mean one of these?", and it never falls through to an
  //     older question under the menu: the menu is asked again once, then let go with its line. A way out lets the menu go in its line
  //     (finding 12: never the older question too). A yes or no followed by a message of its own is read as before (that message).
  if (!c.parked && !c.images && raw && (await menuReplyTurn(c, raw, snap))) return;
  // 1-confirm. Merge M6 (MR3a finding 4): "Did you spend £12 on lunch? Reply yes or no." and the model-read "Add £100 to Holiday?" (a
  //     clarify flow with `confirm`) are read by the one reader: a plain yes saves it, a plain no saves nothing, any other yes or no is
  //     asked again once, then let go in its line. Nothing applied on "yes 👎", "yes 🤔", "yes..", "ok 😬".
  if (!c.parked && !c.images && raw && (await confirmAskTurn(c, raw, snap))) return;
  // 1-last. Merge M4 (MR2a findings 5, 12, ONE place): a bare yes, no or way out answers only the LAST question asked. A yes / no set-up
  //     question that is not Stash's last message (a double-tap "yes, yes": the first yes answered the newer item) is asked again, and
  //     nothing is applied to it. (An exact inline reply to it still answers it; the forget-everything ask and an open flow, newer, read
  //     the text themselves.)
  if (!c.parked && !c.images && raw && (await notLastAskedTurn(c, raw))) return;
  if (!c.parked && !c.images && (await mixedReplyTurn(c, raw, open, snap))) return;
  // 1-not-clear. Merge M6 (MR3a findings 1, 5, the decided rule): a leading yes or no that is NOT a clear reply (replyRead.ts readReply
  //     with clearRest: anything after it but filler, a joined sure spend of its own, or a question the code answers) to an open yes / no
  //     read-back or question applies NOTHING, and nothing in the text is logged or started: read here, before the steps below that
  //     would log a spend from it ("yes £40 dinner", "yes but it was £40 on dinner") or apply the yes.
  if (!c.parked && !c.images && raw && (!!takesBackYes(raw, snap.today, clearRest(c, snap)) || takesBackNo(raw, snap.today, clearRest(c, snap)) || (yesNoOpen(state.flow) && yesWithOtherAmount(raw)))
    && (await takeBackTurn(c, raw, open, snap))) return;
  // Fix round 5 (H3): a sure spend said with a question or a top-up while a question is open: the spend alone, exactly as if sent alone
  // (its checks, its bank question, its reply; the open question kept or let go and asked again as for any spend), and one line asks for
  // the rest on its own. The open question is never answered by this text, and the rest is never acted on.
  if (!c.parked && !c.images && (state.flow || open || waiting) && (await spendWithOpenQuestion(c, raw, snap, openAskOf(state, waiting ?? open)))) return;
  // Merge M3 (MR1b F6, F7): two sure spends ("ok £12 lunch and £3 bus") or a spend said beside a figure never spent ("it should have been
  // £15 but they charged £18") while something is open: read exactly as with nothing open (both logged, labelled; the charged £18 alone
  // asked about), and the open item asked again last. Never a summed amount, never a lost spend, and the "ok" answers nothing.
  if (!c.parked && !c.images && (state.flow || open || waiting) && (await spendsWithOpenItem(c, raw, snap, openAskOf(state, waiting ?? open)))) return;
  if (!c.parked && !c.images) {
    const open1 = openAskOf(state, waiting ?? open);
    // ("yes, and I also spent 5 on coffee": a reply first, then the rest, is the existing step 2 below, never parked.)
    // (Polish run, rig D row 10: only for a question that takes a yes or no. "no i meant the italy holiday goal" to "What is it? 1 Part
    // of my income…" is no answer to it: it is handled as itself and the question stays open, unasked.)
    // (Merge of the conversation and polish rounds: any other yes / no with more after it, "no how much did i spend in october", goes to
    // leadThenRest below: the rest is answered and the question asked again last. Only a correction is handled as itself here.)
    // (Merge M2, Part C: a goal asking its name, amount or date takes no yes / no: "yes and £6 on coffee" there is handled as itself, the
    // spend logged, the goal offered again; never "I didn't catch a date" with the coffee lost.)
    const goalNotYesNo = open1?.ask?.kind === 'goal' && open1.ask.awaiting !== 'confirm';
    const takesYesNo = !goalNotYesNo && (open1?.ask?.kind !== 'setup' || YES_NO_KINDS.has(open1.ask.q.kind) || !correctsLast(raw));
    // (Merge M2: a yes taken back, "yes but make it £40", goes to takeBackTurn below too, where a yes / no question or read-back is open.)
    const takenBack = ((open1?.ask?.kind !== 'setup' || YES_NO_KINDS.has(open1.ask.q.kind)) && (!!takesBackYes(raw, snap.today, clearRest(c, snap)) || takesBackNo(raw, snap.today, clearRest(c, snap)))) || noWithNewAmount(raw)
      || (yesNoOpen(state.flow) && yesWithOtherAmount(raw));
    if (open1 && !(takesYesNo && leadsWithYesNo(raw) && (splitLeadingReply(raw) || takenBack))) {
      const { item, ask } = open1;
      // (Only when no other flow, a "did you mean" menu, owns the reply. "cancel my car goal" is the goal cancel's own, step 1-goal-cancel;
      // "undo" and "make that £1500" are the corrections step's, 1a, which reads them against the goal being set up.)
      // (Known only when that turn is the last thing before this text: nothing from Stash since, such as a proactive question.)
      const last = state.lastAsk;
      const lastKnown = !!last && turnMark(state).inbox - 1 === last.mark.inbox && turnMark(state).outbox - c.sent.length === last.mark.outbox
        && state.questions.every((q) => q.status !== 'asked' || last.asked.includes(q.id));
      // Transport (D2): an inline reply to this very question answers it even when Stash asked something newer; one to another open item does not.
      const inline = inlineAgainstOpen(state, open1.key, raw);
      if (inline === 'older') return say(c, 'reply', INLINE_NOT_CURRENT_LINE);
      const newer = open1.own && bareReply(raw) && lastKnown && last!.by !== open1.key && inline !== 'answer';
      if (ask?.kind === 'setup') {
        // Fix round 5 (H4, M3): a don't-know is never an option pick (asked again once with one line of help, then let go); a way out
        // ("later", "whatever", "doesn't matter") lets the question go first time, as every other flow does.
        // (Merge M4, MR2a finding 12: with the forget-everything ask newer, a way out is that ask's, never this question's.)
        const forgetNewer = knowledgeOn() && !!forgetAllWaiting(state) && !setupIsLast(c, ask.q, raw);
        if (!newer && !forgetNewer && (await setupWayOut(c, ask.q, raw))) return;
        const ft = state.flow?.type === 'free_text_answer' && state.flow.questionId === ask.q.id ? state.flow : undefined;
        // Round 3 (group 1): a set-up question takes a text only when it plainly answers it; anything else is handled as itself and
        // the question is offered again in one line. (Offered again only when the question would have taken the text before: its own
        // free-text flow, or the rules read it as an answer. A plain request of its own, which never was taken, gets its one reply.)
        // (Merge M1: the question is the last thing sent, word for word: a yes or no to it is its reply, plainSetupAnswer lastAsked.)
        const lastAsked = !!lastBeforeTurn(c)?.text.includes(ask.q.prompt.split('\n')[0]);
        if (newer || !plainSetupAnswer(raw, ask.q, { amountAsked: ask.amountAsked === true, lastAsked })) {
          // (Conversation push: a correction, "no i meant the italy holiday goal", is answered as itself, the set-up question not re-asked.)
          // (Merge M3, MR1a finding 8: "yes but £40 on games" to a yes / no question: the spend is handled as itself, and the yes, no
          // plain one, answers nothing: the question is asked again, last.)
          const yesNoLed = YES_NO_KINDS.has(ask.q.kind) && leadsWithYesNo(raw);
          return routeParked(c, raw, item, { q: ask.q, reask: !newer && (!!ft || rr.intent.type === 'answer' || yesNoLed) && !parseCorrection(raw, snap.today) && !correctionShape(raw) });
        }
      } else if (ask && ask.kind !== 'goal') {
        // A yes-or-no flow (a receipt, a split read-back, a plan, an undo, an owe question). A bare reply to a newer question waits for
        // its own question; anything that does not plainly answer it is not its answer: the flow lets go and the text is read fresh, as
        // each flow already did for "anything else" (handleFlow, oweTurn). Its own words ("split the tesco with Jay" to a screenshot
        // read-back) still reach the steps that read them.
        if (newer) return routeParked(c, raw, item);
        if (!flowTakes(state, raw, ask, rr, snap.today)) c.notAnswer = true;
      } else if (dateWayOut(ask, raw)) {
        // Fix round 5 (H2): "stop asking", "skip for now", "idk lol" at "By when?" are its answer (no date), never set aside.
      } else if (ask?.kind === 'goal' && !newer && state.flow?.type === 'goal' && state.flow.awaiting === 'confirm' && !!state.flow.proposal && weeklySaveAsk(raw)) {
        // Terra round 2 (R1): "how much do i need to put away each week for that" asks about the read-back itself: its own (handleFlow).
      } else if (ask?.kind === 'goal' && namedSpendFix(raw, snap.today)) {
        // Terra round 3 (S4): "I made a mistake earlier, the butcher was £12.40 not £14.20" while a goal is being set up: the spend is fixed
        // and the goal's question is asked again after it (never the goal's answer, never the goal dropped).
        return routeParked(c, raw, item);
      } else if (ask && !parseGoalCancel(raw) && !parseCorrection(raw, snap.today) ? (newer || !flowTakes(state, raw, ask, rr, snap.today) || standsAlone(raw, parseRules(raw, { today: snap.today }), item)) : standsAlone(raw, parseRules(raw, { today: snap.today }), item)) {
        return routeParked(c, raw, item);
      }
    }
  }

  // 1-wish. Hardening round 5 (rig R4-T1 GOAL-10): "Want to save for it? Say "save £600 for a phone"." was Stash's last question. A plain
  // yes, or just an amount, starts that goal; the goal flow asks for what it still needs. Anything else is read as itself.
  if (c.wishAsk && !c.images && recent(c.wishAsk.at, c.now)) {
    const wish = c.wishAsk;
    c.wishAsk = undefined;
    const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
    const amount = /^[£$€₦]?\s?\d[\d,]*(?:\.\d{1,2})?$/.test(t) ? parseBareAmount(raw) : null;
    const yes = plainYes(raw); // (Merge M6, finding 4: the one reader)
    if ((yes || (amount !== null && amount > 0 && amount <= threshold('amount_cap')))) {
      const name = parseGoalPhrase(`save for a ${wish.item}`, snap.today).name ?? cleanGoalName(wish.item);
      const target = amount ?? wish.amount;
      return startGoal(c, snap, { ...(name ? { name } : {}), ...(target ? { target } : {}) });
    }
  }

  // 1-goal-cancel. Hardening C13: "cancel my holiday goal" is read by rule, before any open question or flow can take it as an answer.
  if (!c.images && (await goalCancelTurn(c, raw))) return;

  // 1-forget. Run 8, question 122 (knowledge on only: BASKETS_ENABLED or SPLIT_ENABLED): "Reply yes to forget all of it." is waiting.
  //     Only an exact "yes" inside OPEN_QUESTION_MS, with nothing said by Stash since, forgets; anything else closes the ask and
  //     leaves everything in place (a plain no gets one line, a near-yes says nothing went, any other text is routed as usual).
  // A short answer to Stash's own split question ("£10", "Jay and Sam") goes to it before any older question can take it (Terra review:
  // a waiting "Has Jay paid the £20?" read the new split's "£10" as Jay's repayment).
  // The router's dated-spend rule (today, or yesterday when it is a counted day of this week), for a split from a photo (run 10 task 26).
  const canLogOn = (day: IsoDay): boolean => day === snap.today || (day === addDays(snap.today, -1) && datedSpendAllowed(c, day, snap));
  if (c.splitAsk && splitOn() && !c.images && !state.flow && parseSplitReply(raw, parseSplitFamily)) {
    state.splitAsk = c.splitAsk;
    c.splitAsk = undefined;
    if (await splitTurn(state, raw, { deps: c.deps, userId: c.userId, snap, now: c.now, say: (kind, text) => splitSay(c, kind, text), remember: (change) => remember(c, change), canLogOn })) return;
  }
  if (knowledgeOn() && forgetAllWaiting(state)) {
    c.forgetWasAsked = true;
    // Merge M2 (Part C): forgetting everything takes only the exact "yes" (run 8, task 122: as send money's YES). A yes with filler gets the
    // near-yes line; a yes with more after it, "yes and how much is left this week", gets that line too (nothing is forgotten, and the
    // person is told), then the rest is answered as its own message: never silence for the yes, never the rest lost.
    const notClear = !!takesBackYes(raw, snap.today, clearRest(c, snap));
    const lead = !plainYesWithFiller(raw) && !notClear ? splitLeadingReply(raw) : null;
    const restOwn = lead?.reply === 'confirm' ? lead.rest : null;
    // (Merge M6, the decided rule: a yes that is no clear yes, "yes £40 dinner", "yes can you wait", forgets nothing and nothing in it is
    // logged or started: the near-yes line, which says nothing went.)
    const near = (plainYesWithFiller(raw) && normaliseText(raw).replace(/[.!]+$/, '').trim() !== 'yes') || notClear;
    const done = forgetAllReply(c, near || restOwn ? 'yeah' : raw);
    if (done && restOwn) { await say(c, 'reply', done); return answerRest(c, restOwn, refresh(state, c.now)); }
    if (done) return say(c, 'reply', done);
    // (Review MR8a A3: a bare reply sent to the forget ask that it did not take, "1", "one", "first", answers nothing older either: with
    // "Has Jay paid?" waiting under it, nothing is marked paid. One line says nothing was forgotten.)
    if (bareReplyOnly(raw) && state.questions.some((q) => q.status === 'asked' && q.kind === 'split_paid')) return say(c, 'reply', FORGET_ALL_NOT_DONE);
    // (Merge M3, MR1b sweep: the ask closed by a text of its own is never closed in silence: its line follows that text's reply.)
    // (A bare answer, "1", "ok", gets its own one line that says nothing was done: no second line then.)
    if (!forgetAllWaiting(state) && !bareAnswer(raw)) c.forgetLetGo = true;
  }

  // 1-photo. A picture (task 10.3, MEDIA_ENABLED=1 only): read once by the model. A receipt that adds up is kept, shared to the price book
  //     and linked to its payment (or "Add this £15.20 to today's spending?"); anything else gets one line, or, when the message has words,
  //     the words are routed as usual. Unset, or no picture, receiptTurn returns false before reading anything.
  //     Run 8, question 128: with words, the one vision call is watched, so a photo that could not be read adds one line to the reply.
  const watch = c.images && raw ? watchVision(c.deps, c.images) : null;
  // Owner test, 16 Nov 2026: a receipt with "split this with Jay" as its caption is split, not only asked about. The receipt's own reply is
  // held until it is known whether it asked "Add this £36.30…?" (then the split read-back replaces that question) or linked it to a
  // payment already counted (then the split reads it as "that").
  const captionSplit = c.images && raw && splitOn() ? parseSplitWords(raw) : null; // (parseSplitFamily exactly, unless PHOTO_SPLIT_ENABLED=1)
  // (Run 10 task 26.1, PHOTO_SPLIT_ENABLED=1 only: "split the £15.20 with Jay" beside its £15.20 receipt is split the same way.)
  const splitsReceipt = captionSplit?.kind === 'new' && (captionSplit.totalMinor === undefined || photoSplitOn());
  const held: { kind: OutboundKind; text: string }[] = [];
  // Live recheck R2 (PHOTO_SPLIT_ENABLED=1 only): a QUESTION beside the photo ("can I afford a £60 jacket?") is not a caption. The photo
  // is read alone (its reply held), the question is answered as its own turn first, then the photo's reply goes, its question last.
  if (c.images && raw && !captionSplit && photoSplitOn() && (/\?\s*$/.test(raw.trim()) || /\bafford\b/i.test(raw))) {
    const photoReplies: { kind: OutboundKind; text: string }[] = [];
    const images = c.images;
    const read = await receiptTurn(state, '', {
      deps: c.deps, userId: c.userId, snap, now: c.now, images, canLogOn,
      say: (kind, text) => { photoReplies.push({ kind, text }); return Promise.resolve(); },
    });
    if (read) {
      const photoFlow = state.flow;
      state.flow = undefined;
      c.images = undefined;
      try { await route(c, raw); } finally { c.images = images; }
      if (photoFlow && !state.flow) state.flow = { ...photoFlow, at: nowIso(c) };
      for (const m of photoReplies) await say(c, m.kind, m.text);
      return;
    }
  }
  // Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1 only): a bank screenshot with "split this with Jay" is split by receiptTurn itself.
  let screenSplit = false;
  const photoSplit = captionSplit?.kind === 'new' && photoSplitOn()
    ? { sentence: captionSplit, remember: (change: UndoChange) => remember(c, change), done: () => { screenSplit = true; } } : undefined;
  if (c.images && (await receiptTurn(state, raw, {
    deps: watch?.deps ?? c.deps, userId: c.userId, snap, now: c.now, images: c.images,
    say: (kind, text) => (splitsReceipt ? (held.push({ kind, text }), Promise.resolve()) : say(c, kind, text)),
    canLogOn, ...(photoSplit ? { split: photoSplit } : {}),
    ...(raw && !captionSplit && photoSplitOn() ? { logCaption: (amount: Pence, reply: { kind: OutboundKind; text: string }) => logCaptionSpend(c, raw, snap.today, amount, reply) } : {}),
  }))) {
    if (screenSplit) { for (const m of held) await say(c, m.kind, m.text); return; }
    if (!splitsReceipt || captionSplit?.kind !== 'new') return;
    const splitCtx = { deps: c.deps, userId: c.userId, snap, now: c.now, say: (kind: OutboundKind, text: string) => say(c, kind, text), remember: (change: UndoChange) => remember(c, change), canLogOn };
    const flow = state.flow;
    const basket = flow?.type === 'receipt_log' ? (state.baskets ?? []).find((b) => b.id === flow.basketId) : undefined;
    const asked = held.length === 1 && held[0].kind === 'question' ? held[0].text : null;
    if (flow?.type === 'receipt_log' && basket && asked && !flow.tax && !flow.cashId && (captionSplit.totalMinor === undefined || captionSplit.totalMinor === flow.amountMinor)) {
      const lead = asked.replace(/\s*Add this .*$/, '').trim();
      state.flow = undefined;
      await splitFromReceipt(state, captionSplit.names, { totalMinor: flow.amountMinor, ...(receiptShopShown(basket) ? { shop: receiptShopShown(basket) } : {}), basketId: basket.id, lead }, splitCtx);
      return;
    }
    for (const m of held) await say(c, m.kind, m.text);
    // Linked to a payment already counted (no question): "split this" now points at it.
    // (An amount in the words, PHOTO_SPLIT_ENABLED=1 only: split only when it is the receipt's own total.)
    const sameTotal = captionSplit.totalMinor === undefined || (state.baskets ?? []).at(-1)?.totalMinor === captionSplit.totalMinor;
    if (!state.flow && sameTotal) await splitTurn(state, raw, splitCtx);
    return;
  }
  // Terra, 16 Nov 2026 (run 10 task 26.2, PHOTO_SPLIT_ENABLED=1 only): a photo sent with split words that reads as neither a receipt
  // nor a bank screen ('other') was ignored without a word; the photo line now rides on the split's question, as for one not read.
  const otherWithSplit = !!watch?.other() && photoSplitOn() && (captionSplit?.kind === 'new' || captionSplit?.kind === 'who');
  const why = watch?.unread() ?? (otherWithSplit ? 'unread' : null);
  if (why) c.photoNote = why;
  if (!raw) return;

  // 1-home. Owner request, 17 Nov 2026 (HOME_COUNTRY_ENABLED=1 only; unset, homeTurn returns false before reading anything): an answer to
  //     "…which country do you live in?" is taken only while that question is Stash's LAST message (so it is newer than any other open
  //     question or flow, and their "yes" cannot be stolen from one asked after it); here, before undo, owe, split_paid and the flows, so
  //     none of those older ones can take its "yes" or "no" first. "I live in Canada" / "where do you think I live?" are read only when
  //     nothing else waits on the text (busy) and never while linking. A paused person never gets here (step 1 above).
  if (!c.images && (await homeTurn(state, raw, { now: c.now, say: (kind, text) => say(c, kind, text), busy: !!state.flow || !!open }))) return;
  // Hardening C20 (rig T3 HOME-3): "I live in Narnia" (a place homeTurn does not know, or the switch is off) is answered by rule, so no
  // model can say "Narnia it is" while the saved country stays the same.
  if (!c.images) {
    // (Only a place written with a capital, "I live in Narnia": never "I live in hope" or "I moved to a new flat".)
    const place = /^(?:i |we )?(?:live|am living|'m living|m living|moved|have moved|'ve moved|ve moved|now live|am based|'m based|m based) (?:in|to) (?:the )?([A-Z][\p{L} .'-]{1,40})$/u.exec(raw.trim().replace(/[.!]+$/, '').replace(/^I /, 'i ').replace(/^We /, 'we ').replace(/[’]/g, "'"));
    if (place) return say(c, 'reply', homeUnknownCopy.HOME_NOT_CHANGED);
  }

  // Terra fix (20 Nov 2026): a goal waiting for its yes changed ("actually make it 600"), "did you save that trip thing?", "what was the
  // question again", "on food" naming the spend just logged, and "did u add that twice?".
  // 1-more. Terra round 3 (S6, brain/moreAnswers.ts): bills ahead or all of them, one bill by name, money in by period, on average or by
  //     name (pension, loan), spending in a period in any wording, a follow-up's kind kept, what-ifs, Christmas, exact pence, a worry about
  //     one bill. By code from the engine's figures, before any model, before a what-if's amount can be logged as a spend ("if i spent 10
  //     now how much would i have left") or kept as a plan ("enough for a 60 night out saturday"), and before the worry line. Read-only
  //     readers that take a text only when nothing in it is left over, so an answer, a correction or a spend is never one of them.
  // (Terra round 4, H6: also with a "Did you mean…?" menu open: "when's my student loan due in" after one is its own question, never a
  // pick, so it is answered here and the menu let go in its one line; it got this week's bills before.)
  const menuOpen = state.flow?.type === 'clarify' && !state.flow.confirm && !bareReplyOnly(raw);
  if (!c.images && !c.rewritten && (!state.flow || menuOpen) && moreAnswer(raw, state, snap, c.now, c.heldFlow)) {
    if (menuOpen && state.flow) { if (!c.splitLetGo) c.splitLetGo = state.flow; state.flow = undefined; }
    const more = moreAnswer(raw, state, await currentSnapshot(c, snap), c.now, c.heldFlow);
    // (One bill by name carries their own note about it, as the one-bill answer below always has: router.ts noteLineFor.)
    if (more) { if (c.asOf) c.figures = true; c.readOnly = true; await sayCode(c, billNamed(raw) ? { ...more, text: withNoteLine(more.text, noteLineFor(state, raw, c.now)) } : more); return; }
  }
  if (!c.images && !state.flow && (await labelFollowUpTurn(c, raw))) return;
  if (!c.images && (!state.flow || PLAIN_WORDS_FLOWS.has(state.flow.type)) && (await twiceTurn(c, raw))) return;
  if (await planAutoTurn(state, raw, { snap, now: c.now, say: (kind, text) => say(c, kind, text) })) return; // run 8 task 18.2 (PLAN_AUTO_ENABLED=1 only): "undo" a small plan change, "stop changing my budget"
  // 1a. Undo and correct (task 4.2): "undo", "that's wrong", "that was rent, not spending", "make that £15". They are about what Stash
  // just changed, so they come before memory and before any open flow or question (which they must not answer by accident).
  // Run 10 task 28.2 (CONVO_TOPIC_ENABLED=1 only): "actually £1,200" or "make that June" straight after Stash spoke about the kept subject
  // corrects the subject (topicStep below), not a logged spend.
  const topicOwns = topicOwnsCorrection(c, raw, snap, !!waiting || !!open);
  // (Merge M2, XR4-5: "yes but make it £40" to an open yes / no read-back or question is that question's, taken back below: never a
  // correction of an older spend.)
  const yesBack = ((yesNoOpen(state.flow) || (!state.flow && !!open && YES_NO_KINDS.has(open.kind))) && !!takesBackYes(raw, snap.today)?.amount)
    || ((yesNoOpen(state.flow) || state.flow?.type === 'clarify' || (!state.flow && !!open)) && noWithNewAmount(raw)) || (yesNoOpen(state.flow) && yesWithOtherAmount(raw));
  const correction = topicOwns || yesBack ? null : (parseCorrection(raw, snap.today) ?? splitUndoRef(raw)); // (task 11.1: "undo the dinner split", SPLIT_ENABLED=1 only)
  // (Live findings L2, 19 Nov 2026: "no i meant 30", "i meant 30", "no 30" right after a spend reach the same correct() path as "actually
  // it was 30", ONLY with nothing open at all: with any question, read-back or ask open, the text is read exactly as before.)
  const meant = !correction && !topicOwns && !yesBack && nothingOpen(c, open, waiting) ? meantCorrection(raw) : null;
  if (meant && (await correct(c, meant, snap))) return;
  if (state.flow?.type === 'redo' && (await redoFlow(c, raw, correction, rr, snap))) return;
  if (correction?.type === 'undo' && !c.rewritten && /^undo[.!]*$/i.test(raw.trim())) c.bareUndo = true;
  if (correction && (await correct(c, correction, snap))) return;
  // Open wordings (20 Nov 2026): "remove the holiday" with no holiday spend to take off: their Holiday goal, asked about first.
  if ((!correction || correction.type === 'undo_ref') && !state.flow && !c.images && (await removeGoalAfterSpend(c, raw))) return;
  // (Open items, 19 Nov, MR2b N11: "actually lunch was £15, and £3 bus": a correction of a spend and a sure new spend in one text. The
  // correction is read as it would be on its own (changed, or its yes / no ask), then the spend is logged as its own message. Never a
  // menu of summed amounts. Only with nothing open, and only when both halves read surely.)
  // (Only when the turn STARTED with no flow: at the correction ask itself, "lunch was £15 and £3 bus" is that ask's business, never a
  // second lunch.)
  if (!correction && !c.images && !state.flow && !c.flowAtStart && !c.parked && !open) {
    const pair = correctionThenSpend(raw, snap.today);
    // (No such spend to correct, or "lunch was £15 and £3 bus" with nothing logged: when the whole text is no sure spend, each half that is
    // one is logged as its own message, never the summed-amount menu.)
    const both = pair && !!rr.alternatives?.length && /^(?:(?:actually|no|oh)\s+)?(?:the\s+|my\s+)?[a-z][a-z' ]{1,30}?\s+(?:was|is|cost|came to)\s+[£$€₦]?\d/i.test(pair.first)
      && sureSpendText(pair.first.replace(/^(?:actually|no|oh)\s+/i, ''), snap.today);
    if (pair && ((pair.cor && (await correct(c, pair.cor, snap))) || (both && (await answerRest(c, pair.first, snap), true)))) {
      const was = c.holdNextQuestion;
      c.holdNextQuestion = true;
      try { await answerRest(c, pair.spend, refresh(state, c.now)); } finally { c.holdNextQuestion = was; }
      return;
    }
  }
  // 1a-pair. Merge M4 (MR2b N12): "the £12 was £15", "lunch was £15 not £12", "change the lunch to £15", "the coffee was £6" are about a
  //     spend already logged: never a summed spend and never a second one. One spend that fits: changed (or the yes / no ask when it is not
  //     the last thing); several: which one; none: one line, nothing logged.
  if (!c.images && !state.flow && (await pairCorrectionTurn(c, raw, snap))) return;

  // 1b. "Yes, and I also spent 5 on coffee" to "Is that the £12 Pret from the bank?": the yes is answered, then the rest is handled as its own message.
  // (Merge M3, MR1a finding 4: never a yes taken back, a doubtful yes or no, or a yes / no with a new amount: takeBackTurn's, below.)
  if (state.flow?.type === 'same_payment' && rr.intent.type !== 'confirm' && rr.intent.type !== 'decline' && !takesBackYes(raw, snap.today, clearRest(c, snap))
    && !takesBackNo(raw, snap.today, clearRest(c, snap)) && !noWithNewAmount(raw) && !yesWithOtherAmount(raw)) {
    // (Review MR5a A3: only a lead the one reader read too: "right, how much is left this week" is no yes to it, so nothing is counted.)
    const sp0 = splitLeadingReply(raw);
    const sp = sp0 && readReply(raw).lead === sp0.reply ? sp0 : null;
    if (sp) {
      // ("I also spent 5 on coffee": the "also" is only there to join it to the yes, it is not part of the label.)
      const text = sp.rest.replace(/\balso\s+/gi, '');
      const rest = parseRules(text, { today: snap.today });
      if (rest.confidence >= RULES_SURE && !['smalltalk', 'answer', 'confirm', 'decline', 'unknown'].includes(rest.intent.type)) {
        await resolveSamePayment(c, state.flow, sp.reply === 'confirm');
        return dispatch(c, text, rest, refresh(state, c.now));
      }
    }
  }

  // 1c-owe. Run 8 task 17.3 (OWE_ENABLED=1 only): "I owe Jay £20" and its two questions, "paid Jay", "what do I owe", "cancel what I owe
  //     Jay", and a yes or no to "Looks like you paid Jay £20. Mark it done?". Unset, oweTurn returns null before reading anything.
  const owe = oweTurn(state, raw, { snap, now: c.now, currency: currentCurrency(), answer: plainYes(raw) ? 'yes' : plainNo(raw) ? 'no' : null }); // (Merge M6, finding 4: the one reader)
  if (owe) { if (owe.undo) remember(c, owe.undo); return say(c, owe.kind, owe.reply); }
  { const lp = largePaymentTurn(state, raw, { currency: currentCurrency() }); if (lp) return say(c, lp.kind, lp.reply); } // run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only): big payment settings
  // NOTIFY_PREFS_ENABLED=1 only (owner request, 3 Dec 2026; brain/notifyTurn.ts): "text me every time money comes in", "I don't want weekly
  // updates, I want daily ones", "my notifications". Rules only; unset, null before anything is read.
  { const np = c.images ? null : notifyTurn(state, raw, { linking: isLinking(state) }); if (np) return say(c, 'reply', np.reply); }
  // NOTICING_ENABLED=1 only (owner request, 5 Dec 2026; brain/noticingTurn.ts): "what have you noticed", "my habits": the habits Stash
  // worked out from their own payments, by rules; a yes or no to one it asked about ("Is that a regular thing for you?"); and a habit they
  // want to change ("I want fewer takeaways", brain/aims.ts). Unset, null before anything is read.
  {
    const nt = c.images ? null : noticingTurn(state, raw, { snap, linking: isLinking(state), now: c.now, answer: plainYes(raw) ? 'yes' : plainNo(raw) ? 'no' : null });
    if (nt) { return nt.namesPayments ? sayLocked(c, 'payments', 'reply', nt.reply) : say(c, 'reply', nt.reply); }
  }

  // 1c. Task 11.4 (SPLIT_ENABLED=1, a split_paid question waiting): "yes half of it", "yes 10", "paid 10", "Jay paid £10" are read for
  //     that one share first: a part is recorded (never logged as a spend), a part word with no amount asks once how much, a plain
  //     "he paid me back" answers yes. Anything else returns null and is routed as usual. Unset, none waits, so nothing changes.
  // (Review MR8a A3: never under the forget-everything ask: "1", "one", "£5" sent to that ask mark nothing paid.)
  if (waiting?.kind === 'split_paid' && (!state.flow || state.flow.type === 'free_text_answer') && !c.forgetWasAsked) {
    // (Open items, 19 Nov: only after "How much did Jay pay?". After the simpler second try of the question itself a "yes" is its yes.)
    const howMuchAsked = state.flow?.type === 'free_text_answer' && state.flow.questionId === waiting.id && state.flow.attempts >= 1 && state.flow.howMuch === true;
    const read = readSplitPaidReply(state, waiting, raw, { howMuchAsked });
    if (read) return splitPaidReplyTurn(c, waiting, read);
    // Merge M6 (MR3a finding 10): a yes or no that is no clear reply ("yes 👎", "yes?", "yes can you wait") never answers "Has Jay paid?":
    // asked again once, then let go; nothing recorded. (Part payments, "yes half of it", were read just above.)
    // (Merge M7, MR4a finding 2: a cancel after the yes, "yes cancel", "yes forget it", "yes leave it", "yes, also cancel netflix", is no
    // clear yes either: nothing recorded.)
    const rd = readReply(raw);
    if (rd.lead !== null && (rd.kind === 'doubt' || (rd.kind === 'cancel' && rd.lead === 'confirm') || (rd.kind === 'rest' && !clearRest(c, snap)(rd)))) {
      if (await letGoOnSecond(c, waiting)) return;
      waiting.askedAt = nowIso(c);
      return sayLocked(c, 'question', 'question', `${askCopy.TAKEN_BACK_QUESTION}\n\n${copy.question(waiting, 0, 0)}`);
    }
  }

  // 2. "Yes that works, and I want to…" (or "yes, going out friday"): answer the waiting question
  // first, then handle the rest: memory (brain/memory.ts) and, when it is clearly a request of its
  // own, the usual routing. The next question waits its turn. Only for yes/no questions: a "yes"
  // to "what is this payment?" would just be asked again.
  const pending = open;
  // Review fix 1 (finding 6): "no where did my money go last week" with "Has the price gone up?" open: the "no" is applied exactly as
  // before (it answers the question), then the rest, a question a code answer takes, is answered as its own message. Before, the code
  // answer took the whole text and the "no" was lost with the question left open.
  // Review fix 2 (finding 6): the "no" can leave the question open (a variable income: "How much a week should I plan on?"). The rest is
  // answered whenever a code answer or a fixed read-only reply fits it, and the question still open is asked again LAST, on its own.
  // Review fix 3 (finding 7): THE rule for a leading yes or no with more after it ("no what did october cost me", "yes how much did i
  // spend in october", "yes spent 5 on coffee"). A yes / no that validly answers what is open (a yes/no set-up question, or a flow
  // waiting for a yes or no: a split's "Shall I save it?", a goal's read-back) is applied ONCE; then the rest is answered as its own
  // message (a code answer, a fixed read-only reply, a change the rules read surely such as a spend, else the honest line); then any
  // question still open is asked LAST, on its own. A yes / no that answers nothing open (a "What is it?" question) is not applied: the
  // rest is answered, and that question is asked again last. Nothing is dropped and nothing is sent twice.
  // Review fix 4 (H1): a yes taken back in the same text ("yes no wait", "yes actually dont") is never applied: the open read-back or
  // question is asked again (a flow lets go on a clear cancel, "yes no cancel"). Before leadThenRest, which would apply the yes.
  if (!c.images && (await takeBackTurn(c, raw, pending, snap))) return;
  if (!c.images && !correctsLast(raw) && (await leadThenRest(c, raw, pending, snap))) return;
  const split0 = !state.flow && pending && YES_NO_KINDS.has(pending.kind) && rr.intent.type !== 'confirm' && rr.intent.type !== 'decline' && setupIsLast(c, pending, raw)
    ? splitLeadingReply(raw) : null;
  // (Merge M7, T3: a yes or no the rules split off is applied only when the one reader read the same lead; its (c) and not-clear readings
  // were taken above by takeBackTurn and leadThenRest, so a lead the reader does not see is never applied here.)
  const split = split0 && readReply(raw).lead === split0.reply ? split0 : null;
  if (split) {
    const rest = parseRules(split.rest, { flow: state.flow, today: snap.today });
    const own = rest.confidence >= RULES_SURE && !['smalltalk', 'answer', 'confirm', 'decline', 'unknown'].includes(rest.intent.type);
    if (own || touchesMemory(state, split.rest, snap.today, c.now)) {
      c.holdNextQuestion = true;
      await answerOrStray(c, { type: split.reply });
      c.holdNextQuestion = false;
      const after = refresh(state, c.now);
      const remembered = memoryTurn(state, split.rest, { snap: after, now: c.now, flowActive: !!state.flow, rulesSure: rest.confidence >= RULES_SURE, intent: rest.intent.type, knowledge: knowledgeOn() });
      if (remembered) return sayMemory(c, split.rest, remembered);
      // Memory had nothing to say: a request or a question in the rest ("can I afford drinks
      // tomorrow?") still gets its normal answer. A rest that only told Stash something ("I'm at
      // uni") was noted quietly and the yes was the whole reply.
      if (own || detectTopic(split.rest)) return dispatch(c, split.rest, rest, after);
      return;
    }
  }

  // 2-sandbox. PLAID_SANDBOX_TOOLS=1 and Plaid's sandbox only: "sandbox transfers" adds test payments to their Plaid test bank
  //     (brain/sandboxTransfers.ts). Unset, it returns false before reading anything.
  if (await sandboxTransfersTurn(state, raw, { deps: c.deps, userId: c.userId, now: c.now, say: (text) => say(c, 'reply', text) })) return;

  // 2-split. Splitting a bill (task 11.1): "split £60 dinner with Jay and Priya", "who owes me", "Jay paid me", "cancel the dinner split".
  //     SPLIT_ENABLED=1 only: unset, splitTurn returns false before reading anything.
  if (c.splitAsk) { state.splitAsk = c.splitAsk; c.splitAsk = undefined; }
  // Live check, 16 Nov: "split this" with a photo that could not be read means that photo, never an older receipt (photoUnread).
  if (await splitTurn(state, raw, { deps: c.deps, userId: c.userId, snap, now: c.now, say: (kind, text) => splitSay(c, kind, text), remember: (change) => remember(c, change), canLogOn, photoUnread: !!c.photoNote })) return;

  // 2a. Atlas search (task 10.1): a find sentence, or a yes to "Want me to find some?". SEARCH_ENABLED=1 only: unset, findTurn returns
  //     false before reading anything.
  // (Merge M6, finding 4: "Want me to find some?" takes the one reader's plain yes or no only; any other yes or no is neither.)
  const findIntent = rr.intent.type === 'confirm' || rr.intent.type === 'decline' ? (plainYes(raw) ? 'confirm' : plainNo(raw) ? 'decline' : 'unknown') : rr.intent.type;
  if (await findTurn(state, raw, { deps: c.deps, userId: c.userId, snap, now: c.now, intent: findIntent, say: (kind, text) => say(c, kind, text) })) return;

  // 2b. A typed spend while a basket question waits (task 10.2, BASKETS_ENABLED=1 only): never logged on top of the bank payment.
  //     Run 7 final review, finding 1: count, then ask. A spend naming the visit's shop is logged first (only a sure log_spend reading;
  //     an unsure one is routed as usual and the "did you mean" menu logs it); only the visit's own amount is asked about unlogged.
  // 2-two. Fix round 3 (item 10): two spends in one text, each sure by the rules alone: both logged in one reply, one undo for both.
  if (!state.flow && !open && !waiting && (!c.parked || c.allowTwo) && !c.images && (await twoSpendsTurn(c, raw, snap))) return;
  // 2-plus. Fix round 4 (item 10): a sure spend and a question, or a sure spend and a goal top-up, in one text: the spend is logged with
  // its usual reply, then the rest is answered as its own message (a top-up with its own usual confirmation). Never summed, never lost.
  if (!state.flow && !open && !waiting && !c.parked && !c.images && (await spendPlusTurn(c, raw, snap))) return;

  const basketSpend = basketSpendCheck(state, raw, rr, c.now);
  if (basketSpend && (basketSpend.how !== 'log_ask' || sureSpend(rr))) return basketSpendTurn(c, raw, basketSpend, rr);

  // 3-style. Quality push (17 Nov 2026): "keep it short", "can you go into more detail", "no emojis", "call me Sam" are kept against the
  //     person and used for every later reply (brain/replyStyle.ts). Clear phrasings only, read by rules; a looser one comes back from the
  //     classifier as style_pref (execute). Before memory, so "forget how I like replies" is not read as forgetting a plan.
  //     Review fix 1 (finding 6): while a flow or a recent Stash question is open, only a text plainly about replies is read here.
  if (await styleTurn(c, raw, snap, !!state.flow || !!open || !!waiting || (!c.parked && askedJustNow(state, c.now)))) return;

  // 3-recap. Polish run (rig B row 30): "what did we talk about yesterday", "remind me what we said": the code-built recap from their own
  //     messages, model or not, before memory ("what do you remember" is a different question) and before any model reads it (the
  //     classifier's catalogue command "what do you remember about me" won once). Read-only.
  if (!c.images && recapAsked(raw) && (await recapTurn(c, raw, snap))) return;

  // 3-week-so-far. Owner, 3 Dec 2026 (SAFE_TO_SPEND_ENABLED=1 only; unset, the text is read as before): "my week so far", "week recap":
  //     the recap a new person gets at sign-up, asked for at any time (the week so far, next pay, what is coming out, the week's amount
  //     and roughly a day's). Code-built from the engine's figures, read-only.
  if (!c.images && safeToSpendOn() && weekSoFarAsked(normaliseText(raw))) {
    const now = await currentSnapshot(c, snap);
    // The last part is "how am I doing", word for word, and never more than the money in their current accounts (as that answer).
    const capped = capByBalance(state, now.day);
    const status = copy.weekStatus({ day: capped.day, plan: now.plan });
    const text = stsCopy.firstLook({
      soFar: weekSoFar(now.analysis, now.today), pay: nextPay(now.analysis, now.today), upcoming: comingUp(now.analysis, now.today),
      today: now.today, plan: now.plan, allowanceToday: now.day.allowanceToday, goals: state.goals, send: false, recap: true,
      shortText: capped.cap !== undefined ? `${status}\n${balanceCopy.balanceCapLine(capped.cap)}` : status,
    });
    if (capped.cap !== undefined) await sayLocked(c, 'balance', 'reply', text);
    else await say(c, 'reply', text);
    return;
  }

  // 3-forget. Fix round 3 (M1): "forget everything" while a yes/no flow is open (a split read-back, an undo question) is no answer to it:
  //     the flow is let go in one line and the forget-everything ask starts (its own yes is then the last thing asked). A "did you mean"
  //     menu is memory's already; send money and payee details closed above; a goal being set up keeps its own reading.
  if (knowledgeOn() && state.flow && isForgetEverything(raw) && !['clarify', 'goal', 'send_money', 'payee'].includes(state.flow.type)) {
    const held = state.flow;
    state.flow = undefined;
    const ask = memoryTurn(state, raw, { snap, now: c.now, flowActive: false, rulesSure: rr.confidence >= RULES_SURE, intent: rr.intent.type, knowledge: true });
    if (ask) return sayMemory(c, raw, `${heldLetGoLine(held)}\n\n${ask}`);
    state.flow = held;
  }

  // 3. Memory: every other text is read for plans and lasting facts. It answers only when the text
  //    was about memory itself or just told Stash about a plan.
  const remembered = memoryTurn(state, raw, { snap, now: c.now, flowActive: !!state.flow, rulesSure: rr.confidence >= RULES_SURE, intent: rr.intent.type, knowledge: knowledgeOn() });
  if (remembered) {
    if (asksWhatIRemember(raw)) c.readOnly = true; // (fix round 1: "what do you remember" only shows)
    return sayMemory(c, raw, remembered);
  }

  // 4-topic. Run 10 (CONVO_TOPIC_ENABLED=1 only): the subject asked its cost or time just before a receipt question ("Add this £15.20…?")
  //     and this text is only that price or time: it fills the subject and the receipt question is asked again (never dropped).
  if (state.flow?.type === 'receipt_log' && (await topicBesideFlow(c, raw, rr, snap))) return;
  // 4. An active flow gets first go.
  if (state.flow && (await handleFlow(c, raw, rr, snap))) return;

  // 4-small. Terra round 2 (R2): "dont judge me", "sorry, long day", "ugh", "thanks for listening": one short kind line by code, never a
  //     model's line with their figures after it. Also with a goal set aside (parked): the goal is offered again after it as usual.
  if (!c.images && !c.rewritten && !state.flow) { const small = smallTalkReply(raw); if (small) { c.readOnly = true; return say(c, 'reply', small); } }
  // 4-feel. Live findings L1 (19 Nov 2026, real iMessage): "im so stressed about money" got a paragraph of arithmetic, "idk what to do"
  //     and "just tell me what to do with my money" the help menu twice, "hmm ok" the long arithmetic again. With nothing open, by rules
  //     (brain/worryTurn.ts): a money worry gets one kind line, one fact from their figures and one offer; a vague "what now" in a
  //     conversation (or one naming their money) gets one or two practical things from their figures; an acknowledgement that is no yes
  //     ("hmm ok", "fair enough") right after an answer gets one short line. crisisTurn.ts ran before all of this and still wins.
  if (!c.images && !c.rewritten && !state.flow && !c.flowAtStart && !c.parked && !c.notAnswer && !open && !waiting && !c.wishAsk && !state.goalAsk
    && !state.splitAsk && !forgetAllWaiting(state) && (await feelingTurn(c, raw, snap))) return;

  // 4-general. Terra round 7 (brain/generalAsk.ts): a general money question ("what happens if i miss a direct debit", "is klarna worse
  //     than a credit card", "whats the 50 30 20 rule") goes to the open answer before any data reader ("direct debit" -> this week's
  //     bills), menu, model read or fallback. Its reply is checked as a general one (guard.ts `general`). Nothing usable from the model:
  //     one plain line, never the week's figures, the "Try ..." line, a card menu or the can't-advise line. A pick stays advice.
  if (await generalTurn(c, raw, snap)) return;

  // 4-ask. Conversation push (17 Nov 2026, tester D: "it repeatedly answered questions with the wrong period or lost the subject of a
  //     follow-up"). A question the rules do not own EXACTLY is read by the model first (questionTurn: a catalogue sentence, or the
  //     guarded open answer); then the code answers for what a question names (askedAnswerTurn: a kind in a period, one goal, today's
  //     total, what is left, the bills before payday), which are also what the model's sentences run and the answer with no model.
  //     After every step that changes something or answers an open question, before the fixed replies that read by keyword.
  //     A plain question a code answer reads in full (askRead.ts plainForCode: one period, nothing compared or judged, no follow-up) is
  //     the rules' own: answered by code with no model call. A follow-up, a correction or anything looser is read by the model first.
  // (Gemini replies, 19 Nov 2026: "move 20 from chase to plaid", between their own accounts, is one fixed line, never a model's.)
  { const sides = ownMoveSides(raw, accountNamesOf(state), state.goals.map((g) => g.name));
    if (sides) {
      c.readOnly = true;
      // (Intent push, 20 Nov 2026: the account it goes to, by name, and what is owed when it is a card.)
      const to = ownAccountNamed(state, sides.to);
      return say(c, 'reply', to ? ownAccountPay({ bank: to.bank, card: to.card, from: payFromBank(state, to.bank), ...(to.owed ? { owed: formatExact(to.owed) } : {}) }) : CANT_MOVE_OWN);
    } }
  // (Gemini replies, 19 Nov 2026: "no i meant the italy holiday goal" names one goal and nothing else: that goal's status, by code. The
  // model kept the on-track answer it had just given, on every model; the status leads with what is saved and still to save.)
  if (!c.rewritten && !state.flow) {
    const goal = goalCorrection(raw, state);
    if (goal) {
      const last = lastSent(state)?.text;
      if (last) c.repeatLead = { last, line: alreadyLine(raw, state) };
      const ran = await runCommand(c, `how is my ${goal.name} goal doing`);
      c.repeatLead = undefined;
      if (ran) return;
    }
  }
  // (Gemini replies, 19 Nov 2026: "and chase?" straight after a balances reply is that bank's balances, to the penny, by code. The model's
  // open answer gave rounded figures from its facts, or a total it added up, which the guard refused.)
  if (!c.rewritten && !state.flow) {
    const bal = balanceFollowUp(raw, state, c.now);
    if (bal) {
      if (privateModeOn(state) || bal.length === 1) return sayLocked(c, 'balance', 'reply', bal.join('\n\n'));
      for (const bubble of bal) await sayLocked(c, 'balance', 'reply', bubble);
      return;
    }
  }
  // (Live, 3 Dec 2026, brain/meant.ts: "no i mean on chase" after a spending answer got the Chase balance. A correction or follow-up that
  // only names one linked bank is the question they asked just before, asked again for that bank, by code.)
  if (!c.rewritten && !state.flow && !c.images) {
    const again = meantAgain(raw, state, c.now);
    if (again && (await runCommand(c, fixSlips(again, ownWords([state.txns, state.goals, state.profile, banksOf(state)]))))) return;
  }
  if ((followUpShape(raw) && normaliseText(raw).split(' ').length >= 2) || correctionShape(raw)) c.noRepeat = true;
  // (Live findings L4, 19 Nov 2026: "when do i get paid" on an account with several incomes went to the model, which read it as
  // `explain` and sent the week's sum. A pay-day question is the code's own for every account, before any model: the soonest pay, the
  // other incomes with their next day, or plainly that none is seen and what would help.)
  if (!c.images && payDayReply(raw, state, snap)) {
    const pd = payDayReply(raw, state, await currentSnapshot(c, snap));
    // PEOPLE_MONEY_ENABLED=1 (brain/peopleMoney.ts): no pay is counted, but people send them money: the one question about it is the
    // useful answer (a yes sets their week at once), never a pay day guessed from a friend's transfers. Not while another question
    // waits, and never about a past day.
    if (pd && !c.asOf && !state.flow && !state.analysis?.incomes.some((s) => s.counted)) {
      const pq = peopleQuestionAgain(state, c.now);
      if (pq) {
        await sayLocked(c, 'question', 'question', copy.appendQuestion(askCopy.NO_PAY_BUT_PEOPLE, pq)); // (security S4.4: it names a payer)
        peopleQuestionAsked(state, pq, c.now);
        return;
      }
    }
    // (Their own note about pay, "I get paid on the 25th", rides it in their words, as it rode the model's answer: router.ts noteLineFor.)
    if (pd) { if (c.asOf) c.figures = true; c.readOnly = true; await sayCode(c, { ...pd, text: withNoteLine(pd.text, noteLineFor(state, raw, c.now)) }); return; }
  }
  // (Rehearsal fix 5, 19 Nov live run: "why am i always skint by the end of the month" is the code's own, model or not: the last full
  // month, never "this month so far" (askAnswers.ts shortMonthReply). Read the same way as the pay day above.)
  if (!c.images && !waiting && !open && shortMonthReply(raw, state, snap)) {
    const sm = shortMonthReply(raw, state, await currentSnapshot(c, snap));
    if (sm) { if (c.asOf) c.figures = true; c.readOnly = true; await sayCode(c, sm); return; }
  }
  // (Terra test, 20 Nov 2026: data questions the model answered with figures that did not add up, or about another period or thing: the
  // most expensive day, everything over £100, this week beside the average, what is left before payday, income beside last month, how
  // often pay comes, how long money lasts, subscriptions, a price rise, and "why is my daily amount so low". The code's own, model or
  // not, each only when the whole text is that question (brain/dataAnswers.ts).)
  if (!c.images && !state.flow) {
    if (budgetWhyAsked(raw)) { c.readOnly = true; return execute(c, { type: 'explain' }, raw, snap); }
    // (Probe, 4 Dec 2026: "any payments due this week" got "Nothing spent this week", and "what do i have to pay this week" a "can't
    // work that one out": what is DUE is this week's bills, by code, never a spend list or a model's read.)
    if (!waiting && !open && DUE_NOW.test(normaliseText(raw).replace(/[?!.]+$/, '').trim())) { c.readOnly = true; return execute(c, { type: 'upcoming_bills' }, "what's coming out this week", snap); }
    // (Live, 3 Dec 2026: "what subscriptions have i paid this month" got what is due, and "show my subscription payments last month"
    // the whole month. What was paid for subscriptions in a time asked is that time's subscription payments, dataAnswers.ts subsPaidAsk.)
    const paidSubs = openChatOn() && !waiting && !open ? subsPaidAsk(raw) : null;
    if (paidSubs && spendListReply(paidSubs, state, snap)) {
      const ps = spendListReply(paidSubs, state, await currentSnapshot(c, snap));
      if (ps) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', ps); }
    }
    if (firstDataAnswer(raw, state, snap)) {
      const fd = firstDataAnswer(raw, state, await currentSnapshot(c, snap));
      if (fd) { if (c.asOf) c.figures = true; c.readOnly = true; await sayCode(c, fd); return; }
    }
  }
  // Owner's Lunch Flow test (30 Nov 2026, live): "what can you tell me about my Chase" reached the model, which said it "cannot see
  // subscriptions for that account". A look at one named bank, and a list of payments ("my Chase transactions", "last 10 transactions"),
  // are the code's own before any model, read after a fresh bank read (currentSnapshot), as the data answers above.
  if (!c.images && !state.flow && !waiting && !open) {
    if (bankOverviewReply(raw, state, snap, c.now)) {
      const ov = bankOverviewReply(raw, state, await currentSnapshot(c, snap), c.now);
      if (ov) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', ov); }
    }
    for (const answer of [pendingReply, moneyInReply, bankSpendReply, whoSentReply]) {
      if (!answer(raw, state, snap)) continue;
      const out = answer(raw, state, await currentSnapshot(c, snap));
      if (out) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', out); }
    }
    if (paidReply(raw, state, snap)) {
      const pr = paidReply(raw, state, await currentSnapshot(c, snap));
      if (pr) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', pr); }
    }
    // Lunch Flow review, 2 Dec 2026: one person by name ("did I pay Junaid", "how much has Junaid sent me") is the code's own too: a
    // model is never shown a person's name, so it could only answer "I cannot see a payment to Junaid" (openChat.ts personPaymentsReply).
    if (personPaymentsReply(raw, state, snap)) {
      const pp = personPaymentsReply(raw, state, await currentSnapshot(c, snap));
      if (pp) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', pp); }
    }
    // (Live check, 3 Dec 2026: "what was the biggest one" after a month was asked is the code's own too, before the model reads it.)
    if ((namedBank(raw, state) || biggestFollowUp(raw, snap, state)) && spendingQuery(raw, snap, state)) {
      const sq = spendingQuery(raw, await currentSnapshot(c, snap), state);
      if (sq) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', sq); }
    }
    if (openChatOn() && (earlyListAsk(raw, state) || rangeListAsk(raw, state, snap)) && spendListReply(raw, state, snap)) {
      const sl = spendListReply(raw, state, await currentSnapshot(c, snap));
      if (sl) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', sl); }
    }
  }
  const plainAsk = !c.images && plainForCode(raw);
  if (plainAsk && (await askedAnswerTurn(c, raw, rr, snap, { waiting: !!waiting || !!open }))) return;
  // (Live, 4 Dec 2026: "good morning" straight after an answer that ended on a question ("Want to see where your money went?") was read
  // as an answer to it, and a model replied with the week's figures. A bare hello is a hello, by rules, whatever was said before. Here,
  // after every access step (an ended trial, STOP, the link step), so those still say their own line to a "hi".)
  if (!c.images && !state.flow && helloOnly(raw)) { c.readOnly = true; return say(c, 'reply', copy.smalltalk({ name: addressName(state) })); }
  if (!c.images && (await questionTurn(c, raw, rr, snap, !!waiting || !!open))) return;
  // (After the model: whatever it gave was not usable, so the code's own judgement of "is that bad?" may answer too.)
  // (Review fix 1, self-attack: the model was asked when questionTurn stored its read, even an empty one, c.classified null.)
  // (Gemini replies, 19 Nov 2026: a plain ask the model was asked about too, and whose answer the guard refused twice, gets the code
  // answers that wait for the model ("when do I get paid?" got "Here's how I got £230 for your week" on gemini-3.1-flash-lite.)
  // (Only when the open answer itself was tried: a question read that failed leaves the plain ask to the rules and the open answer, as before.)
  const modelTried = c.classified !== undefined || c.openTried === raw;
  if (!c.images && (!plainAsk || c.openTried === raw) && (await askedAnswerTurn(c, raw, rr, snap, { modelTried, waiting: !!waiting || !!open }))) return;

  // 4-balance. BALANCE_ENABLED=1 only: "what's my balance", "how much is in my account", a bare "balance" get each linked account's
  //     balance as the bank last gave it (bank/balances.ts), from stored figures, no model. A sentence with a figure ("my balance is
  //     £300") is never taken. Unset, balanceTurn returns null before reading anything and a bare "balance" is the week's status as before.
  // (Security S4.4: locked. Review fix, finding 8d: a long list is one bubble per bank; in private mode it stays one locked message.)
  {
    // (Money talk, 1 Dec 2026: the bank is read again first, so the figure is the bank's newest; see freshBalances.)
    const asked = accountsReply(state, raw, { now: c.now });
    if (asked) await freshBalances(c);
    const bal = asked ? accountsReply(state, raw, { now: c.now }) ?? asked : null;
    if (bal) {
      if (privateModeOn(state) || bal.length === 1) return sayLocked(c, 'balance', 'reply', bal.join('\n\n'));
      for (const bubble of bal) await sayLocked(c, 'balance', 'reply', bubble);
      return;
    }
  }

  // 4a. Task 13.2 (RUNWAY_ENABLED=1 only; run 8, question 167: its own switch): "I've got £120 until the 15th", "£80 has to last till Friday" and, here only, a bare
  //     "£120 until Friday" get the engine's daily figure in one line; nothing is logged or stored. A sentence with a spending word stays a
  //     spend (runwayTurn returns null and the rules read it as before). Unset, runwayOn is false and nothing is read.
  if (runwayOn()) { const rw = runwayTurn(state, raw, { now: c.now, timeZone: timeZoneFor(state.profile), currency: currentCurrency(), bare: true }); if (rw) return say(c, rw.reply.includes('?') ? 'question' : 'reply', rw.reply); }
  // 4b. Task 12.2 (CATEGORY_PLAN_ENABLED=1 only): "build my budget from my spending" (read back, "Use this?"), "how's food" (against the
  //     saved target). Unset, planTurn returns false before reading anything.
  { const noBudget = budgetRemoveReply(state, raw); if (noBudget) return say(c, 'reply', noBudget); } // hardening round 3 (rig T3 BANK-4)
  // (Hardening round 4, rig R3-T3 PLAN-3: worked out before planTurn, which now answers "how's food" with no plan itself, so the
  // offer still rides that answer.)
  // (Review fix, finding 4: a model's rewrite runs as a pure "show me": it never opens the plan offer's yes/no.)
  if (!c.rewritten && planOfferDue(state, raw, snap, c.now)) c.planOffer = true;
  if (await planTurn(state, raw, { snap, now: c.now, say: (kind, text) => say(c, kind, text) })) return;
  // 4c. Task 12.3 (CATEGORY_PLAN_ENABLED=1 and a plan saved only): "any suggestions" gets the engine's suggestion or one line saying
  //     there is nothing to change. Otherwise planSuggestTurn returns false before anything is said and the text is routed as before.
  if (await planSuggestTurn(state, raw, { snap, now: c.now, say: (kind, text) => say(c, kind, text) })) return;
  // 4d. Run 8, question 175 (CATEGORY_PLAN_ENABLED=1 only): "how's food" with no plan in use may carry the one offer to build a plan
  //     (asked once, through the ask-once ledger; worked out just before planTurn above). Unset, planOfferDue is false.

  // 5 to 8.
  // Hardening A7 (LLM-7), always on: "should i pay off my overdraft or build savings first?", "is gold a good buy right now": a money
  // product or debt asked as advice gets the can't-advise line here, before the code answers (transfers, spending) or any model.
  if (isAdviceAsk(raw)) { c.offerNext = SEE_MONTH_COMMAND; return say(c, 'reply', copy.cantAdvise(adviceCountry(c.state))); }
  // Owner test, 16 Nov 2026: "what did I get at Tesco" lists the saved receipt's items (MEDIA_ENABLED keeps receipts; null otherwise).
  const basketItems = basketItemsReply(raw, state);
  if (basketItems) return sayLocked(c, 'payments', 'reply', basketItems); // (security S4.4: a shop's items with their amounts)
  // OPEN_CHAT_ENABLED, owner 16 Nov 2026: moving money (to people, between own accounts, into savings) is answered by code, not a model.
  const transfers = openChatOn() ? transferReply(raw, state, snap) : null;
  if (transfers) return sayLocked(c, 'payments', 'reply', transfers); // (security S4.4: single payments)
  // Polish run (rig B row 31): "when is rent due", "how much is my phone bill", "is rent paid yet": that one bill, from the engine.
  const oneBill = billReply(raw, state, snap);
  if (oneBill) { c.readOnly = true; return say(c, 'reply', withNoteLine(oneBill, noteLineFor(state, raw, c.now))); }
  const transactionAnswer = spendingQuery(raw, snap, state);
  if (transactionAnswer) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', transactionAnswer); } // (security S4.4: the biggest single payment, shop and amount)
  // OPEN_CHAT_ENABLED: "list everything I spent this week" gets every item by day, from the records (code, not a model).
  // Owner, 30 Nov 2026 (Lunch Flow): "what can you tell me about my Chase": that bank's balance, latest payments, month and subscriptions.
  const overview = bankOverviewReply(raw, state, snap, c.now);
  if (overview) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', overview); }
  const spendList = openChatOn() ? spendListReply(raw, state, snap) : null;
  if (spendList) { c.readOnly = true; return sayLocked(c, 'payments', 'reply', spendList); } // (security S4.4: every payment, shop and amount)
  // Hardening A5 (LLM-1, LLM-5), always on: a request no feature took to pay someone, link a bank or set a reminder, or one that is not
  // about money (a poem, a joke, a website), gets one fixed line here, before any model can claim it was done or write it.
  // (Polish run, rig A row 38: "asdfgh" is no words at all: the plain not-sure line by rule, never a model's money-only reply.)
  // Money talk (owner, 1 Dec 2026): a pay request with the person or the amount missing ("pay jay when I'm home", "can you send 20")
  // asks for the other piece and reads the answer (state.sendAsk), never 'To pay Jay, say "send £12 to Jay"'.
  if (lettable(state.flow) && !state.profile.paused && !c.images && canSend(state, c.deps)) {
    const payAsk = payAskOpen(raw, state.goals.filter((g) => g.status === 'active' || g.status === 'paused').map((g) => g.name));
    if (payAsk?.name && payAsk.amountMinor && (await runAction(c, { kind: 'send', sentence: `send ${formatExact(payAsk.amountMinor)} to ${payAsk.name}` }))) return;
    if (payAsk?.name && !payAsk.amountMinor) { state.sendAsk = { name: payAsk.name, at: nowIso(c) }; return say(c, 'question', actionCopy.sendHowMuch(payAsk.name)); }
    if (payAsk?.amountMinor && !payAsk.name) { state.sendAsk = { name: '', amountMinor: payAsk.amountMinor, at: nowIso(c) }; return say(c, 'question', actionCopy.sendWho(formatExact(payAsk.amountMinor))); }
  }
  const deflected = deflection(raw, state.goals.filter((g) => g.status === 'active' || g.status === 'paused').map((g) => g.name)) ?? offMoney(raw) ?? (rr.intent.type === 'unknown' && gibberish(raw) ? copy.notSure() : null);
  if (deflected) return say(c, 'reply', deflected);
  // Run 10 task 28 (CONVO_TOPIC_ENABLED=1 only; unset, topicStep returns false before reading anything): a kept subject opened, or a
  // reply read against it. After every earlier step, so a waiting question, a flow, a split, a find, memory and balance win.
  if (await topicStep(c, raw, rr, snap, !!waiting || !!open, topicOwns)) return;
  // Hardening C10 (UX-17, rig T5): "j'ai dépensé 12 pour le déjeuner" got a menu of guesses. Plainly another language: one line.
  if (rr.confidence < RULES_SURE && NOT_ENGLISH.test(normaliseText(raw))) return say(c, 'reply', interruptCopy.englishOnlyLine());
  await dispatch(c, raw, rr, snap);
}

/** Hardening round 4: Stash's last message was about paying for Stash (a "cancel" then is about that, billingText.ts). */
function billingAsked(state: UserState): boolean {
  const last = state.outbox[state.outbox.length - 1];
  return !!last && /\b(?:subscri|Stash Pro|trial|billing|pay link|£\d+(?:\.\d\d)? a (?:month|year))/i.test(last.text);
}

/** Hardening round 4: a split said with no amount and nobody named ("I split a pizza", "we split the bill", "split the taxi"). */
const SPLIT_NO_AMOUNT = /^(?:i |we |i'?ve |we'?ve |just |so )*(?:split|shared) (?:the |a |an |our )(?!.*\b(?:with|between|and|difference|shift|shifts|screen|second|pea|peas|ends|up|time|decision|vote|personality)\b)[a-z][a-z ]{1,30}$/;

/** Hardening C10: words that only another language uses (French, Spanish, German, Portuguese, Italian), never an English sentence. */
const NOT_ENGLISH = /(?<![\p{L}'])(?:j'ai|je suis|dépensé|pour le|pour la|déjeuner|combien|merci beaucoup|gasté|gastado|gaste|cuánto|cuanto|para el|ausgegeben|wie viel|für das|gastei|quanto|ho speso|per il|pranzo|bonjour|hola|gracias|danke)(?![\p{L}])/u;

// ---------------------------------------------------------------------------
// Run 10 task 28: a kept subject (CONVO_TOPIC_ENABLED=1 only)
// ---------------------------------------------------------------------------

/** Intents that are answered as themselves even mid-subject (a spend log, a goal with a figure, a status question...). */
const TOPIC_PASS = new Set<Intent['type']>(['unknown', 'answer', 'confirm', 'decline', 'smalltalk', 'explain']);

/**
 * Opens a subject ("I want to go to Dubai") or reads a reply against the kept one ("in March", "about £1000", "can I afford it").
 * True when it answered. FAIL-SAFE (a user's sentence): nothing here logs or saves anything (a goal only through the goal flow and its
 * own yes); a sure request of its own, money in, owed or held, a bill, bank details and anything with a waiting question or an open flow
 * are routed exactly as before, and the subject stays.
 */
async function topicStep(c: Ctx, raw: string, rr: Rules, snap: Snapshot, waiting: boolean, owned = false): Promise<boolean> {
  if (!topicOn() || waiting || c.state.flow || c.images) return false;
  const { state } = c;
  if (topicHandsOff(raw, state.topic, snap.today, costJustAsked(c))) return false; // review round 1: spends, goals, splits, status questions go on as before
  // (`owned`: a correction of the subject's price or time, topicOwnsCorrection; the rules may read "actually £1,200" as a spend.)
  if (!owned && rr.confidence >= RULES_SURE && !TOPIC_PASS.has(rr.intent.type)) return false;
  if (hasBankDetails(raw)) return false; // never to a model, never a price: the rules answer it as before
  const notSpend = rr.notSpend?.kind;
  if (notSpend && notSpend !== 'answer' && notSpend !== 'plan' && notSpend !== 'regular') return false;
  const t = normaliseText(raw);

  // 1. A new subject, from rules only. A find sentence stays a find; the same subject named again ("Dubai in June") updates it.
  const opening = readOpening(raw, snap.today);
  if (opening && !readFindSentence(raw, { names: [], state })) {
    const kept = state.topic;
    if (kept && sameSubject(kept, opening)) {
      if (opening.when) kept.when = opening.when;
      return topicNext(c, kept, snap);
    }
    state.topic = newTopic(opening, raw, c.now);
    // (Intent push, 20 Nov 2026: said by code, never a model: a model given the person's other goals answered with one of them.)
    await say(c, 'reply', topicCopy.opening(state.topic, { asked: /\?\s*$/.test(raw.trim()) || /^(?:can|could|should|would|will|is|am|do)\b/i.test(raw.trim()) }));
    noteTopicAsked(c, state.topic);
    return true;
  }

  // 2. A reply read against the kept subject: any reply while it is live, only one that points at it while it is kept.
  const topic = state.topic;
  if (!topic) return false;
  const live = topicLive(topic, c.now);
  const when = whenAnswer(raw, snap.today);
  // (Intent push, 20 Nov 2026: "about 1500" or "800" straight after "Roughly how much will it cost?" is that cost in their money; a bare
  // number anywhere else is never read as a price.)
  const price = priceAnswer(raw) ?? (costJustAsked(c) ? bareCost(raw) : null);
  const range = !price && !when ? costRange(raw) : null;
  const pointed = pointsAt(raw, topic, !!(when || price || range));
  if (!live && !pointed) return false;
  const last = lastSent(state);
  const onTopic = !last || last.id === topic.outId;
  // FAIL-SAFE: a bare reply joins the subject only when Stash's last message was about it, or asked nothing at all: an unrelated
  // question Stash asked since ("How much is your rent?") keeps its own answer.
  if (!pointed && !onTopic && !!last && /\?[\s"'”’)\p{Extended_Pictographic}]*$/u.test(last.text.trim())) return false;

  // The goal offer ("Want me to make it a savings goal?"): yes starts the goal flow with the subject as its seed (it asks before saving).
  // (Merge M6, finding 4: the yes or no is the one reader's. Only a plain yes starts the goal and only a plain no declines it; a doubtful
  // "yes 👎" or "yes can you wait" starts nothing and is read on as itself.)
  const rdTopic = readReply(raw);
  if (topic.asked === 'goal' && onTopic && rdTopic.lead !== null && rdTopic.kind === 'plain') {
    topic.asked = undefined;
    touchTopic(topic, c.now);
    if (rdTopic.lead === 'decline') { await sayTopic(c, topic, topicCopy.GOAL_DECLINED); return true; }
    await startGoal(c, snap, { name: topic.label, target: topic.costMinor, ...(topic.when?.day ? { targetDate: topic.when.day } : {}) });
    return true;
  }
  if (range) {
    topic.asked = 'cost';
    touchTopic(topic, c.now);
    await sayTopic(c, topic, topicCopy.whichCost(range));
    return true;
  }
  // A sure spend in its own right ("£20 lunch") answering Stash's question about WHEN is not the subject's price: it goes on as before.
  if (price && topic.asked !== 'cost' && !pointed && !owned) {
    const plain = parseRules(raw, { today: snap.today });
    if (plain.intent.type === 'log_spend' && plain.confidence >= RULES_SURE) return false;
  }
  if (price) {
    if (price.pence > threshold('amount_cap')) { touchTopic(topic, c.now); await sayTopic(c, topic, topicCopy.COST_TOO_LARGE); return true; }
    topic.costMinor = price.pence;
    if (price.per) topic.per = price.per; else delete topic.per;
  }
  if (when) topic.when = when;
  if (ASKS_SAVE.test(t) && topic.costMinor !== undefined) {
    topic.asked = undefined;
    topic.goalOffered = true;
    touchTopic(topic, c.now);
    await startGoal(c, snap, { name: topic.label, target: topic.costMinor, ...(topic.when?.day ? { targetDate: topic.when.day } : {}) });
    return true;
  }
  if (price || when || pointed || ASKS_AFFORD.test(t) || ASKS_SAVE.test(t)) return topicNext(c, topic, snap);

  // 3. A reply that fills nothing ("with my mates", "not sure yet"), straight after Stash spoke about the subject: the model answers
  //    with the thread and the subject; with no model, one line that keeps the subject going (never the "Did you mean" menu). A reply
  //    the rules read as something of their own ("thanks", "yes" with no model, "why") goes on as before.
  if (!onTopic || CANCEL.test(t)) return false;
  if (rr.intent.type === 'smalltalk' || !(rr.confidence < ACT_ABOVE || THREAD_INTENTS.has(rr.intent.type))) return false;
  const line = topic.costMinor === undefined ? topicCopy.KEEP_GOING : topicCopy.costKnown({ label: topic.label });
  if (c.deps.llm) {
    await topicModel(c, raw, snap, line);
    noteTopicAsked(c, topic);
    return true;
  }
  if (rr.intent.type !== 'unknown' && rr.confidence >= ACT_ABOVE) return false;
  touchTopic(topic, c.now);
  await sayTopic(c, topic, line);
  return true;
}

/** Words that make a text its own request, never a reply about the subject: a split, a goal, saving. */
const OWN_REQUEST = /\b(?:split|splitting|save|saving|goal|pot)\b/;
/** Filler and correction words a pure price or time reply may carry ("actually £1,200", "sorry, £900", "make that June"). */
const SLOT_FILLER = /\b(?:actually|sorry|i meant|meant|no|oh|ok|okay|so|well|make (?:it|that)|change (?:it|that)(?: to)?|what about|how about|and if (?:i|we) (?:went|go|going)|instead|maybe|probably|about|around|roughly|like|ish|or so|all in|in total|total|it'?s|its|it|is|will be|it'?ll be|would be|be|cost|costs|the|trip|a|an|for|in|by|of|to|on|at|this|next|weeks?|months?|days?|grand|k|quid|pounds?|naira)\b/g;

/**
 * Run 10 review round 1 (findings 1 and 2): a text the subject must leave alone, whatever time phrase or figure is in it. A spend, money
 * held, a bill or pay (router SPEND_WORDS, HELD_MONEY, OWN_LINE), a split, a goal or saving, or anything the rules read on its own (no
 * ask-back) as a sure request of another kind (a spend log, a goal, a status or balance question) is routed exactly as before, unless it
 * is only a price or a time with filler or correction words ("actually £1,200": the rules read that as a spend labelled "actually").
 * "how long would I need to save for it" stays the subject's (ASKS_SAVE, pointing at it).
 * FAIL-SAFE (a user's sentence): when in doubt the text is NOT the subject's, so a real spend is always logged as before.
 */
/** Open item B1: things bought day to day, never the cost of a trip or a big purchase. */
const EVERYDAY_BUY = /\b(?:lunch|breakfast|brunch|dinner|tea|coffee|coffees|latte|snacks?|sandwich|meal deal|takeaway|pint|pints|drinks?|groceries|grocery|food shop|petrol|fuel|parking|uber|taxi|cab|bus fare|haircut)\b/;
/** Parts of a trip's cost: with one of these the amount is still the subject's cost ("flights and dinner £900"). */
const TRIP_PART = /\b(?:flights?|hotels?|accommodation|airbnb|tickets?|visa|trip|holiday|all in|in total|altogether|spending money)\b/;

function topicHandsOff(raw: string, topic: ConversationTopic | undefined, today: IsoDay, costAsked = false): boolean {
  const t = normaliseText(raw);
  if (topic && ASKS_SAVE.test(t) && pointsAt(raw, topic, false) && !SPEND_WORDS.test(t)) return false;
  if (SPEND_WORDS.test(t) || HELD_MONEY.test(t) || OWN_LINE.test(t) || OWN_REQUEST.test(t)) return true;
  // Review round 2: Stash's last message asked what the live subject will cost, and the reply has no spending, held-money, bill or
  // request word ("about £1000 for flights and hotel", "hotel £600"): it is that cost, never a spend log. FAIL-SAFE (a user's
  // sentence): logged nothing; the worst case is a wrong price said back, which the person can correct.
  // Open item B1: "£20 lunch" straight after "Roughly how much will it cost?" is the person's lunch, not the trip: an everyday buy named
  // with no trip word (flights, hotel, tickets) is handed off and logged as usual. "hotel £600" and "about £1000" stay the cost.
  if (costAsked && EVERYDAY_BUY.test(t) && !TRIP_PART.test(t)) return true;
  if (costAsked) return false;
  const plain = parseRules(raw, { today });
  if (plain.confidence < RULES_SURE || TOPIC_PASS.has(plain.intent.type)) return false;
  return !onlySlot(t, topic);
}

/** Run 10 review round 2: the live subject's cost is what Stash's last message asked (that message was about the subject). */
function costJustAsked(c: Ctx): boolean {
  const topic = c.state.topic;
  if (!topic || topic.asked !== 'cost' || !topicLive(topic, c.now)) return false;
  const last = lastSent(c.state);
  return !last || last.id === topic.outId;
}

/** The text is only a price or a time (and filler or the subject's own name): nothing else is said in it. */
function onlySlot(t: string, topic: ConversationTopic | undefined): boolean {
  const months = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|sept|christmas|xmas|summer|spring|autumn|winter|easter)\b/g;
  let rest = t.replace(/[£₦$€]\s?\d[\d,]*(?:\.\d+)?k?/g, ' ').replace(/\b\d[\d,]*(?:\.\d+)?\b/g, ' ').replace(months, ' ');
  for (const w of (topic?.label ?? '').toLowerCase().split(/\s+/)) if (w.length > 2) rest = rest.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), ' ');
  rest = rest.replace(SLOT_FILLER, ' ').replace(/[^\p{L}]+/gu, ' ').trim();
  return rest.length === 0;
}

/** A live subject that Stash's last message was about, and a reply that gives a price or a time: the subject's correction, not a spend's. */
function topicOwnsCorrection(c: Ctx, raw: string, snap: Snapshot, waiting: boolean): boolean {
  const topic = c.state.topic;
  if (!topicOn() || !topic || waiting || c.state.flow || !topicLive(topic, c.now)) return false;
  if (topicHandsOff(raw, topic, snap.today, costJustAsked(c))) return false;
  const last = lastSent(c.state);
  if (last && last.id !== topic.outId) return false;
  const price = priceAnswer(raw);
  const when = whenAnswer(raw, snap.today);
  return (price !== null || when !== null) && (topic.asked === 'cost' || pointsAt(raw, topic, true));
}

/** The next thing about the subject: the cost answer once the cost is known; otherwise Stash asks the one missing thing itself (no model). */
/**
 * Run 10 (Phase 29 journey 3): Stash asked the subject's cost (or when), then a receipt photo opened "Add this £15.20 to today's
 * spending?" (flow receipt_log). A reply that is only a price (or a time) is the subject's answer, not the receipt's: before this, the
 * receipt flow dropped its question and the rules offered "1 Log £1,000 you spent" (one tap logged the trip's price as spending).
 * Taken only when: the switch is on, the subject is live and asked 'cost' or 'when', its question is the message just before the
 * receipt's, the text is not a yes, no or option number, and it is no spend, goal, split or status request (topicHandsOff). The subject
 * answers WITHOUT the goal offer (so the next "yes" is plainly the receipt's), then the receipt question is asked again and stays open.
 * FAIL-SAFE (a user's sentence): nothing is logged; a yes / no / spend goes to the receipt or the spend log exactly as before.
 */
async function topicBesideFlow(c: Ctx, raw: string, rr: Rules, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const topic = state.topic;
  const flow = state.flow;
  if (!topicOn() || !topic || flow?.type !== 'receipt_log' || c.images || !topicLive(topic, c.now)) return false;
  if (topic.asked !== 'cost' && topic.asked !== 'when') return false;
  if (rr.intent.type === 'confirm' || rr.intent.type === 'decline' || (rr.intent.type === 'answer' && !!rr.intent.optionKey)) return false;
  const out = state.outbox;
  const asked = out[out.length - 1];
  if (out.length < 2 || out[out.length - 2].id !== topic.outId || !/\?\s*$/.test(asked.text.trim())) return false;
  if (hasBankDetails(raw) || topicHandsOff(raw, topic, snap.today, topic.asked === 'cost')) return false;
  const price = priceAnswer(raw);
  const when = whenAnswer(raw, snap.today);
  if (!price && !when) return false;
  if (price && price.pence > threshold('amount_cap')) return false;
  if (price) { topic.costMinor = price.pence; if (price.per) topic.per = price.per; else delete topic.per; }
  if (when) topic.when = when;
  await topicNext(c, topic, snap, { offer: false });
  // The receipt's own question again (its last sentence), and its flow kept open with a fresh clock.
  const question = asked.text.trim().split(/(?<=[.!?])\s+/).pop() ?? asked.text.trim();
  await say(c, 'reply', question);
  state.flow = { ...flow, at: nowIso(c) };
  return true;
}

async function topicNext(c: Ctx, topic: ConversationTopic, snap: Snapshot, o: { offer?: boolean } = {}): Promise<boolean> {
  touchTopic(topic, c.now);
  if (topic.costMinor === undefined) {
    topic.asked = 'cost';
    await sayTopic(c, topic, topicCopy.ASK_COST);
    return true;
  }
  // (Production readiness R4-3: what is left this week is kept to the money in their current accounts, as everywhere else.)
  const capped = capByBalance(c.state, snap.day);
  let text = costReply(topic, { weekBudget: snap.plan.budget, remainingWeek: capped.day.remainingWeek, daysLeft: snap.day.daysLeftIncludingToday });
  if (capped.cap !== undefined && costUsesWeekLeft(topic)) { text = `${text}\n${balanceCopy.balanceCapLine(capped.cap)}`; c.locked = 'balance'; }
  topic.asked = undefined;
  // Owner question 9 (TOPIC_GOAL_OFFER): once per subject, never for a regular cost, never on a reply that already asks something.
  if (TOPIC_GOAL_OFFER && o.offer !== false && !topic.goalOffered && !topic.per && !text.includes('?')) {
    const offered = `${text} ${topicCopy.GOAL_OFFER}`;
    if (offered.length <= limitFor('reply')) { text = offered; topic.goalOffered = true; topic.asked = 'goal'; }
  }
  await sayTopic(c, topic, text);
  return true;
}

/** Stash says something about the subject: the subject notes it as its last message (topic.outId). */
async function sayTopic(c: Ctx, topic: ConversationTopic, text: string): Promise<void> {
  await say(c, 'reply', text);
  const said = c.sent[c.sent.length - 1];
  if (said) topic.outId = said.id;
}

/** The model answers about the subject (guarded, with the thread and the subject in its context); a missing or refused answer sends `fallback`. */
async function topicModel(c: Ctx, raw: string, snap: Snapshot, fallback: string): Promise<void> {
  if (openChatOn()) {
    if (await openAnswer(c, raw, snap)) return;
    return say(c, 'reply', fallback);
  }
  return llmOrTemplate(c, raw, snap, [], fallback, 'open');
}

/** What Stash's message this turn asked about the subject (its own words or the model's), so the next reply is read against it. */
function noteTopicAsked(c: Ctx, topic: ConversationTopic): void {
  const said = c.sent[c.sent.length - 1];
  const asked = said ? askedIn(said.text) : undefined;
  if (asked) topic.asked = asked; else delete topic.asked;
  if (said) topic.outId = said.id;
  touchTopic(topic, c.now);
}

// ---------------------------------------------------------------------------
// Steps 3 to 6: rules, LLM, "did you mean", execute
// ---------------------------------------------------------------------------

async function dispatch(c: Ctx, raw: string, first: Rules, snap: Snapshot): Promise<void> {
  const { deps, state } = c;
  let rr: Rules = first;
  // Owner phone test, 17 Nov 2026 (brain/commands.ts, safety rule 6): the classifier's rewrite is used only when a fixed handler took it
  // before this point or the rules are now sure of it. Otherwise nothing is said here and the person's own text is answered as before.
  if (c.rewritten && (first.confidence < RULES_SURE || first.intent.type === 'unknown' || first.notSpend || first.unsure || first.intent.type === 'answer'
    || first.intent.type === 'confirm' || first.intent.type === 'decline' || first.intent.type === 'smalltalk')) { c.commandMiss = true; return; }

  // The text has an amount that is not a spend (a bill, money in, a plan...): never logged, never sent to a model to guess at; one line says why.
  // Conversation memory: "It costs £1000" answering Stash's "What's the plan cost-wise?" about the person's own question is the price
  // of THAT thing: it gets an afford answer, not the stand-alone "haven't counted" line. Nothing is logged either way. Only when the
  // rules did not read it as money in, money owed, or a spend with a doing word (a regular cost is allowed: "£40 a month").
  // (Polish run, rig A row 18: a goal top-up the rules read, "put £20 into holiday", is never the price of the question asked back about.)
  // (Conversation push, own eval: "put £20 into holiday" after a model reply ending "Keep both goals running?" was read as a price and
  // answered "Spending £20 fits". A top-up the rules read surely, naming a goal of theirs, is that top-up as before, never a price.)
  if (c.askedBack && !(first.intent.type === 'goal_add_money' && first.confidence >= RULES_SURE && !!first.intent.goalName)) {
    const kind = first.notSpend?.kind;
    const rulesAllow = !kind || kind === 'answer' || kind === 'plan' || kind === 'regular';
    // Open item B1: "£20 lunch" is the person's lunch, never the price of the thing asked about (topicHandsOff's own rule).
    const everyday = EVERYDAY_BUY.test(normaliseText(raw)) && !TRIP_PART.test(normaliseText(raw));
    const price = rulesAllow && !everyday ? priceAnswer(raw) : null;
    if (price && (kind !== 'regular' || price.per)) return answerPrice(c, raw, price, c.askedBack, snap);
  }
  // Open item B1: read as an answer only because a cost was just asked: read alone, "£20 lunch" is a spend, and it is logged as one.
  if (first.notSpend?.kind === 'answer' && EVERYDAY_BUY.test(normaliseText(raw)) && !TRIP_PART.test(normaliseText(raw))) {
    const alone = parseRules(raw, { today: snap.today });
    if (!alone.notSpend && alone.intent.type === 'log_spend') { first = alone; rr = alone; }
  }
  // Fix round 1 (review finding 3): a negative spend the rules do not read as one ("i won't spend £20 on shoes", "can't spend £20
  // today") gets the plain "haven't logged anything" line, as the rules' own log_spend did before, never "not sure what you mean".
  // (A question, "can't I spend £20 on shoes", and anything about affording, keep their own answers.)
  if (first.intent.type === 'unknown' && !first.notSpend && !isOpenQuestion(raw) && !/\bafford\b/i.test(raw) && moneyMentions(raw).length > 0 && spendNegated(raw)) return say(c, 'reply', copy.NOTHING_LOGGED);
  // Hardening round 5 (rig R4-T1 GOAL-9, GOAL-10): "buy a new phone", "I want a new phone, around £600": a wish, not a goal's name, a
  // plan to spend or a model's guess. Answered by rule with the way to save for it; nothing logged, no goal started. A goal being set up
  // waits (routeParked: the reply asks something, so the draft is kept as it was).
  {
    const w = rr.intent.type === 'unknown' || rr.confidence < ACT_ABOVE || first.notSpend?.kind === 'plan' ? buyingWish(raw) : null;
    if (w) {
      state.wishAsk = { item: w.item, ...(w.amount !== undefined ? { amount: w.amount } : {}), at: nowIso(c) };
      return say(c, 'question', notSpendCopy.wish(w.item, money(w.amount ?? 30000)));
    }
  }
  // Hardening C17 (rig T2 SPLIT-3): "split £60 dinner" (nobody named) is never a £60 spend: who with, or with splitting off the can't-split
  // line. Nothing logged. A sentence naming people ("with Jay", "between us") is splitTurn's, or read as before with splitting off.
  {
    const t = normaliseText(raw);
    const m = /^(?:please |can you |let'?s |lets |i want to |i wanna )?split (?:the |a |my |this |that )?(.*)$/.exec(t);
    const amount = m ? amountOf(raw) : null;
    if (m && amount !== null && !/\b(?:with|between|ways|each|shift|pea|banana)\b/.test(m[1])) {
      const what = m[1].replace(/[£₦$€]?\s?\d[\d,]*(?:\.\d{1,2})?(?:p|k| quid| pounds?)?/g, ' ').replace(/\b(?:on|for|the|a|bill|with|between|and|me)\b.*$|\b(?:on|for|the|a|bill)\b/g, ' ').replace(/\s+/g, ' ').trim();
      // Hardening round 3 (rig T2 SPLIT-4/5/7, T4 LEAVE-8): the "who with?" stays open for a short while (state.splitAsk, read only by
      // splitTurn), so a bare name next ("Jay", "Jay and Sam") finishes the split read-back and "cancel" closes it.
      if (splitOn()) state.splitAsk = { totalMinor: amount, ...(what ? { label: what } : {}), at: nowIso(c) };
      return say(c, splitOn() ? 'question' : 'reply', splitOn() ? notSpendCopy.splitWho(amount, what) : notSpendCopy.splitOff(amount, what));
    }
    // Hardening round 4 (item 1, rig R3-T2 SPLIT-10): "I split a pizza", "we split the bill" (no amount, nobody named) is never a set-up
    // answer and never the bills list: how much and who with is asked in one line. Nothing logged.
    if (splitOn() && amountOf(raw) === null && SPLIT_NO_AMOUNT.test(t.replace(/[.!]+$/, ''))) return say(c, 'question', notSpendCopy.splitHowMuchLine());
  // Hardening C17 (rig T2 SPLIT-5): "Jay paid 10" with no split or IOU for Jay: paid back, or bought something? Asked; nothing logged.
  { const paid = someonePaid(raw); if (paid) return say(c, 'reply', notSpendCopy.whoPaid(paid.name, paid.amount)); }
  // Terra fix (20 Nov 2026, T4#29): "my wife spent 60 on our joint card on clothes": the household's money, so asked (yes counts it).
  if (first.notSpend?.kind === 'someone_else' && first.notSpend.amount && JOINT_MONEY.test(normaliseText(raw))) {
    const label = jointLabel(raw);
    const intent: Extract<Intent, { type: 'log_spend' }> = { type: 'log_spend', amount: first.notSpend.amount, ...(label ? { label, category: guessCategory(label) } : {}) };
    c.state.flow = { type: 'clarify', originalText: label ? `spent ${formatExact(intent.amount)} on ${label}` : raw, options: [intent], attempts: 0, at: nowIso(c), confirm: true };
    return say(c, 'question', notSpendCopy.jointCardAsk(formatExact(intent.amount), label));
  }
  // Terra round 2 (R7): "got a refund of 30 from asos" with an ASOS spend they logged with Stash: offered off that spend (a yes changes
  // it, with undo); anything else is the money-in line as before.
  if (first.notSpend?.kind === 'money_in' && first.notSpend.amount && /\brefund/.test(normaliseText(raw)) && (await refundOfferTurn(c, raw, first.notSpend.amount))) return;
  if (first.notSpend?.kind === 'money_in' && first.notSpend.amount) { const line = moneyInLine(raw, first.notSpend.amount); if (line) return say(c, 'reply', line); }
  if (first.notSpend) return say(c, 'reply', copy.notASpend(first.notSpend.kind, { amount: first.notSpend.amount }));
  }

  // Hardening round 3 (rig T1 SPEND-8): "lunch 12" (a thing bought day to day and a bare figure, nothing else) is asked about, never
  // logged on a guess and never lost: "Log £12 on lunch? Reply yes or no."
  if (rr.intent.type === 'unknown' || rr.confidence < ACT_ABOVE) {
    // (Only the thing then the figure, and the thing is nothing but an everyday buy: "3 pints" is a count, "lunch yesterday 8.99" is a day.)
    const short = /^([a-z][a-z ]{1,24}?) (\d{1,4}(?:\.\d{1,2})?)$/.exec(normaliseText(raw).replace(/[.!]+$/, '').trim());
    const label = short?.[1];
    const figure = short?.[2];
    if (label && figure && EVERYDAY_BUY.test(label) && label.replace(new RegExp(EVERYDAY_BUY.source, 'g'), '').trim() === '' && Number(figure) > 0) {
      const amount = Math.round(Number(figure) * 100);
      if (await askBeforeSaving(c, raw, { type: 'log_spend', amount, label, category: guessCategory(label) as Category })) return;
    }
  }
  // Hardening round 3 (rig T5 EDGE-26): "Bill paid me" with no amount, and no split or IOU for Bill: how much is asked; nothing saved.
  { const who = /^([A-Z][a-z'-]{1,20}) (?:paid|sent|gave|transferred|repaid) me(?: back)?$/.exec(raw.trim().replace(/[.!]+$/, '')); if (who && !/^(?:I|It|He|She|They|We|You|Someone|Somebody|Mum|Dad)$/.test(who[1])) return say(c, 'reply', notSpendCopy.paidHowMuch(who[1])); }

  // Hardening round 3 (rig T5 EDGE-2): a long text (over 30 words, or over 200 characters) that ends in a spend ("…spent 12 on lunch") is
  // never logged from the whole text (its label was made of the filler): the spend is read from its last sentence alone and asked about.
  {
    const norm = normaliseText(raw);
    if (norm.length > 200 || norm.split(' ').length > 30) {
      const tail = /\b(?:i |i've |ive )?(?:spent|paid|bought)\b[^.!?\n]{0,60}$/.exec(norm.slice(-120).trim().replace(/[.!]+$/, ''));
      const read = tail ? parseRules(tail[0], { today: snap.today }) : null;
      if (read && read.intent.type === 'log_spend' && read.confidence >= RULES_SURE) {
        c.state.flow = { type: 'clarify', originalText: tail![0], options: [read.intent], attempts: 0, at: nowIso(c), confirm: true };
        return say(c, 'question', notSpendCopy.longSpendAsk(read.intent.amount, read.intent.label));
      }
      if (first.intent.type === 'log_spend') return say(c, 'reply', copy.notSure());
    }
  }
  // A shopping request must never be interpreted as money already spent, even
  // when search is temporarily disabled or no search key has been configured.
  if (!findOn() && readFindSentence(raw, { names: [], state })) {
    return say(c, 'reply', findNotYet()); // (hardening C11: "yet", not "right now")
  }

  // Terra fix (20 Nov 2026, T5#36, T5#13, T5#15): a conversion is no spend; "spent 0 on lunch" logs nothing and says so; "spent 12.345
  // on coffee" asks about the figure to the penny (the yes logs it). Nothing is logged without the person's yes.
  if (CONVERT_ASK.test(normaliseText(raw))) return say(c, 'reply', notSpendCopy.convertLine());
  // (Production readiness F, R8-5: the account's own sign too, so "spent ₦0" or "spent $0" gets the same line as "spent £0".)
  if (first.intent.type !== 'log_spend' && zeroSpendSaid(normaliseText(raw))) return say(c, 'reply', notSpendCopy.zeroSpendLine());
  if (first.unsure) {
    const longFig = /(?<![\d.,])(\d{1,6})\.(\d{3,4})(?![\d])/.exec(raw);
    if (longFig && (raw.match(/\d+(?:\.\d+)?/g) ?? []).length === 1) {
      const pence = Number(longFig[1]) * 100 + Math.round(Number(longFig[2]) / 10 ** (longFig[2].length - 2)); // (from the digits: 12.505 is £12.51)
      const read = pence > 0 ? parseRules(raw.replace(longFig[0], (pence / 100).toFixed(2)), { today: snap.today }) : null;
      if (read && read.intent.type === 'log_spend' && read.confidence >= RULES_SURE && !read.notSpend) {
        c.state.flow = { type: 'clarify', originalText: raw, options: [read.intent], attempts: 0, at: nowIso(c), confirm: true };
        return say(c, 'question', notSpendCopy.pennyAsk(formatExact(read.intent.amount), spendLabel(read.intent.label, raw)));
      }
    }
  }
  // An amount the rules cannot take as typed ('£10-15', '£ 1 500', 'tickets £40 each'): never sent to a model to guess a figure; the
  // not-sure line asks the person to say it again (task 8.6). FAIL-SAFE (a user's sentence): nothing logged.
  if (first.unsure) {
    // OPEN_CHAT_ENABLED: a shopping request with a range ("watches £200-£300") or a question is read by the model; a spend log stays
    // unsure (nothing logged), as before.
    if ((QUESTIONISH.test(raw) || mayBeShopping(raw)) && await openTurn(c, raw, snap)) return;
    return say(c, 'reply', copy.notSure());
  }

  // Hardening C10 (UX-10): nothing the rules could read and the text is only emoji (or a sticker's placeholder), or a short rude line. A
  // tapback already answered an emoji: no text. Otherwise one friendly line, or for rudeness one kind line; never a menu, never a model.
  if (rr.intent.type === 'unknown' && !c.images) {
    const small = smallTalk(raw);
    if (small === 'emoji') return tapbackSent(c, raw) ? undefined : say(c, 'reply', copy.emojiOnly(raw));
    if (small === 'rude') return say(c, 'reply', copy.rudeReply());
    // 3 Dec 2026: a bare laugh in words ("lol", "haha"). iMessage answers it with a tapback; WhatsApp cannot react, so it went to the
    // model and got a list of what Stash does, with figures nobody asked for. A smile back; never a model.
    if (BARE_LAUGH.test(normaliseText(raw))) return tapbackSent(c, raw) ? undefined : say(c, 'reply', '😄');
  }

  // Hardening round 6 X item 2 (rig R5-T5 EDGE-5): "12" with nothing open got "£0 spent today. £197 left this week." from the model. A
  // lone amount gets the rules' "did you mean" menu (log a spend / add to a goal), model or no model; the model is never asked about it.
  if (rr.specific && rr.intent.type === 'log_spend' && !c.images && isLoneAmount(raw)) return clarify(c, raw, rr);

  if (rr.confidence < RULES_SURE) {
    // Advice and "can I afford" are recognised by rules and never guessed at by a model.
    const topic = detectTopic(raw);
    if (topic && topic.kind !== 'open') return handleTopic(c, raw, topic, snap);

    // PRIVACY (run 7 tester, defect 4): a text holding a sort code with an account number, or a NUBAN, never goes to a model, in any
    // flag state: the rules alone answer it. Any other text goes masked (userTextForModel), as the providers mask it again.
    if (deps.llm && normaliseText(raw) && !rulesHaveTheAnswer(first) && !hasBankDetails(raw)) {
      // A text with an amount in it is most likely a spend log: the model gets the last message only (prompt.ts THREAD_TURNS).
      const ctx = buildChatContext(state, snap, [], amountOf(raw) !== null ? 'log' : 'classify');
      // Owner phone test, 17 Nov 2026: the names of their banks and accounts (no figure), so "my Chase" can be read; never in private mode.
      if (!ctx.ai?.privateMode) ctx.ai = { ...(ctx.ai ?? {}), accountNames: accountNamesOf(state) };
      // (Conversation push: a question questionTurn already had read is not sent to the model again; its read is used here.)
      // (Not when the read said "other", not a money question: the classifier, which knows the intents, reads it as before.)
      const result = c.classified !== undefined && !c.classified?.other ? c.classified : await watchedModel(c, () => deps.llm!.classify(userTextForModel(raw, ctx), ctx));
      // Owner phone test, 17 Nov 2026 (brain/commands.ts): "they meant this" from Stash's own catalogue, run through the rules once.
      // Review fix (17 Nov 2026, findings 4 and 5): only a 'show' command runs on the model's word, and only for a text that carries
      // nothing else (no amount, no request the rules read, no second request); anything else is at most offered ("Did you mean…?").
      // Say it how you like (20 Nov 2026, brain/actionWords.ts): an ACTIONS sentence ("send £20 to Jay") for a wording the rules missed,
      // checked in code (every figure and name typed by them) and run through that action's own step, with its read-back and yes.
      const action = result?.command && !c.rewritten ? checkActionSay(result.command, raw, { state, now: c.now, today: snap.today }) : null;
      if (action && result!.confidence >= COMMAND_SURE && (await runAction(c, action))) return;
      if (result?.command && !c.rewritten && !action) {
        let sentence = checkCommand(result.command, raw, state);
        // Second review (17 Nov 2026, finding 4): a change ('offer': cancel a goal, add a bank) is never offered for a text that negates
        // it ("don't cancel my holiday goal"), reports someone else's words ("my wife said cancel…") or asks what would happen if.
        if (sentence && commandRun(sentence) === 'offer' && notARequest(raw)) sentence = null;
        const direct = !!sentence && commandRun(sentence) === 'show' && !carriesMore(raw, first, snap.today, sentence);
        if (direct && result.confidence >= COMMAND_SURE && (await runCommand(c, sentence!))) return;
        // (Second review, the 80-sentence sweep: an 'offer' command goes in a menu only when the person's own words ground it.)
        if (sentence && commandRun(sentence) === 'offer' && !offerGrounded(sentence, raw, state)) sentence = null;
        if (sentence && result.confidence >= COMMAND_MAYBE) c.maybeCommand = sentence;
        // (An 'offer' command the model was sure of, for a text carrying nothing else: the "Did you mean…?" comes before any open answer.)
        if (sentence && commandRun(sentence) === 'offer' && result.confidence >= COMMAND_SURE && !carriesMore(raw, first, snap.today) && offerFirstFits(sentence, raw, state)) c.offerFirst = true;
      }
      let verified = result ? verifyLlm(result, raw, snap.today, latestAsked(state, c.now, FREE_TEXT_ANSWER_MS)) : null;
      // Hardening round 3: a text handled as itself (parked) is never a model's answer to the set-up question set aside.
      if (verified && c.parked && (verified.intent.type === 'answer' || verified.intent.type === 'confirm' || verified.intent.type === 'decline')) verified = null;
      if (verified && verified.intent.type !== 'unknown' && verified.confidence > rr.confidence) {
        rr = { ...verified, alternatives: first.alternatives };
      }
    }
    // Still unsure and it reads as a question: answer it from the context (LLM) or with what we know.
    // (Terra round 5, F2: "parts for the boiler 43 innit", a thing and an amount said as a statement, is a spend: read back below, never
    // the open answer, which answered it live as an afford question, "Spending £43 is more than the £32 you've got left today".)
    const statedSpend = topic?.kind === 'open' && !QUESTIONISH.test(raw) && !/\?/.test(raw) && !c.images && !state.flow && !first.notSpend && !first.unsure
      && !hasBankDetails(raw) && spendNet(raw, snap.today) !== null;
    if (topic && !statedSpend && (rr.confidence < ACT_ABOVE || rr.intent.type === 'unknown')) return handleTopic(c, raw, topic, snap);
  }

  if (rr.confidence < ACT_ABOVE || rr.intent.type === 'unknown') {
    // Conversation memory: a reply to Stash's own question about something they asked ("not sure yet", "with friends") is answered
    // by the model with the thread, not a "did you mean" menu of unrelated guesses.
    if (c.offerFirst && c.maybeCommand) return clarify(c, raw, rr);
    // Second review (live eval): "cancel my car goal and log lunch 8": two changes the rules read part by part are offered as a menu
    // (each asked or logged only when picked), never handed to the open answer (which said "Can't cancel goals or log spends").
    if (twoPartChanges(c, raw, snap.today)) return clarify(c, raw, rr);
    if (c.askedBack && deps.llm && !hasBankDetails(raw)) return handleTopic(c, raw, { kind: 'open' }, snap);
    // Terra round 3 (S2): one amount and a thing that nothing above took ("screwfix 43.20 for parts", "spent 20 of the cash on lunch") is a
    // spend in words nobody planned for: read back with a yes or no (brain/spendNet.ts), never refused and never guessed at by the open answer.
    // (Only when the rules read no spend at all: a spend they half read keeps its own "Did you mean" menu, as before.)
    const rulesSawSpend = [first.intent, ...(first.alternatives ?? []), rr.intent, ...(rr.alternatives ?? [])].some((x) => x.type === 'log_spend' || x.type === 'goal_add_money' || x.type === 'set_goal');
    const net = !c.images && !state.flow && !rulesSawSpend && !first.notSpend && !first.unsure && !hasBankDetails(raw) ? spendNet(raw, snap.today) : null;
    if (net && (await askBeforeSaving(c, raw, { type: 'log_spend', amount: net.amount, ...(net.label ? { label: net.label } : {}), ...(net.day ? { day: net.day } : {}) }))) return;
    if (await openTurn(c, raw, snap)) return;
    // No model and the rules found nothing worth offering: say what Stash can do (with an example), not a menu of guesses. A text
    // holding bank details was not read by a model either (above), so it gets the same line.
    // Owner phone test, 17 Nov 2026: with no model, words that point at something Stash can show ("does anyone owe me", "my accounts
    // thing") get those as a "Did you mean…?" (commands.ts suggestFor); still never the weak guesses.
    if ((!deps.llm || hasBankDetails(raw)) && !rr.specific) {
      if (!hasBankDetails(raw) && suggestFor(raw, state, 2, { strongOnly: !QUESTIONISH.test(raw) }).length > 0) return clarify(c, raw, { intent: { type: 'unknown' }, confidence: 0, source: 'rules' });
      return say(c, 'reply', copy.notSure());
    }
    return clarify(c, raw, rr);
  }
  // Conversation memory: "yeah", "no", "why?" straight after Stash asked back about their question answer THAT question: the model
  // reads them with the thread. "never mind" still closes it with the usual line.
  if (c.askedBack && deps.llm && THREAD_INTENTS.has(rr.intent.type) && !CANCEL.test(normaliseText(raw)) && !hasBankDetails(raw)) {
    return handleTopic(c, raw, { kind: 'open' }, snap);
  }
  // OPEN_CHAT_ENABLED: a question the rules were not sure of and the classifier only guessed at (a goal named "what did I spend
  // yesterday", a stray answer with nothing asked) is answered, never acted on. Logs, money into a goal and a goal with a figure still run.
  // OPEN_CHAT_ENABLED: "I need a present for my sister, around £40" reads to the rules as a goal; a buying sentence is offered to search first.
  // The same for a spend log with a buying word and no word saying it was spent ("got any ideas for running shoes, max £80").
  if ((rr.intent.type === 'set_goal' || (rr.intent.type === 'log_spend' && !SPENT_WORD.test(raw))) && SHOP_NOT_GOAL.test(raw) && await shopTurn(c, raw, snap)) return;
  const acts = rr.intent.type === 'log_spend' || rr.intent.type === 'goal_add_money' || (rr.intent.type === 'set_goal' && rr.intent.target !== undefined)
    || rr.intent.type === 'daily_on' || rr.intent.type === 'daily_off' || rr.intent.type === 'pause' || rr.intent.type === 'resume';
  const strayAnswer = rr.intent.type === 'answer' && !openQuestion(c.state, c.now) && !latestAsked(c.state, c.now, FREE_TEXT_ANSWER_MS);
  if (!acts && QUESTIONISH.test(raw) && (first.confidence < RULES_SURE || strayAnswer || (rr.intent.type === 'set_goal' && rr.intent.target === undefined)) && await openTurn(c, raw, snap)) return;
  // OPEN_CHAT_ENABLED: a status question that asked something the fixed line cannot answer ("food last month", "when do I get paid").
  // (Owner phone test, 17 Nov 2026: a plain ask for the goals list, "what am I saving for", is the fixed list, not a model's summary.)
  if (!c.rewritten && OPEN_STATUS.has(rr.intent.type) && needsOpenAnswer(raw) && !(rr.intent.type === 'goals_list' && goalsListAsk(normaliseText(raw)))
    && !(rr.intent.type === 'week_status' && WEEK_SPENT_ONLY.test(normaliseText(raw).replace(/[?!.]+$/, '').trim()))
    && await openAnswer(c, raw, snap)) return;
  // Second review (17 Nov 2026): a question is never a command. A spend or money into a goal is never saved from a text that negates
  // it ("dont put £20 into holiday", "i never spent 20 on lunch"), asks what would happen ("what if i put £20 into holiday"); someone
  // else's words ("my wife said put £20 into holiday") are asked about first.
  if (rr.intent.type === 'log_spend' || rr.intent.type === 'goal_add_money') {
    const act = speechAct(raw);
    if (rr.intent.type === 'log_spend' ? spendNegated(raw) : act.negated) return say(c, 'reply', rr.intent.type === 'log_spend' ? copy.NOTHING_LOGGED : copy.NOTHING_ADDED);
    // Fix round 2 (N5): "nearly spent £40", "I'd spend £20 on that", read as a spend by a model: no money was spent. The plan line.
    if (rr.intent.type === 'log_spend' && spendVerdict(raw) === 'not_done') return say(c, 'reply', copy.notASpend('plan', { amount: rr.intent.amount }));
    if (act.hypothetical) { if (await openTurn(c, raw, snap)) return; return notUnderstood(c, raw, snap); }
    if (act.reported && (await askBeforeSaving(c, raw, rr.intent))) return;
    // Terra fix (20 Nov 2026, T5#21): "…for work which ill claim back": left out of their week, and asked whether to count it anyway.
    if (rr.intent.type === 'log_spend' && CLAIM_BACK.test(normaliseText(raw)) && !spendConfirmedNow(c, rr.intent.amount)) {
      c.state.flow = { type: 'clarify', originalText: raw, options: [rr.intent], attempts: 0, at: nowIso(c), confirm: true };
      return say(c, 'question', notSpendCopy.claimBackAsk(formatExact(rr.intent.amount), spendLabel(rr.intent.label, raw)));
    }
    // Terra round 3 (S5): "diesel 70 for work", "spent 43 on parts for the job": a work cost, left out the same way, asked once.
    if (rr.intent.type === 'log_spend' && WORK_COST.test(normaliseText(raw)) && !spendConfirmedNow(c, rr.intent.amount)) {
      // (The work words are no part of what it was: "£70 on diesel", never "£70 on diesel work".)
      const workWords = new Set((WORK_COST.exec(normaliseText(raw))?.[0] ?? '').split(' '));
      const words = (spendLabel(rr.intent.label, raw) ?? '').split(' ');
      while (words.length > 1 && workWords.has(words[words.length - 1])) words.pop();
      const label = words.join(' ').trim() || undefined;
      c.state.flow = { type: 'clarify', originalText: raw, options: [label ? { ...rr.intent, label } : rr.intent], attempts: 0, at: nowIso(c), confirm: true };
      return say(c, 'question', workCopy.workCostAsk(rr.intent.amount, label));
    }
  }
  // Hardening A4 (LLM-10): a spend or goal top-up that only the model read is asked about first; the rules' own reads act as before.
  if ((rr.source === 'llm' || c.rewritten || c.carried) && (rr.intent.type === 'log_spend' || rr.intent.type === 'goal_add_money') && (await askBeforeSaving(c, raw, rr.intent))) return;
  return execute(c, rr.intent, raw, snap);
}

/** Where one request ends and another starts: "?", "!", ";", a full stop or comma not inside a figure, or and / also / plus / then / but. */
const TWO_REQUESTS = /[?!;]+|[.,](?!\d)|\s(?:and|also|plus|then|but|n)\s/;

/** Rules intents that act or ask: a text the rules read as one of these is never replaced by a model's command (review fix, finding 5). */
const ACTING_INTENTS = new Set<Intent['type']>(['log_spend', 'goal_add_money', 'set_goal', 'answer', 'confirm', 'decline', 'pause', 'resume',
  'daily_on', 'daily_off', 'split_new', 'split_paid', 'split_cancel', 'find', 'basket_items', 'plan_build']);

/**
 * Review fix (17 Nov 2026, finding 5): does this text carry something a model's catalogue command would drop if run in its place? An
 * amount or any figure ("coffee 3.20 and what about my goals"), something the rules read as a spend, an answer or a change (even
 * unsure), or two requests where one of them the rules can read on its own ("my goals thing and also what can I spend today"). Such a
 * text is handled exactly as before the command step existed; the command is at most offered.
 */
function carriesMore(raw: string, first: Rules, today: IsoDay, sentence?: string | null): boolean {
  if (amountOf(raw) !== null) return true;
  // Second review (finding 6d): a number is fine when it is no amount and the 'show' sentence carries every number they typed ("top 5
  // spends" -> "what were my top 5 spends this month", "last 30 days" -> "list everything i spent in the last 30 days").
  if (/\d/.test(raw)) {
    const typed: string[] = normaliseText(raw).match(/\d+(?:\.\d+)?/g) ?? [];
    const kept: string[] = sentence && commandRun(sentence) === 'show' ? (sentence.match(/\d+(?:\.\d+)?/g) ?? []) : [];
    if (/[£$€₦]|\d\.\d|\d\s*(?:p|k|quid|pounds?)\b/i.test(raw) || !typed.every((d) => kept.includes(d))) return true;
    // ("coffee 5 and top 5 spends": a figure with a second request may be a spend; handled as before.)
    if (normaliseText(raw).split(TWO_REQUESTS).filter((p) => p.trim()).length > 1) return true;
  }
  if (first.notSpend || first.unsure) return true;
  if (ACTING_INTENTS.has(first.intent.type) && first.confidence > 0) return true;
  const parts = normaliseText(raw).split(TWO_REQUESTS).map((p) => p.trim()).filter((p) => p.split(' ').length >= 2);
  if (parts.length < 2) return false;
  return parts.some((p) => {
    const r = parseRules(p, { today });
    return !!r.notSpend || amountOf(p) !== null || (r.intent.type !== 'unknown' && r.intent.type !== 'smalltalk' && r.confidence >= RULES_SURE);
  });
}

/** A command the classifier gave at this confidence or more is run; from COMMAND_MAYBE it is only offered ("Did you mean…?"). */
const COMMAND_SURE = 0.75;
const COMMAND_MAYBE = 0.5;

/**
 * Owner phone test, 17 Nov 2026 (brain/commands.ts): runs the classifier's catalogue sentence as if they had typed it, once, with no
 * model (c.rewritten: dispatch never classifies or asks a model for it, and a change it would make is asked about first). True when a
 * fixed handler answered it; false (nothing said) when the rules did not understand it either, and the original text goes on as before.
 */
async function runCommand(c: Ctx, sentence: string): Promise<boolean> {
  const sentBefore = c.sent.length;
  c.rewritten = true;
  c.commandMiss = undefined;
  try {
    const banks = await banksTurn(c.state, sentence, { deps: c.deps, now: c.now });
    if (banks) { if (banks.kind !== 'link') c.locked = 'bank_list'; await say(c, banks.kind, banks.reply); return true; }
    await route(c, sentence);
    return !c.commandMiss && c.sent.length > sentBefore;
  } finally {
    c.rewritten = undefined;
    c.commandMiss = undefined;
  }
}

/**
 * Say it how you like (20 Nov 2026, brain/actionWords.ts): the classifier's checked ACTIONS sentence, run through that action's own step
 * once, with no model (c.rewritten). A send gets its read-back and needs a bare YES (then their bank's approval); a split asks "Shall I
 * save it?"; a request makes a link they choose to share. True when that step answered; false (nothing said) and the text goes on.
 */
async function runAction(c: Ctx, a: ActionRewrite): Promise<boolean> {
  const { deps, state } = c;
  const sentBefore = c.sent.length;
  const sayIt: Say = (kind, text, o) => say(c, kind, text, o);
  if (a.kind === 'send_ask' && a.name) {
    if (!canSend(state, deps)) { await noPayBank(c); return true; }
    state.sendAsk = { name: a.name, at: nowIso(c) };
    await sayIt('question', actionCopy.sendHowMuch(a.name));
    return true;
  }
  if (a.kind === 'send' || a.kind === 'payees') {
    const done = await sendMoneyTurn(state, a.sentence, { deps, userId: c.userId, now: c.now, linking: isLinking(state), say: sayIt, sayPayeeDetails: (kind, text, o) => sayLocked(c, 'payee_details', kind, text, o), handOver: () => undefined });
    return done && c.sent.length > sentBefore;
  }
  if (a.kind === 'request' || a.kind === 'pay_qr') {
    const done = await requestTurn(state, a.sentence, { deps, now: c.now, linking: isLinking(state), say: sayIt, sayDetails: (kind, text) => sayLocked(c, 'payee_details', kind, text) });
    return done && c.sent.length > sentBefore;
  }
  if (a.kind === 'split') return runCommand(c, a.sentence);
  return false;
}

/**
 * Hardening A4 (LLM-10): "Log £50 on lunch? Reply yes or no." / "Add £50 to Holiday? Reply yes or no." for a model's reading. False (and
 * execute answers as before, saving nothing) for an amount over the cap, no open goal, a goal it cannot name, or several goals (execute
 * then asks which, and the pick is the person's own yes).
 */
async function askBeforeSaving(c: Ctx, raw: string, intent: Extract<Intent, { type: 'log_spend' | 'goal_add_money' }>): Promise<boolean> {
  if (intent.amount > threshold('amount_cap')) return false;
  const amount = formatExact(intent.amount);
  let ask: string;
  if (intent.type === 'goal_add_money') {
    const open = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
    const match = resolveGoal(open, intent.goalName); // (no name: the one goal running, or none: several are asked about by number)
    if (match.kind !== 'one') return false;
    const goal = match.goal;
    ask = modelRead.goalAddAsk(amount, goal.name);
    intent = { ...intent, goalName: goal.name }; // the yes adds to exactly this goal, by its whole name
  } else {
    ask = modelRead.logAsk(amount, spendLabel(intent.label, raw));
  }
  c.state.flow = { type: 'clarify', originalText: raw, options: [intent], attempts: 0, at: nowIso(c), confirm: true };
  await say(c, 'question', ask);
  return true;
}

/** Terra fix (20 Nov 2026, T4#20): "€25 on a train ticket in paris": a spend in another currency said with no spending word. */
const FOREIGN_ON = /^\s*(?:[€$]\s?\d[\d,.]*|\d[\d,.]*\s?(?:euros?|dollars?|eur|usd))\s+(?:on|at|for)\s+[a-z]/i;
/** Terra fix (20 Nov 2026, T5#21): a cost their work pays back. */
/** Terra round 3 (S5): a spend said to be for their work. */
/** Terra round 6 (G6): paid by their work, not by them ("spent 15 on a cab, work paid for it", "on the company card", "my boss covered it"). */
const WORK_PAID = new RegExp([
  String.raw`\b(?:(?:and|but|so)\s+)?(?:work|my work|my job|my boss|my company|the company|my employer|the office|my firm|the firm|my manager)(?: has| have|'s)? (?:paid|covered|got|is paying|are paying|will pay|'ll pay|picked up|footed)(?! me\b| us\b| back\b)(?: for)?(?: it| that| this| the lot| the bill| the tab)?\b`,
  String.raw`\bpaid (?:for )?by (?:work|my work|my company|the company|my boss|my employer|my job)\b`,
  String.raw`\b(?:on|with|using|via|from) (?:the |my |a |our )?(?:company|work|corporate|business|works|work's) (?:card|credit card|debit card|amex|account|tab)\b`,
  String.raw`\bon the company(?: dime| tab)?$|\b(?:and |i )?expensed(?: it| that| this)?\b`,
].join('|'));
const WORK_COST = new RegExp(`\\b(?:for work|for (?:the|a|my) (?:[a-z]+ )?(?:job|van|business|client|customer|contract)|(?:work|business) (?:cost|expense|stuff|purchase)|for my business)\\b|${WORK_PAID.source}`);

/**
 * Terra round 6 (G6): a spend said with who really paid ("taxi 22 on the company card", "15 on a cab paid by work") as the work cost the
 * rules read surely ("spent £22 on taxi for work"), so it is left out and asked like "diesel 70 for work". Null when the rest is no spend.
 */
function workPaidWording(raw: string): string | null {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  const m = WORK_PAID.exec(t);
  if (!m || /\?/.test(raw)) return null;
  const rest = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  if (!rest || !/\d/.test(rest)) return null;
  const spend = spendWording(rest) ?? (/^(?:i\s+)?(?:spent|paid)\s+£?\d/.test(rest) ? rest : null);
  return spend && /^spent £?\d[\d,.]*k? on /.test(spend) && !/ and /.test(spend) ? `${spend} for work` : null;
}
const CLAIM_BACK = /\b(?:claim(?:ing)?|expens(?:e|ing))\s+(?:it\s+|that\s+|this\s+|them\s+)?back\b|\bclaim(?:ing)? (?:it |that )?(?:back )?(?:on|from) (?:expenses|work)\b|\bon (?:my )?expenses\b|\b(?:work|my boss|my company|the company|my job|my employer) (?:is |are |will |'ll )?(?:paying|pay|reimburs\w*|cover\w*) (?:me )?(?:back|for it|it back)\b|\bget (?:it|that) back from work\b/;
/** Terra fix (T4#29): money they share with someone. */
const JOINT_MONEY = /\b(?:joint|our (?:card|account|money)|shared (?:card|account))\b/;
/** "…on our joint card on clothes": the thing, never the card. */
function jointLabel(raw: string): string | undefined {
  const t = normaliseText(raw).replace(/[.!?]+$/, '');
  const ons = [...t.matchAll(/\b(?:on|for)\s+((?:a |an |some |the )?[a-z][a-z' ]{1,25}?)(?=\s+(?:on|for|with|using|at)\b|$)/g)].map((m) => m[1].trim());
  const thing = ons.find((x) => !/\b(?:card|account|joint|money|our|my)\b/.test(x));
  return thing?.replace(/^(?:a|an|some|the)\s+/, '') || undefined;
}

const QUESTIONISH = /\?|^(?:what|whats|what's|when|where|which|who|why|how|can|could|should|would|is|are|am|do|does|did|will|tell|show|give|any)\b/i;
const SHOP_NOT_GOAL = /\b(?:present|gift|ideas?|show me|find|looking for|recommend|suggest|options|max|around|perfume|shoes|trainers|watch(?:es)?|headphones|phone|laptop|dress|jacket|bag)\b/i;
const SPENT_WORD = /\b(?:spent|paid|bought|cost|costs|was|were|on (?:lunch|dinner|breakfast|coffee))\b/i;
/**
 * Gemini replies (19 Nov 2026): "how much have I spent this week", nothing else named, is the week's own fixed line (spent against the
 * week's amount, since they joined when they joined this week). The open answer gave a different figure (the calendar week's payments,
 * from before they joined), so the same question got two different totals depending on the wording.
 */
const WEEK_SPENT_ONLY = /^(?:so |and |ok |okay )?(?:how much|what) (?:have i|did i|i've|ive|i have) (?:spent|spend)(?: so far)? this week(?: so far)?(?: then)?$/;
const OPEN_STATUS = new Set(['spend_today', 'week_status', 'upcoming_bills', 'explain', 'help', 'smalltalk', 'goals_list']);

/** Intents that change something or answer something open: a text the rules read as one of these is never read by questionTurn. */
const QUESTION_HANDS_OFF = new Set<Intent['type']>(['log_spend', 'goal_add_money', 'set_goal', 'answer', 'confirm', 'decline', 'pause', 'resume',
  'daily_on', 'daily_off', 'split_new', 'split_paid', 'split_cancel', 'find', 'basket_items', 'plan_build', 'style_pref']);

/**
 * Conversation push (17 Nov 2026, tester D, 3.2 out of 5). THE RULE for when the model reads a question first:
 *   - with a model (none for a text the prompt-attack screen flagged; the per-person limits apply as to every call), a text that asks
 *     something or leans on the last turns (askRead.ts questionShape / followUpShape / correctionShape),
 *   - that the rules do NOT own exactly (askRead.ts rulesOwnQuestion: one of the canonical phrasings of the fixed reply they would give,
 *     with nothing left over),
 *   - and that changes nothing: no figure typed, no spend, goal, split, answer to an open question or style change read by the rules,
 *     no bank details, no split talk, no advice ask or fixed refusal, no move of money, no "can I afford", no subject being talked over,
 * is read by the model (QUESTION_PROMPT): a catalogue 'show' sentence runs once through the rules (runCommand), or the guarded open
 * answer writes it from the engine's facts. Nothing usable (no model, over quota, down, "other", a sentence the catalogue refuses and no
 * open answer): false, and the rules' own reading answers as before. One model call to read it; an open answer adds one (two with a
 * guard retry).
 */
async function questionTurn(c: Ctx, raw: string, rr: Rules, snap: Snapshot, waiting: boolean): Promise<boolean> {
  const { deps, state } = c;
  if (c.rewritten || !deps.llm || c.askedBack || c.screened) return false;
  if (!questionShape(raw) && !followUpShape(raw) && !correctionShape(raw)) return false;
  if (/\d/.test(raw) || askHandsOff(c, raw, rr, snap, waiting)) return false;
  const handler = accountsAsk(raw) ? 'accounts' : readPlanSentence(raw)?.kind === 'status' ? 'plan' : undefined;
  if (rulesOwnQuestion(raw, rr.confidence >= RULES_SURE ? rr.intent.type : 'unknown', handler ? { handler } : {})) return false;

  const ctx = buildChatContext(state, snap, [], 'question');
  if (!ctx.ai?.privateMode) ctx.ai = { ...(ctx.ai ?? {}), accountNames: accountNamesOf(state) };
  const read = await watchedModel(c, () => deps.llm!.classify(userTextForModel(raw, ctx), ctx));
  // (Whatever the read, dispatch never asks the model to classify this text again: it reuses this read, c.classified.)
  c.classified = read;
  if (!read) return false;
  if (read.command) {
    c.questionRead = 'command';
    let sentence = checkCommand(read.command, raw, state);
    // ("how are my savings goals doing": goals, plural, naming none, is every goal, never one the model picked.)
    if (sentence && /^(?:how is my .+ goal doing|is my .+ goal on track)$/.test(sentence) && /\bgoals\b/.test(normaliseText(raw)) && goalsNamedIn(raw, state.goals).length === 0) sentence = 'show my goals';
    // (An 'offer' command, a change, is never run from here: dispatch offers it in "Did you mean…?" exactly as before.)
    if (sentence && commandRun(sentence) === 'offer') return false;
    if (sentence && read.confidence >= COMMAND_MAYBE) {
      const last = correctionShape(raw) ? lastSent(state)?.text : undefined;
      if (last) c.repeatLead = { last, line: alreadyLine(raw, state) };
      const ran = await runCommand(c, sentence);
      c.repeatLead = undefined;
      if (ran) return true;
    }
    // (A sentence the catalogue refused, or that no fixed handler took: the open answer, when there is one.)
    return openTurn(c, raw, snap);
  }
  if (read.facts) { c.questionRead = 'facts'; return openTurn(c, raw, snap); }
  c.questionRead = 'other';
  return false;
}

/**
 * Review fix 1 (findings 6 and 7): THE never-read list, the same for the model's question read (questionTurn) and the code answers
 * (askedAnswerTurn), so neither runs first on a text that is not theirs: bank details, split talk, an advice ask or a fixed refusal, a
 * text the rules read as unsure or as not a spend, a change or an answer to an open question read surely (QUESTION_HANDS_OFF; a bare
 * "no, this month" correction with nothing open is still a question), a yes or no leading the text while a question is open or waiting
 * (step 2 applies it first, then answers the rest), a flow, an afford or advice topic, a move of money, a style change, a recap, a goal
 * cancel, a subject being talked over.
 */
function askHandsOff(c: Ctx, raw: string, rr: Rules, snap: Snapshot, waiting: boolean): boolean {
  const { state } = c;
  const correction = correctionShape(raw);
  if (hasBankDetails(raw) || isSplitTalk(raw) || isAdviceAsk(raw) || deflection(raw) !== null || offMoney(raw) !== null) return true;
  if (rr.notSpend || rr.unsure) return true;
  // (A bare "no" or "yes" with nothing open is the rules' to read; "no, this month" with nothing open is a correction.)
  // ("no i meant the italy holiday goal" while a set-up question waits: a correction of Stash's last answer, never that question's answer.)
  const corrects = correctsLast(raw) && (rr.intent.type === 'answer' || rr.intent.type === 'decline' || rr.intent.type === 'confirm');
  if (QUESTION_HANDS_OFF.has(rr.intent.type) && rr.confidence >= ACT_ABOVE && !corrects && !(correction && !waiting && !state.flow && (rr.intent.type === 'decline' || rr.intent.type === 'confirm'))) return true;
  if (waiting && leadsWithYesNo(raw) && !correctsLast(raw)) return true;
  if (state.flow) return true;
  const topic = detectTopic(raw);
  if (topic && topic.kind !== 'open') return true;
  if (openChatOn() && transferReply(raw, state, snap)) return true;
  if (readStylePref(raw, styleOf(state)) !== null || recapAsked(raw) || goalCancelAsked(raw)) return true;
  if (topicOn() && !topicHandsOff(raw, state.topic, snap.today, costJustAsked(c))
    && (readOpening(raw, snap.today) || (state.topic && (topicLive(state.topic, c.now) || pointsAt(raw, state.topic, false))))) return true;
  return false;
}

/** "cancel my holiday goal" and the like: goalCancelTurn's, read before this step; never a question here. */
function goalCancelAsked(raw: string): boolean {
  return parseGoalCancel(raw) !== null;
}

/**
 * Conversation push: the code answers for what a question names (brain/askAnswers.ts), each leading with exactly what was asked. The
 * catalogue's new sentences land here, and so does a question no model read. Reads only; false when none fits.
 */
async function askedAnswerTurn(c: Ctx, raw: string, rr: Rules, snap: Snapshot, o: { modelTried?: boolean; waiting?: boolean } = {}): Promise<boolean> {
  const { state } = c;
  // (Review fix 1, findings 6 and 7: the same never-read list as the model's question read, before any code answer.)
  if (askHandsOff(c, raw, rr, snap, !!o.waiting)) return false;
  const withModel = !!c.deps.llm && !c.screened && !o.modelTried;
  // (The bank is read again on demand, currentSnapshot, only once a code answer fits: never for a text this step does not answer.)
  const follow = !c.deps.llm || !!c.screened;
  if (codeAnswer(raw, state, snap, c.now, withModel, follow)) {
    const now = await currentSnapshot(c, snap);
    const code = codeAnswer(raw, state, now, c.now, withModel, follow);
    // (Review fix 2: a code answer gives figures, so the grace period's "as of" line rides it, as it rides the fixed figure replies.)
    if (code) { if (c.asOf) c.figures = true; await sayCode(c, code); return true; }
  }
  const compared = accountCompareReply(raw, state, c.now);
  if (compared) { await sayCode(c, compared); return true; } // (security S4.4: balances are a locked topic)
  const got = gotLead(raw, state, snap) ? gotLead(raw, state, await currentSnapshot(c, snap)) : null;
  if (got) {
    // What is left to spend is open (its own lock only when the balance capped it); what is in the accounts follows exactly as the
    // accounts reply sends it (step 4-balance): a locked topic, security S4.4 (review fix 1, finding 1: it was sent with plain say()).
    await sayCode(c, got);
    const bal = accountsReply(state, 'show my accounts', { now: c.now });
    if (!bal) return true;
    if (privateModeOn(state) || bal.length === 1) { await sayLocked(c, 'balance', 'reply', bal.join('\n\n')); return true; }
    for (const bubble of bal) await sayLocked(c, 'balance', 'reply', bubble);
    return true;
  }
  return false;
}

/**
 * Review fix 2 (finding 8): the week's status (or today's) read for a question that names something else: another period, a kind, a goal,
 * a bank, pay or a shop. Not when the text is one of the fixed reply's own phrasings, and not for a text that only tells Stash something.
 */
function offStatus(c: Ctx, raw: string, intent: 'week_status' | 'spend_today' | 'upcoming_bills'): boolean {
  if (!raw || rulesOwnQuestion(raw, intent) || !asksQuestion(raw)) return false;
  return namesOther(raw, c.state, intent === 'spend_today' ? 'today' : 'week');
}

/** Review fix 3 (finding 7): a flow whose open question a bare yes or no answers (its read-back or offer). */
function flowTakesYesNo(flow: FlowState | undefined): boolean {
  if (!flow) return false;
  if (flow.type === 'goal') return flow.awaiting === 'confirm';
  return YES_NO_FLOWS[flow.type] !== undefined;
}

/**
 * Merge M3 (MR1a finding 4): the open yes / no items a taken-back or changed yes must never apply: the flows above and the bank-duplicate
 * question ("Is that the £12 Pret A Manger from your bank?").
 */
function yesNoOpen(flow: FlowState | undefined): boolean {
  return flowTakesYesNo(flow) || flow?.type === 'same_payment';
}

/**
 * Merge M4 (the design change): THE reading of a leading yes or no is replyRead.ts readReply, for every question that takes one. These
 * wrappers keep their old names and call sites:
 *  - takesBackYes: a leading yes that is NOT a clear yes: a take-back or doubt ("yes no wait", "yes ignore that", "yes 👎", "yes.."), a
 *    clear cancel ("yes cancel": `cancel`), a changed amount ("yes but make it £40": `amount`), or anything after the yes that is neither
 *    allow-listed filler nor (c) (`own`, the context check: router clearRest, Merge M6). Null for a plain yes, or a yes followed by
 *    (c) ("yes and £5 on coffee", "yes how much is left this week"), which leadThenRest applies, then answers the rest. Merge M6: "yes
 *    but <anything>" is a correction of the item: nothing applied, nothing logged.
 *  - takesBackNo: a leading no that is not a clear no ("no ok yes", "no thanks yes please", "no?", or anything not allow-listed and not a
 *    message of its own). A correction ("no i meant…", "no it was £40") is read by its own steps, never here.
 */
const YES_HEAD = /^(?:yes|yeah|yea|yep|yup|ya|yes please|sure|ok|okay|go on|go ahead)\b[\s-]*/;
/** Without the router's context: (c) only for a joined sure spend the rules read alone (never a reply or a correction). */
/** "actually lunch was £15, and £3 bus": the correction half and the spend half, each sure on its own; else null. */
function correctionThenSpend(raw: string, today: IsoDay): { cor: Correction | null; first: string; spend: string } | null {
  const m = /^(.+?)(?:\s*,\s*|\s+)(?:and|also|plus|&|\+)\s+(.+)$/i.exec(String(raw ?? '').trim());
  if (!m || /\?/.test(raw)) return null;
  const first = m[1].replace(/[,.]+$/, '').trim();
  if (figures(first) !== 1) return null;
  const c0 = parseCorrection(first, today);
  const cor = c0 && c0.type === 'amount' && (c0.explicit || c0.label) ? c0 : null;
  const spend = m[2].replace(/^(?:also|i\s+)\s*/i, '').trim();
  if (correctionShape(spend) || parseCorrection(spend, today) || !sureSpendText(spend, today)) return null;
  return cor || sureSpendText(first.replace(/^(?:actually|no|oh)\s+/i, ''), today) ? { cor, first, spend } : null;
}
/** One sure spend of today, by the rules alone. */
function sureSpendText(text: string, today: IsoDay): boolean {
  if (figures(text) !== 1) return false;
  const p = parseRules(text, { today });
  return p.intent.type === 'log_spend' && p.confidence >= RULES_SURE && !p.alternatives?.length && !p.notSpend && !p.unsure && (p.intent.day === undefined || p.intent.day === today);
}
function spendByRules(r: RestRead, today: IsoDay): boolean {
  if (!r.joined || figures(r.rest) !== 1 || /\?/.test(r.rest) || correctionShape(r.rest) || parseCorrection(r.rest, today)) return false;
  const p = parseRules(r.rest, { today });
  return p.intent.type === 'log_spend' && p.confidence >= RULES_SURE && !p.alternatives?.length && !p.notSpend && !p.unsure && (p.intent.day === undefined || p.intent.day === today);
}
/**
 * Merge M6 (MR3a findings 1, 5: the decided rule). Branch (c) of the one reader, with the router's context. What follows a leading yes or
 * no makes it the reply to the question just asked only when it is a SEPARATE message, joined on plainly, that is one of exactly two things:
 *  - a sure spend of its own (sureSpendPart: one spend made today, with a label, the rules alone), joined by "and" / "also" / "plus" /
 *    "oh and" / "&" / "+" or after a comma or full stop (replyRead `joined`), and NOT about the open item: not its amount, not its label
 *    words (the reader has already refused a rest introduced by "but", "it was", "it's", "make it", "actually", "instead", "not", "only",
 *    "just"); or
 *  - a question the code ANSWERS by itself, read-only, with confidence (a code answer, a fixed read-only reply, the accounts reply), proved
 *    by the answer path taking it, never by the text looking like a question, and not about the item ("it", "that", "instead", "later"…).
 * Anything else ("can you wait", "what does that mean", "remind me later", "£40 dinner", a request, a fact) is no clear yes or no: nothing
 * is applied, nothing in the text is logged or started (takeBackTurn). There is no way into (c) through "the router could not read it".
 */
function clearRest(c: Ctx, snap: Snapshot): (r: RestRead) => boolean {
  return (r) => {
    const rest = r.rest;
    if (!rest || correctionShape(rest) || parseCorrection(rest, snap.today)) return false;
    if (codeQuestion(c, rest, snap)) return true;
    if (!r.joined) return false;
    // (Merge M7, T1: a correction or approximation word anywhere in it, "about", "more like", "it was", "i do"…: it may be the item said
    // again, never a spend of its own.)
    if (CORRECTION_ANY.test(normaliseText(rest))) return false;
    const spend = sureSpendRest(rest, snap);
    return !!spend && !personLabel(c.state, rest, spend) && !aboutOpenItem(c, rest, spend.amount);
  };
}
/**
 * Merge M7 (MR4a finding 10): a person's name alone is no spend label after a yes ("yes, and jay £5", "yes, and £5 for jay": a send or an
 * owe, perhaps; never "£5 on jay"). A one-word label the rules cannot place (category Other) is a person when it is a family word, a
 * name Stash already knows (a split's or an owe's person, a payee, the person's own name), or when the text does not say "on <label>".
 */
function personLabel(state: UserState, rest: string, spend: Extract<Intent, { type: 'log_spend' }>): boolean {
  const label = (spend.label ?? '').trim().toLowerCase();
  if (!label || label.includes(' ') || (spend.category && spend.category !== 'Other')) return false;
  if (isFamilyKey(label.toUpperCase())) return true;
  const known = new Set<string>();
  for (const x of state.splits ?? []) for (const p of x.people ?? []) known.add(p.name.toLowerCase());
  for (const o of state.owes ?? []) known.add(String(o.name ?? '').toLowerCase());
  const own = state.profile.name?.trim().split(/\s+/)[0]?.toLowerCase();
  if (own) known.add(own);
  if (known.has(label)) return true;
  return !new RegExp(`\\bon (?:an? |the |some |my )?${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(normaliseText(rest));
}
/**
 * One spend made today, with a label, as the rules alone read it (sureSpendPart's checks; a bare figure, "spent 5 on coffee", counts as
 * the one figure too, where sureSpendPart counts only money-shaped ones).
 */
function sureSpendRest(rest: string, snap: Snapshot): Extract<Intent, { type: 'log_spend' }> | null {
  if (/\?/.test(rest) || (rest.match(/\d[\d,]*(?:\.\d{1,2})?/g) ?? []).length !== 1) return null;
  // (A request is no spend: "send £5 to jay", "split £30 with sam" read as "£5 on send" by the rules alone.)
  if (/^(?:i\s+)?(?:also\s+)?(?:send|sent|transfer|split|pay|owe|lend|lent|borrow|save|add|move|put|remind|cancel|undo|refund)\b/.test(rest)) return null;
  const r = parseRules(rest, { today: snap.today });
  const ok = r.intent.type === 'log_spend' && r.confidence >= RULES_SURE && !r.alternatives?.length && !r.notSpend && !r.unsure
    && (r.intent.day === undefined || r.intent.day === snap.today) && spendVerdict(rest) === null && !!spendLabel(r.intent.label, rest);
  return ok ? (r.intent as Extract<Intent, { type: 'log_spend' }>) : null;
}
/** Words that point a question at the open item ("can i afford it", "what if i need it later", "how much will i have left after"). */
const ITEM_POINTER = /\b(?:it|that|instead|later|afterwards?|after|wait|remind|change|undo|cancel|enough|fee|catch|mean|happens|should|this(?! (?:week|month|year|weekend|morning|evening|afternoon)))\b/;
function codeQuestion(c: Ctx, rest: string, snap: Snapshot): boolean {
  if (ITEM_POINTER.test(normaliseText(rest))) return false;
  // (The code answer as the answer path (askedAnswerTurn) would give it, minus the honest "I can't answer that exactly" line: that is no
  // answer given with confidence.)
  const withModel = !!c.deps.llm && !c.screened;
  const code = codeAnswer(rest, c.state, snap, c.now, withModel, !c.deps.llm || !!c.screened);
  if (code && !/^I can'?t\b/.test(code.text)) return true;
  return !!accountCompareReply(rest, c.state, c.now) || !!gotLead(rest, c.state, snap) || !!readOnlyFits(c, rest, snap)
    // (The fixed read-only answers route gives by code too: one bill, the transactions asked about, the spend list.)
    || !!billReply(rest, c.state, snap) || !!spendingQuery(rest, snap) || (openChatOn() && !!spendListReply(rest, c.state, snap));
}
/** The open item's own words and amounts, from what Stash last asked: a spend with one of them is about the item, never a spend of its own. */
function aboutOpenItem(c: Ctx, rest: string, amount: Pence): boolean {
  const { state } = c;
  const asked = [lastBeforeTurn(c)?.text, state.flow ? lastAskOf(state, state.flow) : null, openQuestion(state, c.now)?.prompt].filter((x): x is string => !!x).join(' ');
  if (!asked) return false;
  if (moneyMentions(asked).some((m) => m.pence === amount)) return true;
  const STOP = new Set(['the', 'and', 'for', 'on', 'at', 'in', 'of', 'to', 'a', 'an', 'my', 'spent', 'spend', 'paid', 'bought', 'got', 'had', 'have', 'logged', 'just', 'also', 'plus']);
  const own = normaliseText(rest).replace(/[£$€₦]?\d[\d,]*(?:\.\d{1,2})?/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
  const theirs = new Set(normaliseText(asked).split(/[^a-z']+/).filter((w) => w.length >= 3));
  if (own.some((w) => theirs.has(w) || [...theirs].some((x) => sameWord(x, w)))) return true;
  // (Review MR5a A5: the item said again in a general word, "£40 for the meal", "£40 on food", "£40 for the bill" at a £48 dinner split:
  // when the asked text holds an amount, a spend whose only label is such a word may be that item: unsure, so never a spend of its own.
  // A thing of its own, "yes and £12 lunch", "yes and £5 on coffee", still is.)
  if (moneyMentions(asked).length === 0) return false;
  if (own.length > 0 && own.every((w) => GENERAL_THING.has(w))) return true;
  // (Review MR6a C2: the item said again in a specific word of its own kind, "£40 on a curry", "£40 at the restaurant" at a £48 dinner
  // split: a joined spend in the item's own category AND near one of its amounts (within about 40%) may be that item: unsure, so never
  // a spend of its own. A small one, "yes also £4 on a sandwich", another kind, "yes. bought a £15 shirt", or a different named occasion,
  // "yes and £40 lunch" at a dinner, is its own spend.)
  if (!moneyMentions(asked).some((m) => amount >= m.pence * 0.6 && amount <= m.pence * 1.4)) return false;
  const kindOf = (w: string): Category => (EATING_OUT.has(w) ? 'Food' : guessCategory(w));
  const kinds = new Set<Category>(own.map(kindOf).filter((k) => k !== 'Other'));
  // (Reply edges: the label as a whole too: the categoriser knows "phone case", not "phone" or "case".)
  if (own.length > 1) { const whole = guessCategory(own.join(' ')); if (whole !== 'Other') kinds.add(whole); }
  // (Reply edges, 19 Nov: "yes and £40 on tapas" at a £48 dinner split. At an item about a meal, a label no list or categoriser knows,
  // near the item's amount, may well be the meal said again: unsure, so never a spend of its own. Fails safe: the person is told nothing
  // was logged. At any other item ("yes and £13 on a phone case" at "Sam owes you £20") it is its own spend, as before.)
  // (Closer than the known-kind band: within about 20% of the meal's amount. "£40 on tapas" at £48 is; "£8 on a magazine" at "Undo the £12
  // on lunch?" and "£13 on a phone case" at "Has Jay paid the £20 for dinner?" are not, and stay spends of their own.)
  if (kinds.size === 0) {
    return own.length > 0 && [...theirs].some((w) => EATING_OUT.has(w) || OCCASION.has(w))
      && moneyMentions(asked).some((m) => amount >= m.pence * 0.8 && amount <= m.pence * 1.2);
  }
  if (![...theirs].some((w) => kinds.has(kindOf(w)))) return false;
  const mine = own.filter((w) => OCCASION.has(w));
  const asks = [...theirs].filter((w) => OCCASION.has(w));
  return !(mine.length > 0 && asks.length > 0 && mine.every((w) => !asks.includes(w)));
}
/** Words for a meal out the categoriser may not know: the same kind of thing as a dinner, a lunch, a meal. */
const EATING_OUT = new Set(['curry', 'restaurant', 'takeaway', 'sushi', 'burger', 'burgers', 'kebab', 'noodles', 'pizza', 'thai', 'indian', 'chinese', 'italian', 'nandos', 'meal', 'dinner', 'lunch', 'brunch', 'breakfast', 'supper', 'food', 'pub',
  // (Reply edges, 19 Nov: more words for a meal out. A list is never whole: a word the categoriser does not know at all is handled in aboutOpenItem.)
  'tapas', 'ramen', 'pho', 'steak', 'steakhouse', 'wings', 'tacos', 'burrito', 'burritos', 'mezze', 'dimsum', 'bbq', 'grill', 'bistro', 'brasserie', 'diner', 'buffet',
  'carvery', 'roast', 'chippy', 'kfc', 'mcdonalds', 'wagamama', 'greek', 'turkish', 'mexican', 'japanese', 'korean', 'vietnamese', 'lebanese', 'spanish', 'french',
  'pasta', 'paella', 'dumplings', 'bao', 'poke', 'shawarma', 'falafel', 'gyros', 'fajitas', 'nachos', 'starters', 'mains', 'dessert', 'desserts', 'meze']);
const OCCASION = new Set(['breakfast', 'brunch', 'lunch', 'dinner', 'tea', 'supper', 'coffee', 'coffees', 'snack', 'snacks', 'drinks', 'pint', 'pints', 'takeaway', 'dessert']);
const GENERAL_THING = new Set(['meal', 'meals', 'food', 'bill', 'bills', 'total', 'lot', 'whole', 'thing', 'things', 'stuff', 'order', 'tab', 'check', 'cheque', 'payment', 'purchase',
  'item', 'items', 'cost', 'price', 'amount', 'share', 'half', 'part', 'rest', 'same', 'one', 'that', 'this', 'drinks', 'round', 'shop', 'shopping', 'trip', 'night', 'evening']);
/** A plain yes: nothing, or only allow-listed filler, after it (replyRead.ts). "yes?" and "yes 👎" are not. */
export function plainYesWithFiller(raw: string): boolean {
  return plainYes(raw);
}
export function takesBackYes(raw: string, today: IsoDay, own: (r: RestRead) => boolean = (r) => spendByRules(r, today)): { cancel: boolean; after: string; amount?: boolean; separate?: boolean } | null {
  const r = readReply(raw);
  if (r.lead !== 'confirm' || r.kind === 'plain') return null;
  // (Merge M6: a rest that is not (c) is no clear yes; when it held an amount the line says the amount was not changed.)
  // (Open items, 19 Nov: a joined spend refused as maybe the item, "yes and £15 on pizza" at a split, says how to log it on its own, not
  // how to change the amount.)
  if (r.kind === 'rest') return own(r) ? null : { cancel: false, after: '', ...(r.amount ? { amount: true } : {}), ...(r.joined && r.amount && spendByRules(r, today) ? { separate: true } : {}) };
  if (r.kind === 'cancel') return { cancel: true, after: r.after };
  return { cancel: false, after: r.after, ...(r.amount ? { amount: true } : {}) };
}

/**
 * Merge M2 (XR4-6): a no, then a new amount said as a correction: "no it was £40", "nah make it £40", "no, £40 instead". Never a spend
 * labelled "no", never a change to an older spend while a read-back or question is open: that question's (takeBackTurn).
 */
export function noWithNewAmount(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?!,;:/]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(?:no|nah|nope)\b\s*(?:(?:but|wait|hang on|hold on|oh|oops|sorry|actually|my bad)\s+)*(.*)$/.exec(t);
  if (!m) return false;
  const rest = pastYesFillers(m[1].replace(HARMLESS, ' ').trim());
  return AMOUNT_CHANGE.test(rest) || IT_WAS_AMOUNT.test(rest);
}
/** Merge M3 / M4: a no that is no clear no (see above). Nothing applied, the read-back or question asked again. */
export function takesBackNo(raw: string, today: IsoDay, own: (r: RestRead) => boolean = (r) => spendByRules(r, today)): boolean {
  const r = readReply(raw);
  if (r.lead !== 'decline') return false;
  if (r.kind === 'doubt') return true;
  if (r.kind !== 'rest') return false;
  // (A correction, a new amount, "no £30", are read by their own steps. Merge M6: anything else that is not (c) is no clear no.)
  if (noWithNewAmount(raw) || correctsLast(raw) || /^[£$€₦]?\d[\d,]*(?:\.\d{1,2})?$/.test(r.rest)) return false;
  return !own(r);
}
const IT_WAS_AMOUNT = /^(?:it was|it'?s|its|it is|that was|should be|it should be|should have been|it should have been|i meant|meant) [£$€₦]?\d/;
/**
 * Merge M2 (XR4-5): at a flow's read-back (a split, a goal: each read back with its amount), "yes it was £40" or "yes £40" says another
 * amount than the one read back: no yes to it. (Not to a set-up question: "yes it's £12.99 now" to "Has the price gone up?" is its yes.)
 */
function yesWithOtherAmount(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?!,;:/]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const head = YES_HEAD.exec(t);
  if (!head) return false;
  const rest = pastYesFillers(t.slice(head[0].length).replace(HARMLESS, ' ').trim());
  return IT_WAS_AMOUNT.test(rest) || /^[£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?$/.test(rest);
}

/**
 * Review fix 4 (L5, L6). With a read-back or a question of Stash's open: "no yes" (a no, then a yes: no reply at all) is no answer: the
 * read-back or question is asked again. "no £30" is a no to a yes / no read-back or question, never "£30 on no": the no is applied and the
 * bare amount is not logged (it is no plain spend: "spent £30 on lunch" is, and is read after the no as before). To a "What is it?"
 * question it is no answer: asked again.
 */
const REPLY_WORD = '(?:yes|yeah|yea|yep|yup|ya|no|nah|nope)';
/** Words that leave a reply to the correction ask about the asked spend only (with its own label words and the amounts). */
const REDO_ASK_WORDS = new Set(['yes', 'yeah', 'yep', 'yup', 'ya', 'ok', 'okay', 'sure', 'no', 'nah', 'nope', 'it', 'its', "it's", 'was', 'is', 'that', 'thats',
  "that's", 'make', 'change', 'set', 'to', 'the', 'my', 'not', 'actually', 'i', 'meant', 'mean', 'should', 'be', 'been', 'have', 'instead', 'now', 'please', 'pls',
  'thanks', 'just', 'only', 'really', 'one', 'it', 'oh', 'sorry', 'wait', 'of', 'course']);
/** Words that only soften a let-go ("oops never mind", "never mind, my mistake", "ok forget it"); never a figure or a thing of their own. */
const SETTLE_FILLER = /\b(?:sorry|soz|oops|whoops|actually|oh|ah|ok|okay|no|nah|nope|thanks|thank you|thx|ta|cheers|then|lol|haha|mate|please|pls|just|my mistake|my bad|ignore me|wrong one)\b/g;
/** "It stays as it is" in its usual forms. */
const SETTLE_PHRASE = /^(?:(?:it'?s|its|that'?s|thats) (?:fine|ok|okay|all good|alright|right as it is|fine as it is)|all good|no worries|no problem|no probs|fine|keep it|keep it as it is|keep it as is|leave it as it is|leave it as is|leave it be|it can stay|it stays)$/;
/**
 * Small nits (19 Nov 2026, live): a reply to the correction ask that only lets it go: a way out ("never mind", "leave it", "nvm", never
 * "stop", which stays the opt-out), "I don't know", a plain acknowledgement ("fair enough"), "it's fine" / "all good" / "keep it", or any of
 * these with "never mind" and softeners around them ("oops never mind", "never mind, leave it", "sorry never mind it's fine"). Anything
 * with a figure, a spend or a question of its own is not this (it is read as before).
 */
function settlesAsk(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t === 'stop' || /\d|\?/.test(t)) return false;
  if (wayOutWord(t) || dontKnow(t) || plainAck(t) || SETTLE_PHRASE.test(t)) return true;
  const rest = t.replace(/\b(?:never ?mind|nevermind|nvm|nm)\b/g, ' ').replace(SETTLE_FILLER, ' ').replace(/\s+/g, ' ').trim();
  if (!rest) return /\b(?:never ?mind|nevermind|nvm|nm)\b/.test(t); // (softeners alone, "oops", "sorry", are no let-go)
  return SETTLE_PHRASE.test(rest) || wayOutWord(rest);
}
/**
 * Merge M4 (MR2b N1, N2, N9; the owner's decisions). The answer to the correction ask. Only three things count:
 *  1. a plain yes (replyRead.ts) with no figure: the asked spend becomes the offered amount, once;
 *  2. a text naming nothing but the asked spend, with one amount ("yes it was £16", "the lunch was £16", "make it £16"): that amount, once,
 *     when it is above zero and differs from the current one (the same: "it stays at £12"; zero or negative: nothing changed, said so);
 *  3. a plain no: it stays.
 * Anything else ("the bus was £3", "yes and £3 bus", two spends, a question, "split it with jay") lets the ask go with its one line FIRST;
 * nothing about the asked spend changes and the text is read as normal (false). Never a spend other than the one the ask named.
 */
async function redoAskTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flow = state.flow;
  if (flow?.type !== 'redo' || flow.item.kind !== 'amount' || !flow.item.txnId || flow.item.to === undefined) return false;
  const item = flow.item;
  state.flow = undefined; // (used up by this message, whatever it is)
  const asked = state.txns.find((x) => x.id === item.txnId);
  const letGo = async (): Promise<boolean> => { await say(c, 'reply', flow.left); return false; };
  // Terra round 4 (H7): "scrap the drink" while "Do you mean the £10 on lunch? Reply yes to make it £12" waits is an instruction of its
  // own: done as typed, and the ask is put again after it (once; a second such message lets it go in its line, as before). Never read as
  // the no ("Okay, it stays at £10." came first and the ask was gone).
  const setAside = async (): Promise<boolean> => {
    if (flow.held || readReply(raw).lead !== null) return letGo();
    c.redoHeld = { ...flow, held: true };
    return false;
  };
  if (!asked || !recent(flow.at, c.now)) return false;
  const was = -asked.amount as Pence;
  const rd = readReply(raw);
  const apply = async (to: Pence): Promise<boolean> => {
    if (to > threshold('amount_cap')) { await say(c, 'reply', afford.amountTooLarge()); return true; }
    if (to === was) { await say(c, 'reply', flow.left); return true; }
    await fixItem(c, { type: 'amount', to, from: was, explicit: true }, snap, asked.id);
    return true;
  };
  const offered = item.to as Pence;
  if (rd.lead === 'confirm' && rd.kind === 'plain') return apply(offered);
  if (rd.lead === 'decline' && rd.kind === 'plain') { await say(c, 'reply', flow.left); return true; }
  // (Small nits, 19 Nov 2026, live: "never mind" here got two bubbles. A text that only lets the ask go is answered by the ask alone, the
  // same as a plain no; before, the ask said its line and handed the text on, and the stray-reply or not-understood line came too.)
  if (settlesAsk(raw)) { await say(c, 'reply', flow.left); return true; }
  // (2): the words left once reply words, the asked spend's own words and the amounts are taken out must be none.
  const t = normaliseText(raw).replace(/[?!,;:]+/g, ' ').replace(/\.(?!\d)/g, ' ');
  const zeroOrLess = /(?:^|\s)-\s?£?\s?\d|£\s?0+(?:\.0+)?(?!\.?\d)/.test(t);
  const figures = [...t.matchAll(/£\s?(\d[\d,]*(?:\.\d{1,2})?)|(?:^|\s)(\d[\d,]*(?:\.\d{1,2})?)(?=\s|$)/g)].map((m) => parseBareAmount(m[1] ?? m[2])).filter((p): p is Pence => p !== null);
  const words = t.replace(/-?£?\s?\d[\d,]*(?:\.\d{1,2})?/g, ' ').split(/\s+/).filter(Boolean);
  const own = spendWords(c, asked);
  const onlyIt = words.every((w) => REDO_ASK_WORDS.has(w) || own.some((tk) => sameWord(tk, w)));
  // (Merge M7, MR4a finding 7: a leading yes or no that is no clear reply, "yes £40 dinner", "yes but it was £40 on dinner": nothing about
  // the asked spend changes and NOTHING in the text is logged; the ask is put again once with the take-back line, a second such reply lets
  // it go in its line. A yes or no followed by a joined sure spend of its own ((c), "yes and £3 bus") is read as before.)
  // (A leading no keeps the owner's M4 reading: "no, the dinner was £15", "no I meant yesterday" let the ask go and are read as normal.)
  if (!onlyIt && rd.lead === 'confirm' && rd.kind !== 'plain' && !(rd.kind === 'rest' && clearRest(c, snap)(rd))) {
    const last = lastBeforeTurn(c)?.text ?? '';
    if (last.trim().startsWith(askCopy.TAKEN_BACK)) { await say(c, 'reply', flow.left); return true; }
    state.flow = { ...flow, at: nowIso(c) };
    c.flowAsked = true;
    const amount = (rd.kind === 'doubt' || rd.kind === 'rest') && rd.amount;
    await say(c, 'question', `${askCopy.TAKEN_BACK}${amount ? ` ${AMOUNT_NOT_CHANGED}` : ''}\n\n${copy.whichOneTo({ amount: was, label: itemLabel(c, asked), to: offered })}`);
    return true;
  }
  if (!onlyIt) return setAside();
  if (zeroOrLess) { await say(c, 'reply', copy.staysAtNotZero({ amount: was })); return true; }
  const fresh = [...new Set(figures)].filter((p) => p !== was && p > 0);
  // ("1" or "2" alone is no amount: a lone digit with no £ and no "it was" / "make it".)
  if (figures.length > 0 && !/£/.test(t) && !/\b(?:was|is|be|to|make)\b/.test(t)) return letGo();
  if (fresh.length === 1) return apply(fresh[0]);
  if (fresh.length === 0 && figures.length > 0) { await say(c, 'reply', flow.left); return true; }
  if (fresh.length === 0 && rd.lead === 'confirm' && rd.kind === 'rest') return apply(offered); // ("yes the lunch"; never "yes wait no")
  if (fresh.length === 0 && rd.lead === 'decline') { await say(c, 'reply', flow.left); return true; } // ("no the lunch")
  return letGo();
}
/** Merge M4 (A5): the set-up question is Stash's last message before this text (word for word), or this text replies to it inline. */
function setupIsLast(c: Ctx, q: Question, raw: string): boolean {
  const last = lastBeforeTurn(c);
  const head = q.prompt.split('\n')[0];
  if (!last || last.text.includes(head) || inlineAgainstOpen(c.state, `q:${q.id}`, raw) === 'answer') return true;
  // (Asked with no message of its own, e.g. by the scheduler: still the last thing asked unless the person has texted since, which Stash
  // answered, or Stash has asked something else since.)
  const since = q.askedAt;
  if (!since) return false;
  const outbox = c.state.outbox.slice(0, c.state.outbox.length - c.sent.length);
  const texted = c.state.inbox.slice(0, -1).some((m) => m.at > since);
  const askedElse = outbox.some((m) => m.at > since && m.kind !== 'system' && !m.text.includes(head) && (m.kind === 'question' || asksQuestion(m.text)));
  return !texted && !askedElse;
}
/** Merge M4 (A5, A12): a reply that can only answer the last question: a yes or no that is no message of its own, a bare answer, a way out. */
function bareReplyOnly(raw: string): boolean {
  const rd = readReply(raw);
  return (rd.lead !== null && rd.kind !== 'rest') || bareAnswer(raw) || wayOutWord(raw) || dontKnow(raw);
}
async function menuReplyTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flow = state.flow;
  if (flow?.type !== 'clarify' || flow.confirm) return false;
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  const rd = readReply(raw);
  if (wayOutWord(raw) || (rd.lead !== null && rd.kind === 'cancel') || t === 'never mind') {
    state.flow = undefined;
    await say(c, 'reply', heldLetGoLine(flow));
    return true;
  }
  if (rd.lead === null) return false;
  // (Merge M6, MR3a finding 3: a yes or no in ANY form is never an answer to the menu and never falls through to an older question. A
  // clear rest, (c), is read alone with the menu set aside, then the menu is asked again last; anything else is asked again once, then let go.)
  if (rd.kind === 'rest' && clearRest(c, snap)(rd)) {
    state.flow = undefined;
    const was = c.holdNextQuestion;
    c.holdNextQuestion = true;
    try { await answerRest(c, rd.rest, refresh(state, c.now)); } finally { c.holdNextQuestion = was; }
    if (state.flow) { await say(c, 'reply', heldLetGoLine(flow)); return true; }
    const ask = heldQuestionText(state, flow);
    if (!ask) { await say(c, 'reply', heldLetGoLine(flow)); return true; }
    state.flow = { ...flow, at: nowIso(c) };
    c.flowAsked = true;
    await say(c, 'question', ask);
    return true;
  }
  const again = (flow.attempts ?? 0) < 1 ? heldQuestionText(state, flow) : null;
  if (again) {
    state.flow = { ...flow, attempts: (flow.attempts ?? 0) + 1, at: nowIso(c) };
    c.flowAsked = true;
    await say(c, 'question', `${interruptCopy.NOT_CAUGHT}\n\n${again}`);
    return true;
  }
  state.flow = undefined;
  await say(c, 'reply', heldLetGoLine(flow));
  return true;
}
/** The no to a one-option read-back: nothing saved; Terra round 2 (R5): the claim-back question's no says the spend stays out of their week. */
function confirmNoLine(flow: Extract<FlowState, { type: 'clarify' }>): string {
  const opt = flow.options[0];
  if (opt?.type === 'log_spend' && (CLAIM_BACK.test(normaliseText(flow.originalText)) || WORK_COST.test(normaliseText(flow.originalText)))) return notSpendCopy.claimBackKept(formatExact(opt.amount), spendLabel(opt.label, flow.originalText));
  return modelRead.NOTHING_SAVED;
}

async function confirmAskTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flow = state.flow;
  if (flow?.type !== 'clarify' || !flow.confirm) return false;
  const rd = readReply(raw);
  if (rd.lead === null) return false; // (anything else is a fresh message, as before)
  if (rd.kind === 'plain') {
    state.flow = undefined;
    if (rd.lead === 'confirm') await execute(c, flow.options[0], flow.originalText, snap);
    else await say(c, 'reply', confirmNoLine(flow));
    return true;
  }
  if (rd.kind === 'cancel' && rd.lead === 'decline') { state.flow = undefined; await say(c, 'reply', confirmNoLine(flow)); return true; }
  if (rd.kind === 'rest' && clearRest(c, snap)(rd)) {
    // ((c): the yes or no, then the rest read alone.)
    state.flow = undefined;
    if (rd.lead === 'confirm') await execute(c, flow.options[0], flow.originalText, snap);
    else await say(c, 'reply', confirmNoLine(flow));
    await answerRest(c, rd.rest, refresh(state, c.now));
    return true;
  }
  const ask = (flow.attempts ?? 0) < 1 ? bareAsk(heldQuestionText(state, flow) ?? lastAskOf(state, flow)) : null;
  if (!ask) { state.flow = undefined; await say(c, 'reply', heldLetGoLine(flow)); return true; }
  state.flow = { ...flow, attempts: (flow.attempts ?? 0) + 1, at: nowIso(c) };
  c.flowAsked = true;
  const amount = (rd.kind === 'doubt' || rd.kind === 'rest') && rd.amount;
  await say(c, 'question', `${askCopy.TAKEN_BACK}${amount ? ` ${AMOUNT_NOT_CHANGED}` : ''}\n\n${ask}`);
  return true;
}
async function notLastAskedTurn(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  if (state.flow && !(state.flow.type === 'free_text_answer')) return false;
  // (Review MR5a A7: the forget-everything ask reads the reply only while it is still Stash's last message. After anything else was said,
  // "remember that i like pizza" and its reply, a bare yes is no answer to an older set-up question either: that one is asked again.)
  if (knowledgeOn() && forgetAllWaiting(state) && !!lastBeforeTurn(c)?.text.trim().endsWith(FORGET_ALL_ASK_END)) return false;
  const q = openQuestion(state, c.now);
  // (Merge M7, T4 / MR4a finding 8: "Has Jay paid?" too. A bare "yes" after an unrelated exchange never marks Jay paid: asked again.)
  if (!q || q.status !== 'asked' || !YES_NO_KINDS.has(q.kind) || q.kind === 'basket') return false;
  // (A newer ask of its own waits for this reply: "How much was the split with Alex?" takes "£10", never the older question.)
  if (c.splitAsk || c.goalAsk || c.wishAsk || state.splitAsk || state.goalAsk || state.wishAsk) return false;
  if (state.flow?.type === 'free_text_answer' && state.flow.questionId === q.id) return false;
  // (Review MR5a A7: a question waiting QUIETLY under a note or small talk ("remember that i like pizza") has its clock kept running, so a
  // bare "1" or "skip" still answers it; a yes or no after that exchange is no answer to it: it is asked again, nothing applied.)
  const quietYesNo = !!q.quietAt && q.quietAt === q.askedAt && readReply(raw).lead !== null;
  if (!bareReplyOnly(raw) || (setupIsLast(c, q, raw) && !quietYesNo)) return false;
  q.askedAt = nowIso(c);
  await sayLocked(c, 'question', 'question', copy.question(q, 0, 0));
  return true;
}
async function mixedReplyTurn(c: Ctx, raw: string, pending: Question | undefined, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const own = (k: Question['kind']) => k === 'basket' || k === 'split_paid';
  const flowYesNo = yesNoOpen(state.flow);
  const qOpen = !state.flow && !!pending && pending.status === 'asked' && !own(pending.kind) ? pending : undefined;
  if (!flowYesNo && !qOpen) return false;
  const t = normaliseText(String(raw ?? '')).replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = t.split(' ');
  const mixed = new RegExp(`^${REPLY_WORD}(?: ${REPLY_WORD})+$`).test(t) && words.some((w) => /^(?:no|nah|nope)$/.test(w)) && words.some((w) => !/^(?:no|nah|nope)$/.test(w))
    && /^(?:no|nah|nope)$/.test(words[0]); // ("yes no" is a yes taken back: takeBackTurn's)
  const noAmount = /^(?:no|nah|nope)[\s,.!-]+£?\d+(?:\.\d{1,2})?$/.test(t);
  // (Review fix 4 sweep: "nah leave it", "no thanks", "nope not now": a plain no, said politely.)
  // (Merge M7, T3: only the one reader's plain no, or a way out: "no thanks?", "no thanks.." are no clear no.)
  const politeNo = /^(?:no|nah|nope)(?: (?:thanks|thank you|ta|cheers|leave it|not now|not today|not yet|i'?m good|im ok|i'?m ok|skip it|forget it|never ?mind|you'?re ok|its ok|it'?s ok))+$/.test(t)
    && (plainNo(raw) || wayOutWord(raw));
  // (Merge M3, MR1a finding 11, principle 3: "nah leave it", "no forget it" at a set-up question is a way out, the same at every kind: the
  // question is skipped in its one line, never ALSO applied as the no answer.)
  if (politeNo && qOpen && wayOutWord(raw)) { await skipPending(c, qOpen); return true; }
  if (politeNo && (flowYesNo || (qOpen && YES_NO_KINDS.has(qOpen.kind)))) {
    if (flowYesNo) { await flowReply(c, 'no', snap); return true; }
    await answerOrStray(c, { type: 'decline' });
    return true;
  }
  // Merge M2 (XR4-8): "yes?", "ok?": a yes with a question mark is a question, not consent. Nothing is applied; the read-back or question
  // is asked again, once, with its one line. (Send money's read-back reads its own, before this: the one plain-YES ask.)
  const queried = /\?/.test(String(raw ?? '')) && /^(?:yes|yeah|yea|yep|yup|ya|yh|yeh|aye|ok|okay|sure)(?: (?:please|pls|then|mate))?$/.test(t);
  if (!mixed && !noAmount && !queried) return false;
  const reask = async () => {
    // (Merge M6, MR3a finding 2: asked again ONCE; the second not-clear reply in a row lets the item go in its own line.)
    if (await letGoOnSecond(c, qOpen)) return true;
    if (flowYesNo && state.flow) {
      c.flowAsked = true; // (Merge M4, MR2a finding 10: asked again, so still answerable)
      const readBack = bareAsk(lastAskOf(state, state.flow));
      // (Open items, 19 Nov, MR8a B1: Stash said something after the flow's question, a nudge: closed, as a bare yes there is.)
      if (!readBack) { state.flow = undefined; await say(c, 'reply', interruptCopy.QUESTION_CLOSED); return true; }
      await say(c, 'question', !/\/verify\//.test(readBack) ? `${askCopy.YES_OR_NO}\n\n${readBack}` : askCopy.YES_OR_NO);
    } else if (qOpen) {
      qOpen.askedAt = nowIso(c);
      await sayLocked(c, 'question', 'question', queried && YES_NO_KINDS.has(qOpen.kind) ? `${askCopy.YES_OR_NO}\n\n${copy.question(qOpen, 0, 0)}` : copy.question(qOpen, 0, 0));
    }
    return true;
  };
  if (mixed || queried) return reask();
  // ("no £30": the no is the reply to a yes / no read-back or question; to a "What is it?" question, no answer: asked again.)
  if (flowYesNo) { await flowReply(c, 'no', snap); return true; }
  if (qOpen && YES_NO_KINDS.has(qOpen.kind)) { await answerOrStray(c, { type: 'decline' }); return true; }
  return reask();
}

/**
 * Merge M1 (XR4-4): a yes or no these steps have read as the reply to the open flow's yes / no question is applied as that, even when
 * step 1-alone marked the whole text as no plain answer (c.notAnswer: "yes cancel" is not a plain answer, its "no" is). A flow that
 * takes nothing from it is let go in its one line: never in silence.
 */
async function flowReply(c: Ctx, reply: 'yes' | 'no', snap: Snapshot): Promise<void> {
  const held = c.state.flow;
  const was = c.notAnswer;
  c.notAnswer = false;
  const sentBefore = c.sent.length;
  try { await handleFlow(c, reply, { intent: { type: reply === 'yes' ? 'confirm' : 'decline' }, confidence: 1, source: 'rules' }, snap); } finally { c.notAnswer = was; }
  if (held && !c.state.flow && c.sent.length === sentBefore && !c.deferQuestions?.length) await say(c, 'reply', heldLetGoLine(held));
}

async function takeBackTurn(c: Ctx, raw: string, pending: Question | undefined, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flowYesNo = yesNoOpen(state.flow);
  // (Merge M7, T4 / MR4a finding 6: only the LAST question asked takes a not-clear reply. A set-up question under the forget-everything ask,
  // or under anything Stash asked since, never does: the forget ask reads it ("I haven't forgotten anything"), the older one waits.)
  const qYesNo = !state.flow && !!pending && YES_NO_KINDS.has(pending.kind) && pending.kind !== 'split_paid'
    && !(knowledgeOn() && forgetAllWaiting(state)) && setupIsLast(c, pending, raw);
  // Merge M2 (XR4-6): "no it was £40" at a read-back: the no lets the flow go (nothing saved) and one line says how to use the new amount.
  // To a set-up question: no answer (the amount is not what it asked); nothing applied, the question asked again.
  // (Merge M3, MR1a finding 4: at the bank-duplicate question, "no make it £15" changes nothing and the question is asked again, below.)
  if (noWithNewAmount(raw) && state.flow?.type !== 'same_payment') {
    // Merge M3 (MR1b F5): at "Undo the £12 on lunch?", "no wait it was £15" changes THAT spend to £15 when it was logged today (the undo
    // question names the last thing done), and the undo question is closed by that one line. Never "send it again" (a second log).
    const uf = state.flow?.type === 'undo_confirm' && !state.flow.held && !state.flow.ownTxnId ? state.flow : undefined;
    const rec = uf ? (state.undo ?? []).find((r) => (uf.recId ? r.id === uf.recId : r.at === uf.recAt)) : undefined;
    const spent = rec && !rec.undone && rec.change.kind === 'spend' ? state.txns.find((t) => rec.change.kind === 'spend' && t.id === rec.change.txn.id) : undefined;
    const to = spent ? moneyMentions(raw).map((m) => m.pence).filter((p) => p !== -spent.amount).at(-1) : undefined;
    if (uf && spent && to !== undefined && spent.date === snap.today && isOwnEntry(spent)) {
      state.flow = undefined;
      await fixItem(c, { type: 'amount', to, from: -spent.amount as Pence, explicit: true }, snap, spent.id);
      return true;
    }
    // (Merge M4, MR2b N14 c: the leftover offer has no amount of the person's to send again: its no only.)
    if (flowYesNo) { const offer = state.flow?.type === 'leftover'; await flowReply(c, 'no', snap); if (!offer) await say(c, 'reply', AMOUNT_SEND_AGAIN); return true; }
    // (A "did you mean" menu offering the old amount: let go in its one line, nothing logged; the same line on the new amount.)
    if (state.flow?.type === 'clarify') { const held = state.flow; state.flow = undefined; await say(c, 'reply', `${heldLetGoLine(held)} ${AMOUNT_SEND_AGAIN}`); return true; }
    const q = !state.flow && pending && pending.status === 'asked' && pending.kind !== 'split_paid' && pending.kind !== 'basket' ? pending : undefined;
    if (q) {
      q.askedAt = nowIso(c);
      await sayLocked(c, 'question', 'question', YES_NO_KINDS.has(q.kind) ? `${askCopy.TAKEN_BACK_QUESTION}\n\n${copy.question(q, 0, 0)}` : copy.question(q, 0, 0));
      return true;
    }
  }
  if (!flowYesNo && !qYesNo) return false;
  const back = takesBackYes(raw, snap.today, clearRest(c, snap)) ?? (flowYesNo && (yesWithOtherAmount(raw) || (state.flow?.type === 'same_payment' && noWithNewAmount(raw))) ? { cancel: false, after: '', amount: true } : null)
    ?? (takesBackNo(raw, snap.today, clearRest(c, snap)) ? { cancel: false, after: '' } : null);
  if (!back) return false;
  if (flowYesNo && back.cancel) {
    await flowReply(c, 'no', snap);
    return true;
  }
  // (Merge M3, MR1a finding 11: "yes cancel", "ok cancel" at a set-up question do what "cancel" does there: the question is skipped in its
  // one line, nothing answered.)
  if (qYesNo && back.cancel && pending && pending.status === 'asked') { await setupLeft(c, pending); return true; }
  // (Merge M6, MR3a finding 2: asked again ONCE. The second not-clear reply in a row to the same open item lets it go in its own line:
  // nothing applied, never asked a third time.)
  if (await letGoOnSecond(c, qYesNo ? pending : undefined)) return true;
  // (Nothing is applied. The flow's read-back as it was last said, found before anything else is sent this turn.)
  const flow = state.flow;
  const askedText = flow ? bareAsk(lastAskOf(state, flow)) : null;
  // (The bank-duplicate question is asked again on its own, without the spend's reply it came with.)
  const readBack = flow?.type === 'same_payment' && askedText ? askedText.match(/(?:^|[.!?]\s+)((?:Is that the|Is the) [^?]*\?)\s*$/)?.[1] ?? askedText : askedText;
  // (Merge M6: after a pause or take-back, "yes wait how much is left this week", only a question the code answers by itself, read-only, is
  // answered. Nothing in a not-clear reply is logged or started: "yes but £40 on games" logs nothing, M4's after-spend is gone.)
  if (back.after && codeQuestion(c, back.after, snap)) {
    state.flow = undefined; // (the question is read as its own message; the flow is put back after it)
    const was = c.holdNextQuestion;
    c.holdNextQuestion = true;
    try { await answerRest(c, back.after, refresh(state, c.now)); } finally { c.holdNextQuestion = was; if (flow && !state.flow) state.flow = flow; }
  }
  // (Open items, 19 Nov, MR8a B1: "move it" with a nudge sent after the leftover offer: closed, as a bare "yes" there is. Never a
  // yes-or-no line that does not show the question.)
  if (flow && state.flow === flow && !askedText) { state.flow = undefined; await say(c, 'reply', interruptCopy.QUESTION_CLOSED); return true; }
  if (flow && state.flow === flow) {
    // (Merge M4, MR2a finding 10: asked again on purpose, so it stays open and answerable: never let go as "under a newer question".)
    c.flowAsked = true;
    const head = 'separate' in back && back.separate ? `${askCopy.TAKEN_BACK} ${SEPARATE_SPEND}` : back.amount && flow.type !== 'same_payment' ? `${askCopy.TAKEN_BACK} ${AMOUNT_NOT_CHANGED}` : askCopy.TAKEN_BACK;
    await say(c, 'question', readBack && !/\/verify\//.test(readBack) ? `${head}\n\n${readBack}` : `${head} ${askCopy.YES_OR_NO}`);
    return true;
  }
  if (qYesNo && pending && pending.status === 'asked') {
    pending.askedAt = nowIso(c);
    await sayLocked(c, 'question', 'question', `${askCopy.TAKEN_BACK_QUESTION}\n\n${copy.question(pending, 0, 0)}`);
  }
  return true;
}

/**
 * Review fix 4 (H1): the open flow's own asking message as it was last sent: the newest message out, when the turn that sent it was
 * noted as asking for this flow (state.lastAsk), or when it asks in form (a question, or numbered options). Null otherwise.
 */
function lastAskOf(state: UserState, flow: FlowState): string | null {
  const out = state.outbox ?? [];
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i];
    if (m.kind === 'system') continue;
    const text = String(m.text ?? '');
    return state.lastAsk?.by === flowKey(flow) || m.kind === 'question' || asksQuestion(text) || /\n1 \S/.test(text) ? text : null;
  }
  return null;
}

/**
 * Gemini replies (19 Nov 2026): a correction that names one of their goals and nothing else ("no i meant the italy holiday goal",
 * "i meant the holiday one"). The goal, or null.
 */
function goalCorrection(raw: string, state: UserState): Goal | null {
  if (!correctsLast(raw)) return null;
  const goals = goalsNamedIn(raw, state.goals);
  if (goals.length !== 1) return null;
  const name = normaliseText(goals[0].name);
  const rest = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(name, ' ')
    .replace(/\b(?:no|nah|nope|sorry|i|meant|mean|what|was|asking|about|actually|the|my|goal|one|savings?|pot|please|for)\b/g, ' ').trim();
  return rest === '' ? goals[0] : null;
}

/** Gemini replies (19 Nov 2026): "and chase?" / "what about plaid" right after Stash said balances: that bank's or account's, or null. */
const BALANCE_FOLLOW = /^(?:and|what about|how about|and what about)\s+(?:my |the |in )?([a-z][a-z&'-]*(?: [a-z][a-z&'-]*)?)$/;
function balanceFollowUp(raw: string, state: UserState, now: Date): string[] | null {
  const m = BALANCE_FOLLOW.exec(normaliseText(raw).replace(/[?!.]+$/, '').trim());
  if (!m) return null;
  // (Stash's last message, or the one before a "Still open:" line that followed it. A long list's last bubble carries the "as of".)
  const said = state.outbox.filter((x) => x.kind !== 'system');
  const last = (/^Still open:/.test(said.at(-1)?.text ?? '') ? said.at(-2) : said.at(-1))?.text ?? '';
  if (!/\bas of \d/.test(last) || !/£\d[\d,]*\.\d\d/.test(last)) return null;
  return accountsReply(state, `my ${m[1]}`, { now });
}

/** Gemini replies (19 Nov 2026): what a correction asked for, when Stash's answer to it was already that ("That was already for this month."). */
function alreadyLine(raw: string, state: UserState): string {
  const t = normaliseText(raw);
  const period = /\b(today|yesterday|this week|last week|this month|last month)\b/.exec(t)?.[1];
  if (period) return `That was already for ${period}.`;
  const goals = goalsNamedIn(raw, state.goals);
  if (goals.length === 1) return `That was already your ${goals[0].name} goal.`;
  return 'That was already the one you asked about.';
}

/** An option said in words only, "one", "first", "the first one", "option two": a pick, never a yes (see its use in route). */
const PICK_WORD_ONLY = /^(?:the |option |number |choice )?(?:one|two|first|second|1st|2nd)(?: one| option)?(?: please| pls| plz| thanks| ta| then)?$/;
/**
 * Gemini replies (19 Nov 2026): the text is only the name or names a split read-back already holds ("sam", "with sam", "me and sam",
 * "sam and jay"), each a whole first name or whole name of someone in the draft. Anything more (a figure, another name, a verb) is not.
 */
export function splitNamesOnly(raw: string, draft: SplitDraft): boolean {
  const names = new Set(draft.people.flatMap((p) => { const n = normaliseText(p.name).trim(); return n ? [n, n.split(' ')[0]] : []; }));
  if (names.size === 0) return false;
  const t = normaliseText(raw).replace(/[.!]+$/, '').replace(/^(?:(?:just|only|with|me and|me &|and|its|it's|it is)\s+)+/, '').trim();
  const parts = t.split(/\s*(?:,|&|\band\b)\s*/).map((x) => x.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((x) => names.has(x));
}

/** Merge M6 (MR3a finding 2): the open item's question without a take-back or yes-or-no line said over it: a re-ask never stacks. */
const RE_ASK_HEADS = [askCopy.TAKEN_BACK, askCopy.TAKEN_BACK_QUESTION, askCopy.YES_OR_NO, interruptCopy.NOT_CAUGHT];
function bareAsk(text: string | null): string | null {
  if (!text) return text;
  const parts = text.split(/\n\s*\n/);
  while (parts.length > 1 && RE_ASK_HEADS.some((h) => parts[0].trim().startsWith(h))) parts.shift();
  return parts.join('\n\n');
}
/**
 * Merge M6 (MR3a finding 2): the open yes / no item was asked again by a take-back or yes-or-no line as Stash's last message, and this
 * reply is again not clear: it is let go in its own line, nothing applied (a flow: its let-go line; a set-up question: left, as a way out
 * leaves it). Never asked a third time. False when the last message was not such a re-ask.
 */
async function letGoOnSecond(c: Ctx, q: Question | undefined): Promise<boolean> {
  const { state } = c;
  const last = lastBeforeTurn(c)?.text ?? '';
  if (!RE_ASK_HEADS.slice(0, 3).some((h) => last.trim().startsWith(h))) return false;
  const flow = state.flow;
  if (flow && yesNoOpen(flow)) {
    state.flow = undefined;
    await say(c, 'reply', heldLetGoLine(flow));
    return true;
  }
  if (!flow && q && q.status === 'asked' && YES_NO_KINDS.has(q.kind) && last.includes(q.prompt.split('\n')[0])) {
    await setupLeft(c, q);
    return true;
  }
  return false;
}

/** Review fix 3 (finding 7): the yes / no, then the rest, then the open question last (see the rule at its call in route). */
async function leadThenRest(c: Ctx, raw: string, pending: Question | undefined, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  // (Merge M6: a yes or no is applied with a rest only when the one reader says the rest is (c): clearRest. Anything else is no clear
  // reply, takeBackTurn's: never applied here.)
  const rd = readReply(raw);
  const notClear = rd.lead !== null && (rd.kind === 'doubt' || rd.kind === 'cancel' || (rd.kind === 'rest' && !clearRest(c, snap)(rd)));
  const lead = splitLeadingReply(raw) ?? bareLead(raw, state);
  if (!lead) return false;
  const own = (k: Question['kind']) => k === 'basket' || k === 'split_paid';
  // (Merge M7, MR4a finding 10: the bank-duplicate question too: "yes what's my balance" counts it once, then answers the question.)
  const flowYesNo = yesNoOpen(state.flow);
  // (Merge M4, MR2a finding 5: a yes / no set-up question takes the yes or no only when it is the last thing asked; otherwise the rest is
  // answered and the question asked again last, as a "What is it?" question is.)
  const last = !!pending && setupIsLast(c, pending, raw);
  const qYesNo = !state.flow && !!pending && YES_NO_KINDS.has(pending.kind) && !own(pending.kind) && last;
  const qOther = !state.flow && !!pending && (!YES_NO_KINDS.has(pending.kind) || !last) && !own(pending.kind) ? pending : undefined;
  if (!flowYesNo && !qYesNo && !qOther) return false;
  // (Review MR5a A3: the lead is applied only when the one reader read the SAME lead from the text: "right, how much is left this week",
  // "fine 🤔 how much…", "correct? how much…" are no yes to the reader, so nothing is applied here.)
  if ((flowYesNo || qYesNo) && (notClear || rd.lead !== lead.reply)) return false;
  const restRead = parseRules(lead.rest, { today: snap.today });
  const restChanges = restRead.confidence >= RULES_SURE && !['smalltalk', 'answer', 'confirm', 'decline', 'unknown'].includes(restRead.intent.type) && !READ_ONLY.has(restRead.intent.type);
  const restAsks = asksQuestion(lead.rest) || codeFits(c, lead.rest, snap) || !!readOnlyFits(c, lead.rest, snap);
  // (A rest that neither asks nor changes anything, "yes cheers mate", "no i haven't", is left to the steps below: the yes is the reply.
  // A bare thing, "yes pizza", is answered as its own message after the yes, unless the question asked "What is it?": then the word
  // may be its answer, read by that question's own steps below.)
  if (!restChanges && !restAsks && !('bare' in lead && !qOther)) return false;
  c.holdNextQuestion = true;
  c.deferQuestions = [];
  try {
    if (qYesNo) await answerOrStray(c, { type: lead.reply });
    else if (flowYesNo) { c.deferFollowing = true; await flowReply(c, lead.reply === 'confirm' ? 'yes' : 'no', snap); }
  } finally { c.holdNextQuestion = false; c.deferFollowing = false; }
  const flow = state.flow;
  state.flow = undefined; // (the rest is read as its own message; a flow still open is put back after it)
  try {
    const after = refresh(state, c.now);
    await answerRest(c, lead.rest, after);
  } finally { if (flow && !state.flow) state.flow = flow; }
  const held = c.deferQuestions ?? [];
  c.deferQuestions = undefined;
  for (const q of held) { c.locked = q.lock; await say(c, q.kind ?? 'question', q.text); }
  // (The "What is it?" question the yes / no did not answer: still open, asked again last, as it was first asked.)
  if (qOther && qOther.status === 'asked' && !state.flow && held.length === 0) {
    qOther.askedAt = nowIso(c);
    await sayLocked(c, 'question', 'question', copy.question(qOther, 0, 0));
  }
  return true;
}

/**
 * Review fix 3 (finding 7): "yes pizza", "no tesco": a yes or no, then ONE word naming a thing bought (an everyday buy, a kind of spending,
 * a shop their payments are named by). splitLeadingReply wants two words after the yes, so this one word was dropped with the yes applied.
 */
const BARE_THING = /^(?:pizza|burger|chips|curry|kebab|sushi|beer|wine|cinema|gym|clothes|shoes|trainers|books?|games?|presents?|gifts?)$/;
function bareLead(raw: string, state: UserState): { reply: 'confirm' | 'decline'; rest: string; bare: true } | null {
  const m = /^(yes|yeah|yep|yup|yea|no|nah|nope)[\s,.!-]+([a-z][a-z'&-]*)[\s.!?]*$/.exec(normaliseText(String(raw ?? '')));
  if (!m) return null;
  const w = m[2];
  if (!(EVERYDAY_BUY.test(w) || BARE_THING.test(w) || kindsOf(w).length > 0 || namesShop(w, state))) return null;
  return { reply: /^(?:no|nah|nope)$/.test(m[1]) ? 'decline' : 'confirm', rest: w, bare: true };
}

/** Review fix 3 (finding 7): the rest after a leading yes / no, answered as its own message; never dropped. */
async function answerRest(c: Ctx, text: string, snap: Snapshot): Promise<void> {
  const r = parseRules(text, { today: snap.today });
  if (codeFits(c, text, snap) && (await askedAnswerTurn(c, text, r, snap))) return;
  const ro = readOnlyFits(c, text, snap);
  if (ro === 'accounts') return sayAccounts(c, text);
  if (ro === 'intent') return execute(c, r.intent, text, snap);
  // (Anything else is routed exactly as it would be on its own, with nothing open to take it: a spend is logged, "can I afford drinks
  // tomorrow?" gets its afford answer, a question no code answers gets the model or the honest line.)
  const was = c.parked;
  c.parked = true;
  try { await route(c, text); } finally { c.parked = was; }
}

/** Review fix 2 (finding 6): the fixed read-only replies a rest after "no" may get: today, the week, the bills, the goals, the accounts. */
const READ_ONLY = new Set<Intent['type']>(['spend_today', 'week_status', 'upcoming_bills', 'goals_list']);
function readOnlyFits(c: Ctx, text: string, snap: Snapshot): 'intent' | 'accounts' | null {
  if (accountsReply(c.state, text, { now: c.now })) return 'accounts';
  const r = parseRules(text, { today: snap.today });
  return r.confidence >= RULES_SURE && READ_ONLY.has(r.intent.type) && rulesOwnQuestion(text, r.intent.type) ? 'intent' : null;
}

/** The accounts reply as step 4-balance sends it (security S4.4: locked; one bubble per bank outside private mode). */
async function sayAccounts(c: Ctx, raw: string): Promise<void> {
  const bal = accountsReply(c.state, raw, { now: c.now });
  if (!bal) return;
  if (privateModeOn(c.state) || bal.length === 1) return sayLocked(c, 'balance', 'reply', bal.join('\n\n'));
  for (const bubble of bal) await sayLocked(c, 'balance', 'reply', bubble);
}

/** A code answer would take this text (reads only: nothing is said or changed). */
function codeFits(c: Ctx, text: string, snap: Snapshot): boolean {
  return !!codeAnswer(text, c.state, snap, c.now, true) || !!accountCompareReply(text, c.state, c.now) || !!gotLead(text, c.state, snap);
}

/** A code answer (brain/askAnswers.ts), under its own private-mode lock exactly as the fixed reply for that topic (security S4.4). */
function sayCode(c: Ctx, code: CodeReply): Promise<void> {
  return code.lock ? sayLocked(c, code.lock, 'reply', code.text) : say(c, 'reply', code.text);
}

/** OPEN_CHAT_ENABLED with a model: a shopping request in any wording goes to the ordinary find; anything else gets a guarded answer. */
async function openTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  if (!openChatOn() || !c.deps.llm || hasBankDetails(raw) || isSplitTalk(raw)) return false;
  // (A text plainly about their own money is not sent for a shop reading: the answer was always "not a search", openChat.ts worthShopRead.)
  if (worthShopRead(raw) && await shopTurn(c, raw, snap)) return true;
  return openAnswer(c, raw, snap);
}

/**
 * Terra round 7 (brain/generalAsk.ts generalMoneyAsk): a general money question, with a model, nothing open and no pick asked for, is the
 * open answer's. True when it was answered (or the plain miss line was said); false leaves it to the router as before (no model, a flow,
 * bank details, split talk, advice, a screened text).
 */
async function generalTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { deps, state } = c;
  if (c.images || c.rewritten || c.screened || state.flow || !deps.llm || !openChatOn()) return false;
  if (!generalMoneyAsk(raw) || hasBankDetails(raw) || isSplitTalk(raw) || needsAdvice(raw) || offMoney(raw) !== null) return false;
  if (await openAnswer(c, raw, snap)) return true;
  c.readOnly = true;
  await say(c, 'reply', GENERAL_MISS);
  return true;
}

/** OPEN_CHAT_ENABLED: the model says whether the text asks to find something to buy; if so, the ordinary find runs. */
async function shopTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  if (!openChatOn() || !c.deps.llm || hasBankDetails(raw)) return false;
  if (findOn() && typeof c.deps.llm.structured === 'function') {
    // P1/P2 audit: masked like every chat turn (prompt.ts maskForModel: owe-note and bank payee names to 'someone', the full name to the
    // first name, token links, secrets, account-like numbers), not only emails and long numbers. Changes only what the model sees.
    // Guardrails B2: cut like every message to a model (prompt.ts preCut, then MODEL_MESSAGE_MAX_CHARS).
    const out = await c.deps.llm.structured(SHOP_PROMPT, cleanModelText(maskForModel(preCut(scrubOwn(raw), MODEL_MESSAGE_MAX_CHARS), namesToRedact(c.state)), MODEL_MESSAGE_MAX_CHARS));
    const reading = parseShopReading(raw, out);
    if (reading) {
      const sentence = shopSentence(reading, findLimitSign(c.state));
      // (Live findings L5: their own words go with it, so a gift with no thing named is asked about ("What sort of thing does she like?").)
      const giftLimit = reading.max !== null ? `${findLimitSign(c.state)}${reading.max}` : undefined;
      if (await findTurn(c.state, sentence, { deps: c.deps, userId: c.userId, snap, now: c.now, intent: 'unknown', say: (kind, text) => say(c, kind, text), giftText: raw, ...(giftLimit ? { giftLimit } : {}) })) return true;
    }
  }
  return false;
}

function scrubOwn(raw: string): string {
  return raw.replace(/\S+@\S+/g, '[email]').replace(/\+?\d[\d ]{9,}\d/g, '[number]');
}

/** A guarded model answer with the engine's facts. False (nothing said) when there is no model or the guard rejects the reply. */
async function openAnswer(c: Ctx, raw: string, snap: Snapshot, o: { redo?: boolean } = {}): Promise<boolean> {
  const { deps, state } = c;
  if (!openChatOn() || !deps.llm || hasBankDetails(raw) || isSplitTalk(raw)) return false;
  // (Conversation push: the fact groups added for questions go only when the question, or the last turn it leans on, needs them.)
  const lastStash = [...state.outbox].reverse().find((m) => m.kind !== 'system')?.text ?? '';
  const facts = moneyFacts(state, snap, { ask: `${raw}\n${lastStash}` });
  // Quality push: `redo` (styleTurn: "more detail" / "keep it short" after this question) gives a MODEL answer again at the new length.
  // An answer made by code below is the same at every length, so it is not sent twice: nothing is said (false).
  const fixed = cheapestReply(raw, facts) ?? billsMonthReply(raw, facts, snap.today);
  if (fixed) { if (o.redo) return false; await say(c, 'reply', fixed); return true; }
  const listed = spendListReply(raw, state, snap);
  if (listed) { if (o.redo) return false; await sayLocked(c, 'payments', 'reply', listed); return true; } // (security S4.4)
  const compared = comparisonReply(raw, facts);
  if (compared) { if (o.redo) return false; c.readOnly = true; await say(c, 'reply', compared); return true; }
  // Quality push (live rig, 17 Nov 2026): "what did we talk about yesterday?" is answered from their own messages by code (the model
  // mixed up the days). The answer and its closing question go as two messages. (Polish run: route reads it first, recapTurn.)
  if (recapAsked(raw)) { if (o.redo) return false; if (await recapTurn(c, raw, snap)) return true; }
  // Conversation memory (brain/carryOn.ts): a text that names an action or leans on the chat is read for what it carries on from
  // before a model answers it in words (a reply can only talk; "i need to pay jay back for the cinema" is a send).
  if (!o.redo && (worthCarry(raw) || !!state.inbox.at(-1)?.replyTo)) await carryOrGoOn(c, raw);
  // Conversation push: the model is asked for one text's open answer once per turn (questionTurn may already have asked and been refused).
  if (c.openTried === raw && !o.redo) return false;
  c.openTried = raw;
  const ctx = buildChatContext(state, snap, facts.figures, 'open');
  ctx.allowedDates = [...new Set([...(ctx.allowedDates ?? []), ...facts.dates])];
  // Follow-ups ("which of those is cheapest?", "and last month?"): the figures Stash itself said in its last few messages may be said
  // again. They were Stash's own checked replies or search results, never the person's or a model's guess.
  // Quality push: an amount in a note they asked Stash to keep ("remember my rent goes up to £900") is theirs, not the engine's: shown
  // back in "what do you remember", it is still never a figure a model may say.
  const typed = new Set((state.memories ?? []).filter((m) => m.kind === 'note').flatMap((m) => m.label.match(/[£₦]\s?\d[\d,]*(?:\.\d{1,2})?/g) ?? []));
  const said = state.outbox.slice(-6).flatMap((m) => m.text.match(/[£₦]\s?\d[\d,]*(?:\.\d{1,2})?/g) ?? []).filter((f) => !typed.has(f));
  // (Review fix 2: the days until the next pay are income, a locked topic: never in a private context.)
  const counts = [...facts.counts, ...(privateModeOn(state) ? [] : facts.incomeCounts ?? [])];
  ctx.allowedNumbers = [...new Set([...ctx.allowedNumbers, ...counts.map((n) => n.split(' ')[0]), ...said])];
  ctx.ai = { ...(ctx.ai ?? {}), facts: facts.prompt };
  // Terra round 7: a general money question's reply is checked as a general one (guard.ts): it may name a product, a percentage, a length
  // of time or a number they typed; a money figure is still only the engine's.
  const general = generalMoneyAsk(raw);
  if (general) ctx.general = { typed: typedNumbers(raw) };
  const text = userTextForModel(raw, ctx);
  // One retry: the checker's reason goes back with the question, so a figure said with the wrong meaning or a day counted ("in two
  // weeks") is said again correctly. A second rejection falls back to the router's own reply.
  let reason: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ask = reason === null ? text : retryAsk(text, reason, ctx.replyDetail);
    const reply = await watchedModel(c, () => deps.llm!.reply(ask, ctx));
    if (reply === null) return false;
    const verdict = guardReply(reply, ctx);
    // (Polish run, rig D row 19: a payer the model saw as 'someone' is named back for the person, payerNamesBack; not in private mode.)
    // (Live findings L8: a payee seen only as 'someone' is said as a payment, never "£7.40 at someone".)
    const shown = verdict.ok ? noSomeonePayee(privateModeOn(state) ? verdict.text : payerNamesBack(verdict.text, state, snap)) : '';
    if (verdict.ok && !shown.trim()) return false;
    // Conversation push (tester D: "can u explain that a bit more" got the same answer again): a reply word for word the same as Stash's
    // last message is never sent. Asked once more with that reason; the same again, the plain "nothing more to add" line.
    // (A re-answer at a new length that comes out the same is simply not sent again: the style line says what changed. A fresh question
    // whose answer came out as the last message falls back to the rules' reply; only a follow-up gets the plain "nothing more" line.)
    // (Live findings L1, 19 Nov 2026: "hmm ok" got the same long arithmetic again behind a new first sentence, which the word-for-word
    // check let through. nearRepeat also catches that, and a long paragraph said again.)
    if (verdict.ok && (sameAsLastSent(state, shown) || nearRepeat(state, shown))) {
      if (o.redo) return false;
      if (attempt === 0) { reason = 'it repeated your last message word for word: say something new about it, or say plainly there is nothing more to add'; continue; }
      if (!c.noRepeat) return false;
      await say(c, 'reply', askCopy.NOTHING_MORE);
      return true;
    }
    // (Asked to explain or say more, a model often restates its last message before the new part: only the new part is sent.)
    const fresh = verdict.ok ? afterRestated(state, shown) : null;
    if (verdict.ok) {
      c.readOnly = true; // (fix round 1: a model's answer to an open question changes nothing)
      modelLock(c, ctx);
      // (Terra round 7: a general answer's closing offer of their figures, "Do you want to see your spending for this month?", is dropped:
      // off the subject, and no yes to it would be taken.)
      const answer = fresh ?? shown;
      await sayBubbles(c, withNoteLine(asParagraphs(general ? dropClosingOffer(answer) ?? answer : answer), noteLineFor(state, raw, c.now)));
      return true;
    }
    reason = verdict.reason;
    const at = nowIso(c);
    keepGuardLog(state, at, reply, verdict.reason);
    if (deps.guardLog) deps.guardLog({ at, userId: c.userId, reason: verdict.reason, reply });
    else deps.log?.(`${at} ${c.userId} ${verdict.reason} :: ${reply}`);
    // Terra round 6 (G1): a reply that only says Stash cannot (or only) do something is a wrong no, not unsafe content: asked once more
    // with that reason (retryAsk points it at the answer). The second reply goes through the same guard; a second no falls through below.
    if (verdict.reason === DENIAL_REASON && attempt === 0) continue;
    // Terra round 7: a general question's reply that told them what to do ("it's best to pay on time") is asked once more for how it
    // works; a second one is the plain miss line (generalTurn), never the can't-advise line for a question that asked no pick.
    if (general && adviceReason(verdict.reason)) { if (attempt === 0) continue; return false; }
    // (A general question's unsafe reply, a link or a claim: no second ask, and the plain miss line, never "I didn't follow" or money-only.)
    if (general && unsafeReason(verdict.reason)) return false;
    // Hardening A5: a link, a phone number, a claim that something was done, or content that is not money is never asked again: the
    // person gets the one fixed line (never a status they did not ask for).
    // Hardening round 3: a text about money ("lunch 12", "Bill paid me", "stop the reminders") never gets the off-money line because a
    // model's reply to it was refused: the router's own reply goes instead.
    if (unsafeReason(verdict.reason) && !adviceReason(verdict.reason) && moneyish(raw)) return false;
    if (adviceReason(verdict.reason)) { await say(c, 'reply', copy.cantAdvise(adviceCountry(c.state))); return true; }
    // Terra round 4 (H1): the money-only line only for a text that really is about something else. A text about what was just said, an
    // action on a spend, money between people ("that was for work tbh", "nah delete the brother one"), or one sent while a question of
    // Stash's is open, gets the neutral line (and the open question once more: say).
    if (unsafeReason(verdict.reason)) {
      const offTopic = !!offMoney(raw) || verdict.reason === 'unsafe: not about money'
        || (!moneyTalk(raw) && !c.flowAtStart && !state.flow && !openQuestion(state, c.now));
      await say(c, 'reply', offTopic ? MONEY_ONLY : NOT_FOLLOWED);
      return true;
    }
  }
  return false;
}

/**
 * Conversation push: a reply that opens with Stash's last message, word for word, then adds more: the part after it (null when it does
 * not open so, or too little is left to stand alone).
 */
function afterRestated(state: UserState, text: string): string | null {
  const last = [...state.outbox].reverse().find((m) => m.kind !== 'system' && m.kind !== 'question');
  if (!last || last.text.length < 40) return null;
  const flat = (x: string) => x.replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();
  const a = flat(text); const b = flat(last.text);
  if (!a.toLowerCase().startsWith(b.toLowerCase())) return null;
  // (Cut where the restated part ends in the reply as written: after the paragraph that closes it.)
  const paras = text.split(/\n\s*\n/);
  let k = 0; let acc = '';
  while (k < paras.length && flat(acc).length < b.length) { acc = acc ? `${acc}\n\n${paras[k]}` : paras[k]; k++; }
  const rest = paras.slice(k).join('\n\n').trim();
  return flat(acc).toLowerCase() === b.toLowerCase() && rest.length >= 40 ? rest : null;
}

/**
 * Live findings L1 (19 Nov 2026): a reply that says one of Stash's last three messages again behind a new first sentence ("I understand
 * it's a lot to take in. You are currently £2,240 over…" after "I understand, and I can see why… You are currently £2,240 over…"), or
 * whose main part is a long paragraph said word for word before. Short replies are never caught (a figure said again is fine).
 */
export function nearRepeat(state: UserState, text: string): boolean {
  const said = state.outbox.filter((m) => m.kind !== 'system').slice(-3).map((m) => m.text);
  const flat = (x: string) => x.replace(/[*_]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const body = (x: string) => flat(x).replace(/^[^.!?]*[.!?]\s+/, '');
  const mine = flat(text);
  const mineBody = body(text);
  const paras = text.split(/\n\s*\n/).map(flat).filter((p) => p.length >= 80 && p.length >= mine.length * 0.5);
  return said.some((s) => (mineBody.length >= 80 && mineBody !== mine && mineBody === body(s)) || paras.some((p) => flat(s).includes(p)));
}

/** Conversation push: the same words (spacing, case and *bold* aside) as Stash's last message to them. */
function sameAsLastSent(state: UserState, text: string): boolean {
  const said = state.outbox.filter((m) => m.kind !== 'system').slice(-3).map((m) => m.text);
  const flat = (x: string) => x.replace(/[*_]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const mine = flat(text);
  // (The last message, or the last two or three together: a reply sent as several bubbles.)
  for (let k = 1; k <= said.length; k++) if (flat(said.slice(-k).join('\n\n')) === mine) return true;
  return false;
}

/**
 * Quality push (17 Nov 2026): a reply as the chat messages it is sent as (copy/format.ts replyBubbles): the answer, then a closing
 * question on its own; at most MAX_BUBBLES. A reply that is a locked topic (security S4.4, private mode) stays one message, so all of
 * it goes behind the one verify link.
 */
async function sayBubbles(c: Ctx, text: string): Promise<void> {
  const bubbles = c.locked ? [text] : replyBubbles(text, undefined, { questionSentence: true });
  // Review fix 1 (finding 8f): the plan offer rides the first plain message (say). When the reply ends on its own question, the offer
  // would sit on bubble 1 and a "yes" meant for the question would answer the offer: no offer this turn (it is asked another time).
  if (bubbles.length > 1 && /\?/.test(bubbles[bubbles.length - 1])) c.planOffer = false;
  for (let i = 0; i < bubbles.length; i += 1) {
    if (i === 0) { await say(c, 'reply', bubbles[i]); continue; }
    // Review fix 1 (finding 8e): the answer went; a later bubble that cannot be sent is logged and the rest dropped, never followed by
    // the "something went wrong" line (the turn did not fail: they have their answer).
    try {
      await say(c, 'reply', bubbles[i]);
    } catch (err) {
      c.deps.log?.(`reply bubble ${i + 1} of ${bubbles.length} not sent (${errorName(err)}) for ${maskUserId(c.userId)}`);
      return;
    }
  }
}

/**
 * Review fix 2 (finding 1): the person's own note on what a model reply was about, shown by the code in their own words
 * ('Your note: "I get paid on the 25th"'), so a model never has to state a day that is only in a note. Only for a question about pay or
 * a bill, only a note with a day in it about the same thing, at most one per reply, never in private mode, and not when the same note
 * was shown in Stash's last few messages. Null otherwise.
 */
const NOTE_SHOWN_TURNS = 6;
const PAY_SUBJECT = /\b(?:paid|pay ?day|pay(?:check|cheque)?|salary|wages?|income|universal credit|child benefit|benefits?|pension|money (?:in|coming in))\b/;
const BILL_SUBJECTS = ['rent', 'council tax', 'gym', 'phone', 'mobile', 'water', 'energy', 'gas', 'electric', 'electricity', 'broadband', 'internet', 'wifi',
  'netflix', 'spotify', 'insurance', 'mortgage', 'car', 'loan', 'credit card', 'tv licence', 'subscription', 'direct debit'];
const NOTE_DAY = /\b\d{1,2}(?:st|nd|rd|th)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:end|start|beginning|middle) of (?:the|each|every) month\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\bevery (?:week|fortnight|two weeks|four weeks|month)\b/i;
function subjectsOf(text: string): Set<string> {
  const t = normaliseText(text);
  const out = new Set<string>();
  if (PAY_SUBJECT.test(t)) out.add('pay');
  for (const b of BILL_SUBJECTS) if (new RegExp(`\\b${b}s?\\b`).test(t)) out.add(b);
  return out;
}
export function noteLineFor(state: UserState, raw: string, now: Date): string | null {
  if (privateModeOn(state)) return null;
  const asked = subjectsOf(raw);
  if (asked.size === 0) return null;
  const notes = (state.memories ?? []).filter((m) => m.kind === 'note' && m.status === 'active' && NOTE_DAY.test(m.label));
  let best: { label: string; shared: number } | null = null;
  for (const n of notes) {
    const shared = [...subjectsOf(n.label)].filter((x) => asked.has(x)).length;
    if (shared > 0 && (!best || shared > best.shared)) best = { label: n.label, shared };
  }
  if (!best) return null;
  const line = `${NOTE_SHOWN_PREFIX}${best.label}"`;
  if (state.outbox.slice(-NOTE_SHOWN_TURNS).some((m) => m.text.includes(line))) return null;
  void now;
  return line;
}
/** The note line as the last paragraph, or just before a closing question so the question stays last. */
function withNoteLine(text: string, line: string | null): string {
  if (!line) return text;
  const paras = text.split(/\n{2,}/);
  const last = paras[paras.length - 1] ?? '';
  if (paras.length > 1 && /\?\s*$/.test(last)) return [...paras.slice(0, -1), line, last].join('\n\n');
  return `${text}\n\n${line}`;
}

/** Review fix 2 (finding 8c): the fixed answer for what a refused open question was about, or null for the generic one. */
function refusedTopic(raw: string, state: UserState): Intent['type'] | null {
  const t = normaliseText(raw);
  if (/\b(?:bills?|subscriptions?|direct debits?|coming out|due|rent|council tax|netflix|spotify)\b/.test(t)) return 'upcoming_bills';
  if (/\b(?:goals?|saving for|savings?)\b/.test(t) && state.goals.some((g) => g.status === 'active')) return 'goals_list';
  // (Terra round 3, S1: "when was my pension last paid" got the week's sum. Only a text about how the week was worked out gets it now.)
  if (/\b(?:budget|worked out|why is my week|weekly amount|money (?:in|coming in))\b/.test(t) && modelReadFits('explain', raw)) return 'explain';
  if (/\b(?:today|daily|a day|per day|afford)\b/.test(t)) return 'spend_today';
  if (/\b(?:spend\w*|spent|week|doing|on track|left)\b/.test(t)) return 'week_status';
  return null;
}

/**
 * Review fix 2 (findings 4, 5): an ALWAYS style form or a role-play wish, read before any open question or flow. A flow or set-up
 * question that was open stays open, untouched, and is not asked again this turn; the last answer is given again at the new length
 * (as styleTurn does) unless a flow is open.
 */
async function styleAlwaysTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const read: StyleRead = roleplayWish(raw) ? { refused: 'cant_hold' } : alwaysStyle(raw);
  if (!read) return false;
  migrateStyle(c.state);
  // (Only an open flow stops the re-answer: a set-up question is open for nearly every new person, and the re-answer never touches it.)
  await applyStyleRead(c, read, raw, snap, { noRedo: !!c.state.flow });
  return true;
}

/** "any questions for me?", "what's still open", "questions": an open set-up question shown again (finding 6), or one line when none. */
const OPEN_QUESTIONS_ASK = /^(?:(?:do you have|have you got|got|you got) )?any (?:more |other )?questions(?: for me)?|^(?:what'?s|what is|anything) still open|^questions$|^what (?:questions|else) do you (?:need|want) to (?:know|ask)(?: me)?|^(?:is there )?anything you need (?:to know )?from me$/;
async function openQuestionsAsk(c: Ctx, raw: string): Promise<boolean> {
  if (!OPEN_QUESTIONS_ASK.test(normaliseText(raw).replace(/[?.!]+/g, '').trim())) return false;
  const { state } = c;
  const flow = state.flow?.type === 'free_text_answer' ? state.flow : undefined;
  const asked = state.questions.filter((q) => q.status === 'asked' && q.kind !== 'basket' && q.kind !== 'split_paid')
    .sort((a, b) => ((a.askedAt ?? '') < (b.askedAt ?? '') ? 1 : -1));
  const q = (flow ? asked.find((x) => x.id === flow.questionId) : undefined) ?? asked[0];
  if (!q) { await say(c, 'reply', interruptCopy.NOTHING_OPEN); return true; }
  q.askedAt = nowIso(c);
  q.stillShownAt = nowIso(c);
  await sayLocked(c, 'question', 'question', flow?.amount === true && flow.questionId === q.id ? interruptCopy.setupAmountStillLine() : interruptCopy.setupStill(q));
  return true;
}

/** The code-built recap ("what did we talk about yesterday?"); false when the text is not that question. */
async function recapTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const recap = recapReply(raw, recapTurns(state), snap.today, (d) => dayWords(d as IsoDay, snap.today));
  if (!recap) return false;
  c.readOnly = true; // (fix round 1: a recap changes nothing)
  // Review fix 2 (finding 3): the recap lists their own old texts (any locked topic can be in them): in private mode it goes behind
  // the verify step like the locked topics (FAIL-SAFE: 'unclassified').
  if (privateModeOn(state)) { await sayLocked(c, 'unclassified', 'reply', recap); return true; }
  await sayBubbles(c, recap);
  return true;
}

/** Their own messages before this one, oldest first, each with its day in their time zone (for recapReply). Blank ones left out. */
function recapTurns(state: UserState): { text: string; day: string }[] {
  const tz = timeZoneFor(state.profile);
  return state.inbox.slice(0, -1).filter((m) => m.text.trim() !== '').map((m) => ({ text: m.text.trim(), day: toLocalIsoDay(new Date(m.at), tz) }));
}

/**
 * Their words (brain/theirWords.ts): a rename, or the answer to "What would you like me to call payees instead?" (the very next text
 * only, within WORDS_ASK_MS). True when it answered. A text that is neither is left to routing exactly as it was.
 */
async function wordsTurn(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  const current = wordsOf(state.replyStyle?.words);
  const ask = state.wordsAsk;
  state.wordsAsk = undefined;
  const read = readWords(raw, current);
  if (!read && ask && recent(ask.at, c.now, WORDS_ASK_MS)) {
    if (declinesAsk(raw)) { await say(c, 'reply', styleCopy.WORD_ASK_DROPPED); return true; }
    const typed = readAskAnswer(raw);
    const checked = typed ? checkWord(typed, ask.term, ownNamesFor(state), current) : null;
    if (!checked || ('refused' in checked && (checked.refused === 'shape' || checked.refused === 'not_a_label'))) return false;
    return saveWord(c, ask.term, checked);
  }
  if (!read) return false;
  if ('clearAll' in read) { clearWords(state, c.now); await say(c, 'reply', styleCopy.WORDS_CLEARED); return true; }
  if ('clear' in read) { setWord(state, read.clear, null, c.now); await say(c, 'reply', styleCopy.wordCleared(read.clear)); return true; }
  if ('ask' in read) {
    state.wordsAsk = { term: read.ask, at: nowIso(c) };
    await say(c, 'question', styleCopy.wordAsk(read.ask, current[read.ask]));
    return true;
  }
  return saveWord(c, read.set, checkWord(read.typed, read.set, ownNamesFor(state), current));
}

/** Their goals' and accounts' names: never a label, never read as Stash's word. (A bank record without its accounts gives none.) */
function ownNamesFor(state: UserState): string[] {
  let accounts: string[] = [];
  try { accounts = accountNamesOf(state); } catch { accounts = []; }
  return [...(state.goals ?? []).map((g) => g.name), ...accounts];
}

async function saveWord(c: Ctx, term: TermId, checked: WordCheck): Promise<boolean> {
  const { state } = c;
  if ('same' in checked) {
    if (wordsOf(state.replyStyle?.words)[term]) setWord(state, term, null, c.now);
    await say(c, 'reply', styleCopy.wordCleared(term));
    return true;
  }
  if ('refused' in checked) {
    // (A word that would clash keeps the question open for one more try.)
    if (checked.refused !== 'not_a_label') state.wordsAsk = { term, at: nowIso(c) };
    await say(c, 'question', styleCopy.wordRefused(checked.refused, checked.takenBy));
    return true;
  }
  setWord(state, term, checked.word, c.now);
  await say(c, 'reply', styleCopy.wordSaved(term, checked.word));
  return true;
}

/**
 * Quality push: "keep it short", "more detail please", "no emojis", "call me Sam" (brain/replyStyle.ts). True when it answered. `open`:
 * a flow or a recent question of Stash's is waiting (review fix 1, finding 6): then only a text plainly about replies is read.
 */
async function styleTurn(c: Ctx, raw: string, snap: Snapshot, open: boolean): Promise<boolean> {
  migrateStyle(c.state); // review fix 1 (finding 3): an older save's free-text notes are dropped (saved with the turn)
  if (c.images?.length) return false;
  const read = readStylePref(raw, styleOf(c.state), { open });
  if (!read) return false;
  await applyStyleRead(c, read, raw, snap);
  return true;
}

/**
 * Saves a style change and says so. When it changes the length right after an answer ("can you go into more detail" after "what's
 * coming out"), that answer is given again at the new length first, then one line that it will stay that way: they never ask twice.
 */
async function applyStyleRead(c: Ctx, read: NonNullable<StyleRead>, raw: string, snap: Snapshot, o: { noRedo?: boolean } = {}): Promise<void> {
  if ('refused' in read) return say(c, 'reply', styleCopy.styleRefused(read.refused));
  const before = detailOf(c.state);
  applyStyleChange(c.state, read.change, c.now);
  const after = detailOf(c.state);
  // Conversation push (tester D: "can u explain that a bit more" repeated the answer): an ask to EXPLAIN the last answer keeps the
  // standing "more detail" (builder M) and gets an explanation of that answer from the model with the thread, never the same answer again.
  if (read.change.redo && !o.noRedo && after === 'detailed' && EXPLAIN_LAST.test(normaliseText(raw)) && c.deps.llm && openChatOn() && (await openAnswer(c, raw, snap))) {
    if (after !== before) await say(c, 'reply', styleCopy.styleKept(after));
    return;
  }
  if (read.change.redo && !o.noRedo && after !== 'normal' && (await redoLastAnswer(c, raw, snap))) {
    if (after !== before) await say(c, 'reply', styleCopy.styleKept(after));
    return;
  }
  return say(c, 'reply', styleCopy.styleSaved(read.change));
}

/** "explain that a bit more", "what do you mean", "elaborate", "break that down": about Stash's last answer. */
const EXPLAIN_LAST = /\b(?:explain|what do you mean|what does (?:that|it) mean|elaborate|break (?:it|that) down|more about (?:that|it)|say more|expand on)\b/;

/** A re-answer is only for a question asked this recently, and answered by Stash since. */
const REDO_WINDOW_MS = 2 * 60 * 60 * 1000;
/**
 * The fixed answers that may be given again: they only read, never change anything, and their text changes with the length (copy is
 * never sent twice the same). Review fix 1: "keep it short" after a list (bills, goals) only saves the preference: the short form of a
 * list is the same list, so it is not sent again.
 */
const REDO_INTENTS: Record<'short' | 'detailed', ReadonlySet<Intent['type']>> = {
  detailed: new Set<Intent['type']>(['spend_today', 'week_status', 'upcoming_bills', 'goals_list']),
  short: new Set<Intent['type']>(['spend_today', 'week_status']),
};

/**
 * Their question just before this text, answered again (now at the new length). FAIL-SAFE: only a question that only reads (one of
 * REDO_INTENTS by sure rules, or an open question for the model); anything that logs, saves, moves or asks is never run twice. False
 * (nothing said) when there is no such question.
 */
async function redoLastAnswer(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const inbox = state.inbox;
  const last = inbox[inbox.length - 1];
  const prev = last && last.text.trim() === raw.trim() ? inbox[inbox.length - 2] : last;
  if (!prev || !prev.text.trim() || c.now.getTime() - Date.parse(prev.at) > REDO_WINDOW_MS) return false;
  if (!state.outbox.some((m) => m.at >= prev.at)) return false;
  if (readStylePref(prev.text) !== null || hasBankDetails(prev.text)) return false;
  const after = detailOf(state);
  // Conversation push: an answer made by code (brain/askAnswers.ts) is short as its first paragraph; at more detail it is already whole.
  const code = codeAnswer(prev.text, state, snap, c.now, true);
  if (code) {
    const short = code.text.split(/\n\s*\n/)[0];
    if (after !== 'short' || short === code.text) return false;
    // (Under the answer's own lock, review fix 1: the short form of a locked answer is still that topic.)
    await sayCode(c, { ...code, text: short });
    return true;
  }
  const rr = parseRules(prev.text, { today: snap.today });
  const redoable = REDO_INTENTS[after === 'short' ? 'short' : 'detailed'];
  const fixed = rr.confidence >= RULES_SURE && redoable.has(rr.intent.type);
  // A list asked just before "keep it short": nothing to give again (see REDO_INTENTS).
  if (rr.confidence >= RULES_SURE && !fixed && REDO_INTENTS.detailed.has(rr.intent.type)) return false;
  if (rr.confidence >= RULES_SURE && !fixed && rr.intent.type !== 'unknown' && rr.intent.type !== 'smalltalk') return false;
  // As the first answer was made: a question more specific than a status line ("what are my biggest bills") went to the model.
  if ((!fixed || needsOpenAnswer(prev.text)) && isOpenQuestion(prev.text) && (await openAnswer(c, prev.text, snap, { redo: true }))) return true;
  if (!fixed) return false;
  await execute(c, rr.intent, prev.text, snap);
  return true;
}

/** A main fixed answer at the person's length (brain/replyStyle.ts styleAnswer). Unchanged for the default length. */
function styled(c: Ctx, kind: MainAnswer, text: string, snap: Snapshot): string {
  const detail = detailOf(c.state);
  if (detail === 'normal') return text;
  const byCat = detail === 'detailed' && (kind === 'spend_today' || kind === 'week_status') ? moneyFacts(c.state, snap).compare.weekByCat : undefined;
  const weekByCat = byCat ? Object.fromEntries(Object.entries(byCat).map(([k, v]) => [k, v?.[0] ?? 0])) : undefined;
  return styleAnswer(kind, text, detail, { snap, goals: c.state.goals, ...(weekByCat ? { weekByCat } : {}) });
}

/**
 * The price they gave for what they asked about. A regular cost is checked against the week they have to spend each week; something
 * weeks away is spread over those weeks; anything else is the usual afford answer for this week (handleTopic).
 */
/** Hardening round 5 (rig R4-T1 SPEND-21): what is left today and this week, for an answer about a cost weeks away. */
function leftNow(state: UserState, snap: Snapshot): { leftToday: Pence; leftWeek: Pence } {
  const d = capByBalance(state, snap.day).day; // (never more than the money in their current accounts)
  return { leftToday: Math.max(0, d.allowanceToday - d.spentToday), leftWeek: d.remainingWeek };
}

async function answerPrice(c: Ctx, raw: string, price: PriceAnswer, question: string, snap: Snapshot): Promise<void> {
  if (price.pence > threshold('amount_cap')) return say(c, 'reply', afford.amountTooLarge());
  const earlier = detectTopic(question);
  const label = (earlier?.kind === 'afford' ? earlier.label : undefined) ?? tripLabel(question);
  const weekBudget = snap.plan.budget;
  if (price.per) {
    const exact = price.per === 'week' ? price.pence : price.per === 'month' ? (price.pence * 12) / 52 : price.pence / 52;
    // A whole amount, rounded up ("about £10 a week"), except a weekly price, which is said as given.
    const weekly = price.per === 'week' ? price.pence : Math.ceil(exact / 100) * 100;
    return say(c, 'reply', afford.affordRegular({ amount: price.pence, per: price.per, weekly, weekBudget }));
  }
  const weeks = weeksAway(question);
  if (weeks) {
    return say(c, 'reply', afford.affordSpread({ amount: price.pence, ...(label ? { label } : {}), weeks, perWeek: Math.ceil(price.pence / weeks / 100) * 100, weekBudget, now: leftNow(c.state, snap) }));
  }
  return handleTopic(c, raw, { kind: 'afford', amount: price.pence, ...(label ? { label } : {}) }, snap);
}

/**
 * SKIP_MODEL_RULE (task 8.4): the model is not asked to classify when the rules' reply is already confident and complete. That is
 * the case when the text holds two amounts that disagree and no doing word says which was spent ("coffee 4.50 and a £3 muffin",
 * "bought 4 for £12"): the rules are sure the only right reply is to offer both and log nothing (rules.ts FAIL-SAFE: never pick one
 * of two amounts for the person). A model reading could only pick one, and the router would then log it, so the call costs money
 * and can only make the reply worse. Rules sure at RULES_SURE or more, a "not a spend" line, advice and an afford question that does
 * not fit never reach a model either (dispatch, handleTopic).
 * SAFE DIRECTION (a user's sentence): nothing is logged; the person gets the one "did you mean" question.
 */
function rulesHaveTheAnswer(rr: Rules): boolean {
  const alts = rr.alternatives ?? [];
  return rr.intent.type === 'unknown' && rr.specific === true && alts.length === 2
    && alts.every((a) => a.type === 'log_spend') && new Set(alts.map((a) => (a.type === 'log_spend' ? a.amount : -1))).size === 2;
}

/**
 * An LLM intent is only trusted when it is valid and its figures are ones the user actually typed. A log's DAY is never the model's: the
 * rules read it from the text (rework round 1 of 8.6): yesterday only puts it on yesterday (logSpend checks the week), another day (or
 * yesterday and today together) refuses the model's log. FAIL-SAFE: never filed under today.
 */
export function verifyLlm(r: IntentResult, raw: string, today: IsoDay, pending?: Question): IntentResult | null {
  let intent = parseIntent(r.intent);
  if (!intent) return null;
  // Hardening A3 (LLM-2): a model's yes or no is the person's only when a rule sees the same yes or no in their text.
  if ((intent.type === 'confirm' || intent.type === 'decline') && yesNoOf(raw) !== intent.type) return null;
  // Live test (23 Nov 2026): "got 20 quid to spend" was read by the model as a spend ("Log £20 on spend?"). Money they HAVE to spend, or
  // ask whether they can spend, is never a spend they made: the rules' own reading stands.
  if (intent.type === 'log_spend' && affordUnmarked(normaliseText(raw).replace(/[.!?]+$/, '').trim())) return null;
  if (intent.type === 'answer') {
    const said = normaliseText(raw);
    const key = intent.optionKey;
    // An option only when it is one the waiting question lists AND the text names it (its number or its words).
    if (key !== undefined) {
      const option = pending?.options.find((o) => o.key === key);
      if (!option) return null;
      const label = normaliseText(option.label).trim();
      const named = new RegExp(`(?:^|\\s)${option.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$)`).test(said) || (label.length > 0 && said.includes(label));
      if (!named) return null;
    }
    // Words the person did not type are never their answer.
    const free = intent.freeText !== undefined ? normaliseText(intent.freeText).trim() : undefined;
    const kept = free && said.includes(free) ? intent.freeText : undefined;
    intent = { ...intent, freeText: kept };
    if (intent.freeText === undefined) delete intent.freeText;
    if (intent.optionKey === undefined && intent.freeText === undefined) return null;
  }
  const typed = amountOf(raw);
  if ((intent.type === 'log_spend' || intent.type === 'goal_add_money') && intent.amount !== typed) return null;
  if (intent.type === 'log_spend') {
    const when = spendDayIn(raw, today);
    if (when === 'other') return null;
    intent = { ...intent, ...(when.day ? { day: when.day } : {}) };
  }
  if (intent.type === 'set_goal' && intent.target !== undefined && intent.target !== typed) return null;
  // Hardening round 5 (rig R4-T1 GOAL-9): buying wording with no saving words ("buy a new phone") is never a goal, whatever the model says.
  if (intent.type === 'set_goal' && buyingWish(raw)) return null;
  // Second review (17 Nov 2026, live eval): "my goal this year is to run a marathon" is a life goal, not a savings goal. A model's goal
  // reading needs a saving or money word in the text (save, put aside, a figure, fund, pot, afford, buy…), or a negation / hypothetical
  // never starts one either.
  if (intent.type === 'set_goal' && (!/\b(?:sav(?:e|es|ed|ing|ings)|put (?:aside|away)|set aside|stash|fund|pot|afford|buy|pay for|deposit|money|cash|£|\d)/i.test(raw) || notARequest(raw))) return null;
  // Hardening A4 (LLM-11): words and dates the model gives are kept only when the text holds them. A label or goal name not typed is
  // dropped (the reply then has none, or the goal flow asks for it); a goal date the rules do not read the same from the text is dropped.
  if (intent.type === 'log_spend' && intent.label !== undefined && !typedWords(intent.label, raw)) {
    const { label: _drop, ...rest } = intent;
    intent = rest;
  }
  if (intent.type === 'goal_add_money' && intent.goalName !== undefined && !typedWords(intent.goalName, raw)) {
    const { goalName: _drop, ...rest } = intent;
    intent = rest;
  }
  if (intent.type === 'set_goal') {
    const goal = intent;
    const next: typeof goal = { ...goal };
    if (goal.name !== undefined && !typedWords(goal.name, raw)) delete next.name;
    if (goal.targetDate !== undefined && goal.targetDate !== parseTargetDate(raw, today)) delete next.targetDate;
    intent = next;
  }
  // Terra round 3 (S1): the model read "wait did u log the monster or nah", "can your staff read this conversation" and "how does this even
  // work" as `explain` (the week's sum was sent), "dont count work stuff in my budget" as a reply style, and "how do I stop the messages if
  // I go on holiday" as `help` (the menu). Each of those needs its own words in the text; otherwise the text is an open question.
  if (!modelReadFits(intent.type, raw)) return null;
  let confidence = Math.max(0, Math.min(1, r.confidence));
  // Pausing someone's messages on a guess would be a bad surprise.
  if (intent.type === 'pause' && confidence < 0.9) confidence = Math.min(confidence, 0.55);
  return { intent, confidence, source: 'llm' };
}

/** Terra round 3 (S1): words that ask how the week's amount was worked out ("why is it so low", "how did you get £230", "break it down"). */
const EXPLAIN_ASK = /\b(?:why|how (?:did|do|does|is|was|come|'?s)|how comes?|work(?:ed|s)? (?:it |that |this |my \w+ )?out|calculat\w*|figure[ds]? (?:it|that|this) out|come up with|come from|break ?down|break (?:it|that|this) down|explain|maths|math|workings?)\b/;
const EXPLAIN_ABOUT = /\b(?:budget|amount|allowance|figure|number|limit|sum|week|weekly|daily|a day|per day|today|that|it|this|so (?:low|little|much|high|small|tight)|less|more|only)\b|£?\s?\d/;
/** Their words are about something else: an action ("did you log it"), a person, their data or messages, or how Stash itself works. */
const EXPLAIN_NOT = /\b(?:log|logged|add|added|count|counted|charge|charged|remove|removed|delete|deleted|send|sent|split|owe|owes|owed|staff|read|see|private|privacy|data|messages?|conversation|chat|texts?|safe|secure|human|person|people|son|daughter|wife|husband)\b|\bhow (?:does|do) (?:this|it|stash|the app|you)(?: even| actually| all)? work\b/;
/** Words about how Stash replies (length, tone, emoji, plain words): a model's reply-style reading needs one of them. */
const STYLE_WORDS = /\b(?:repl(?:y|ies|ying)|respon(?:d|ses?)|answers?|messages?|texts?|talk(?:ing)?|speak(?:ing)?|writ(?:e|ing)|words?|emojis?|short(?:er)?|long(?:er)?|brief(?:er)?|detail\w*|simple|simpler|plain(?:er)?|casual|formal|chatty|tone|bullets?|bullet points|sentences?|jargon|language|lists?|explain (?:things|stuff|more|less)|less waffle|waffle|dumb it down|like a mate|like a friend|sound like)\b/;
/** Words that ask for help or what Stash can do: a model's `help` reading needs one of them. */
const HELP_WORDS = /\b(?:help|menu|commands?|what (?:can|do) (?:you|u|stash) do|what can i (?:say|ask|do|text)|how (?:do i|to) use|options|features|instructions|what are you|what is (?:this|stash)|how does (?:this|it|stash|the app) (?:even |actually )?work|lost|confused|stuck|guide)\b/;

/** Not knowing what to do or say, as the whole text ("idk what to do", "what now"): a help read fits it too. */
const HELP_VAGUE = /^(?:(?:so|ok|okay|um+|erm+|hmm+|right|well)\s+)*(?:(?:idk|i dont know|i don'?t know|dunno|not sure|no idea) what (?:to|i should|im meant to|i'?m meant to) (?:do|say|ask|text)(?: now| here| next| with this)?|what do i do(?: now| here| next)?|what now|now what|where do i (?:start|begin)|how do i (?:start|begin)|what do i (?:say|text|ask)|what should i (?:do|say|text|ask)(?: now| here| next)?)$/;

/** Terra round 3 (S1): a model's explain, reply-style or help reading is kept only when the text has words for it. Pure. */
export function modelReadFits(type: Intent['type'], raw: string): boolean {
  const t = normaliseText(raw ?? '');
  if (type === 'explain') return EXPLAIN_ASK.test(t) && EXPLAIN_ABOUT.test(t) && !EXPLAIN_NOT.test(t);
  if (type === 'style_pref') return STYLE_WORDS.test(t);
  if (type === 'help') return HELP_WORDS.test(t) || HELP_VAGUE.test(t.replace(/[?!.]+/g, '').trim());
  return true;
}

/** Hardening A4 (LLM-11): every word of `words` (letters and digits, two or more) is in the person's text. */
function typedWords(words: string, raw: string): boolean {
  const said = new Set(normaliseText(raw).split(/[^\p{L}\p{N}']+/u).filter(Boolean));
  const want = normaliseText(words).split(/[^\p{L}\p{N}']+/u).filter((w) => w.length > 1);
  return want.length > 0 && want.every((w) => said.has(w));
}

/** Hardening C10: "neither" to a "Did you mean" menu. */
const NEITHER_RE = /^(?:neither|neither of (?:them|those|these)|none|none of (?:them|those|these)|not those|nope neither|no neither)$/;

const DEFAULT_OPTIONS: Intent[] = [{ type: 'spend_today' }, { type: 'week_status' }, { type: 'upcoming_bills' }];

/**
 * Not sure: offer the most likely meanings and never act on a guess. Owner phone test, 17 Nov 2026: a catalogue sentence the classifier
 * was not sure of comes first, and when the rules guessed nothing the person's own words may still point at things Stash can show
 * (commands.ts suggestFor). At most 3 numbered choices, then "Neither"; nothing pointing anywhere is the plain "not sure" line.
 */
async function clarify(c: Ctx, raw: string, rr: Rules): Promise<void> {
  const seen = new Set<string>();
  const options: Intent[] = [];
  const commands: string[] = [];
  const hasGoal = c.state.goals.some((g) => g.status === 'active' || g.status === 'paused');
  const offerCommand = (s: string) => {
    if (seen.has(`cmd:${s}`) || options.length >= 3) return;
    seen.add(`cmd:${s}`);
    // (A sentence that is the same as an intent offered already is not offered twice.)
    const same = parseRules(s, { today: refresh(c.state, c.now).today });
    if (same.confidence >= RULES_SURE && seen.has(intentKey(same.intent))) return;
    if (same.confidence >= RULES_SURE) seen.add(intentKey(same.intent));
    options.push({ type: 'unknown' });
    commands.push(s);
  };
  // Review fix (17 Nov 2026, finding 5): a text with two requests, one of them a spend the rules read on its own ("coffee 3.20 and what
  // about my goals"), never loses the spend: it is the first choice (logged only if they pick it).
  const rulesOffered = [rr.intent, ...(rr.alternatives ?? [])].some((i) => i.type === 'log_spend');
  const spend = rulesOffered || (raw.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).length !== 1 ? null : spendPartOf(raw, refresh(c.state, c.now).today);
  if (spend) { seen.add(intentKey(spend)); options.push(spend); commands.push(''); }
  // Second review (17 Nov 2026, finding 6a): "cancel my car goal and log lunch 8": the cancel part is offered too (asked yes/no when
  // picked), never dropped from the menu. Only a part that is a plain request naming one goal.
  if (!notARequest(raw)) {
    const open = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
    const parts = normaliseText(raw).split(TWO_REQUESTS).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) for (const part of parts) {
      const ask = parseGoalCancel(part, open.map((g) => g.name));
      const m = ask?.name ? resolveGoal(open, ask.name) : null;
      if (m?.kind === 'one') offerCommand(`cancel my ${m.goal.name} goal`);
    }
  }
  if (c.maybeCommand) offerCommand(c.maybeCommand);
  const own = guessed(rr) || !!spend;
  for (const intent of own ? [rr.intent, ...(rr.alternatives ?? []), ...DEFAULT_OPTIONS] : []) {
    if (intent.type === 'unknown' || intent.type === 'answer' || intent.type === 'confirm' || intent.type === 'decline') continue;
    if (intent.type === 'goal_add_money' && !hasGoal) continue;
    const key = intentKey(intent);
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(intent);
    commands.push('');
    if (options.length >= (c.maybeCommand ? 3 : 2)) break;
  }
  if (!own) for (const s of suggestFor(raw, c.state, 2, { strongOnly: !QUESTIONISH.test(raw) })) offerCommand(s);
  // Hardening C10 (UX-10): when nothing in the text pointed anywhere (gibberish), the two stock guesses are a menu of unrelated
  // things: one kind line with an example instead.
  if (options.length === 0) return say(c, 'reply', copy.notSure());
  c.state.flow = { type: 'clarify', originalText: raw, options, attempts: 0, at: nowIso(c), ...(commands.some(Boolean) ? { commands } : {}) };
  await say(c, 'reply', copy.didYouMean({ options: options.map((o, idx) => ({ key: String(idx + 1), label: commands[idx] ? commandLabel(commands[idx]) : intentLabel(o) })) }));
}

/** A two-request text with a goal cancel the rules read in one part (naming one goal) and a spend in another, as a plain request. */
function twoPartChanges(c: Ctx, raw: string, today: IsoDay): boolean {
  if (notARequest(raw)) return false;
  const open = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  const parts = normaliseText(raw).split(TWO_REQUESTS).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return false;
  const cancels = parts.some((p) => { const a = parseGoalCancel(p, open.map((g) => g.name)); return !!a?.name && resolveGoal(open, a.name).kind === 'one'; });
  return cancels && (raw.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).length === 1 && spendPartOf(raw, today) !== null;
}

/** The one part of a two-request text that the rules read on their own as a spend ("coffee 3.20" in "coffee 3.20 and my goals?"). */
function spendPartOf(raw: string, today: IsoDay): Extract<Intent, { type: 'log_spend' }> | null {
  const parts = normaliseText(raw).split(TWO_REQUESTS).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const spends = parts.map((p) => {
    const r = parseRules(p, { today });
    if (r.intent.type === 'log_spend' && r.confidence >= RULES_SURE && !r.notSpend) return r.intent;
    const short = /^([a-z][a-z ]{1,24}?) (\d{1,4}(?:\.\d{1,2})?)$/.exec(p);
    if (short && EVERYDAY_BUY.test(short[1]) && Number(short[2]) > 0) {
      // (Second review, finding 6a: "log lunch 8" is lunch, never "log lunch".)
      const label = short[1].replace(/^(?:(?:log|add|record|track|note|put|spent|paid|bought|plus)\s+)+/, '').trim() || short[1];
      return { type: 'log_spend', amount: Math.round(Number(short[2]) * 100), label, category: guessCategory(label) as Category } as Extract<Intent, { type: 'log_spend' }>;
    }
    return null;
  }).filter((x): x is Extract<Intent, { type: 'log_spend' }> => !!x);
  return spends.length === 1 ? spends[0] : null;
}

/**
 * Owner phone test, 17 Nov 2026: what is said when Stash did not understand a question and no model answered it. Never "Good question.
 * Here's what I know: <this week>" (it read as a non-answer): a "Did you mean…?" when the words point somewhere, else the plain line.
 */
async function notUnderstood(c: Ctx, raw: string, snap: Snapshot): Promise<void> {
  const none: Rules = { intent: { type: 'unknown' }, confidence: 0, source: 'rules' };
  // Words that point at something Stash can show ("anyone owe me", "my accounts thing"): "Did you mean…?".
  if (c.maybeCommand || suggestFor(raw, c.state, 2, { strongOnly: true }).length > 0) return clarify(c, raw, none);
  // About spending and the week ("is it normal to want a takeaway tonight?"): the week as it stands, saying it is not an exact answer.
  // Review fix 2 (finding 8): a question about a period or thing (another week or month, a kind, a goal, a bank, pay, a shop) is never
  // answered with this week's status: an honest line, with one or two things near it that Stash can answer.
  if (asksQuestion(raw) && namesOther(raw, c.state)) return say(c, 'reply', cantLine(raw, c.state, snap, !!c.deps.llm && !c.screened));
  if (moneyish(raw) || WEEKISH.test(normaliseText(raw))) {
    // (Live, 3 Dec 2026: "£485 left, about £121 a day" with £37.83 in the bank. The same balance cap as "what can I spend today".)
    const capped = capByBalance(c.state, snap.day);
    if (capped.cap !== undefined) return sayLocked(c, 'balance', 'reply', `${copy.weekForQuestion({ day: capped.day, plan: snap.plan })}\n${balanceCopy.balanceCapLine(capped.cap)}`);
    return say(c, 'reply', copy.weekForQuestion({ day: snap.day, plan: snap.plan }));
  }
  // Production readiness (R3-8): an open question while every model provider is paused (the gate in modelQuota.ts) was not misread: it
  // could not be answered. Say so plainly instead of "I'm not sure what you mean".
  // (Builder F: the same line when a model call this turn failed, a 429, a 5xx, no answer or our own timeout: the text was not misread.)
  if (c.deps.llm && (c.modelFailed || (isOpenQuestion(raw) && modelPausedNow(c)))) return say(c, 'reply', copy.MODEL_TROUBLE);
  return say(c, 'reply', copy.notSure());
}

/**
 * Production readiness (R3-8, Builder F): one model call, watched (modelOutcome.ts). A null answer because the provider failed marks the
 * turn, so notUnderstood says "having trouble, try again in a minute" instead of "not sure what you mean". The answer is unchanged.
 */
async function watchedModel<T>(c: Ctx, call: () => Promise<T | null>): Promise<T | null> {
  const { value, failed } = await watchModelFailures(call);
  if (value === null && failed > 0) c.modelFailed = true;
  return value;
}

/** Production readiness (R3-8): is every configured model provider paused by the gate right now? FAIL-SAFE: unsure = no. */
function modelPausedNow(c: Ctx): boolean {
  try {
    const providers = configuredProviders(process.env as Record<string, string | undefined>);
    if (providers.length === 0) return false;
    const nowMs = c.now.getTime();
    const paused = modelMetaFor(c.deps.store.getMeta().model, nowMs).pausedUntilMs ?? {};
    return providers.every((p) => (paused[p] ?? 0) > nowMs);
  } catch {
    return false;
  }
}

/** A question about spending in general: the week's figures are the closest true answer Stash has. */
const WEEKISH = /\b(?:afford|takeaways?|treat|night out|going out|tonight|tomorrow|weekend|buy|buying|get|getting|normal|enough|much)\b/;


/** Hardening C10: did the reading of this text offer any meaning of its own (not only the stock options)? */
function guessed(rr: Rules): boolean {
  const own = [rr.intent, ...(rr.alternatives ?? [])];
  return own.some((i) => i.type !== 'unknown' && i.type !== 'answer' && i.type !== 'confirm' && i.type !== 'decline');
}

/** Hardening C10 (UX-10): would a tapback have gone on this text? Only on iMessage, with REACTIONS_ENABLED=1, for a text pickReaction takes. */
function tapbackSent(c: Ctx, raw: string): boolean {
  return c.channel === 'imessage' && featureOn(process.env, 'REACTIONS_ENABLED') && pickReaction(raw) !== null;
}

/** Ways of being rude to Stash, as the whole short message ("you're useless", "this is rubbish", "f off"). */
const RUDE_RE = /^(?:(?:youre|you are|ur|u r|this is|thats|that is|stash is|what a|so|such)\s+)?(?:(?:so|really|fucking|bloody|absolutely|totally|completely)\s+)?(?:useless|rubbish|crap|shit|shite|trash|garbage|stupid|dumb|thick|an? idiot|idiot|pointless|terrible|awful|pathetic|a joke|annoying|the worst|bollocks)(?:\s+(?:bot|app|stash|mate|lol|tbh))*$|^(?:f+ off|fuck off|piss off|sod off|shut up|go away|i hate (?:you|this|stash)|screw you|fuck you|wtf)$/;

/** Hardening C10 (UX-10): 'emoji' for a text with no letter or digit in it; 'rude' for a short rude line; null otherwise. */
export function smallTalk(raw: string): 'emoji' | 'rude' | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const p = plain(text);
  if (p === '') return 'emoji';
  if (p.length <= 60 && RUDE_RE.test(p)) return 'rude';
  return null;
}

// ---------------------------------------------------------------------------
// Topics: advice, "can I afford", other open questions
// ---------------------------------------------------------------------------

/** Production readiness (R8-6): where the person lives (when they said), else where they bank: which advice pointer they get. */
function adviceCountry(state: UserState): string {
  const home = state.profile.homeCountry?.toUpperCase();
  return home && /^[A-Z]{2}$/.test(home) ? home : countryFor(state.profile);
}

/** Production readiness (R1-11 / R3-6): how many refused model replies a record keeps (the newest). */
export const GUARD_LOG_KEEP = 20;
/**
 * Production readiness (R1-11 / R3-6): a refused model reply is noted with its time and reason only. Its words are kept only on the
 * simulator (SIMULATOR=1), as log.ts does: a live server never stores a model's reply. At most GUARD_LOG_KEEP entries.
 */
function keepGuardLog(state: UserState, at: string, reply: string, reason: string): void {
  state.guardLog.push({ at, reply: process.env.SIMULATOR === '1' ? reply : '', reason });
  if (state.guardLog.length > GUARD_LOG_KEEP) state.guardLog.splice(0, state.guardLog.length - GUARD_LOG_KEEP);
}

async function handleTopic(c: Ctx, raw: string, topic: Topic, snap: Snapshot): Promise<void> {
  if (topic.kind === 'advice') return say(c, 'reply', copy.cantAdvise(adviceCountry(c.state)));

  if (topic.kind === 'afford') {
    // Run 7 tester (cosmetic): a message holding bank details names no item (rules.ts detailsNotItem reads the card and account words).
    if (topic.label && hasBankDetails(raw)) topic = { kind: 'afford', amount: topic.amount };
    // Hardening C16 (rig T1 SPEND-21): "can I afford a £1,000 trip in 3 weeks" is spread over the weeks named and checked against the
    // full week they have to spend, as a price given later already is (answerPrice), not against what is left of this one.
    const weeks = weeksAway(raw);
    if (weeks) {
      return say(c, 'reply', afford.affordSpread({ amount: topic.amount, ...(topic.label ? { label: topic.label } : {}), weeks, perWeek: Math.ceil(topic.amount / weeks / 100) * 100, weekBudget: snap.plan.budget, now: leftNow(c.state, snap) }));
    }
    // Production readiness (R4-3): the same balance cap "what can I spend today" keeps to (hardening C5), so the two never disagree: with
    // £50 in their current accounts a £120 coat does not "leave £180 for the week". The reply says so when it bites.
    const capped = capByBalance(c.state, snap.day);
    const remaining = capped.day.remainingWeek;
    const left = remaining - topic.amount;
    const days = snap.day.daysLeftIncludingToday;
    // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20): the answer is the code's, from what is left today and this week, and always
    // says the figures. The model never says whether something fits ("fits your £40 daily spend" for £60 was the model's).
    const leftToday = Math.max(0, capped.day.allowanceToday - capped.day.spentToday);
    const plainAfford = afford.afford({ amount: topic.amount, label: topic.label, remainingWeek: remaining, daysLeft: days, leftToday, ...(capped.cap === undefined ? { spentWeek: snap.day.spentBeforeToday + snap.day.spentToday } : {}) });
    const template = capped.cap !== undefined ? `${plainAfford}\n${balanceCopy.balanceCapLine(capped.cap)}` : plainAfford;
    if (capped.cap !== undefined) c.locked = 'balance';
    // Each figure goes in with what it IS (task 4.3): the number guard then rejects a reply that says "yes, you can afford the £60 jacket"
    // when the engine says it does not fit, or calls the amount over "left". Both forms of each figure ('£60' and '£60.00'-style exact).
    const fit = remaining > 0 && left >= 0;
    // STRUCTURAL FAIL-SAFE (task 4.3, fixer round 2): when the engine says it does NOT fit, the model is not asked at all. No list of
    // words can catch every way a reply takes "no" back ("...but you're sorted", "said nobody", "get it anyway"), and the one unsafe
    // answer here is a yes, so the rules' own afford reply goes out. A fitting ask still goes to the model and the guard.
    c.readOnly = true; // (fix round 1: an afford answer changes nothing)
    if (!fit) return say(c, 'reply', template);
    // Task 10.1 (SEARCH_ENABLED=1 only): an item that fits may get "Want me to find some?" on the end, asked once per item.
    const findKey = findOfferFor(c.state, topic, { deps: c.deps, snap, now: c.now });
    return say(c, 'reply', findKey ? withFindOffer(c.state, findKey, template, c.now) : template);
  }

  // Any other open question: the LLM may answer from the context, otherwise what we know.
  if (await openAnswer(c, raw, snap)) return;
  // Guardrails B3: a screened text that is no question the rules know gets the plain "not sure" line, like any other screened text,
  // not "Good question. Here's what I know: ..." (seen on the live phone test for a role-play that ended in a question).
  if (c.screened) return say(c, 'reply', copy.notSure());
  // Owner phone test, 17 Nov 2026: "Good question. Here's what I know: <this week>" was the reply to "What goals do I have currently"
  // and read as a non-answer. A refused or missing answer gets the fixed answer for the topic asked about where there is one (bills,
  // subscriptions, goals, pay, today: review fix 2, finding 8c), else a "Did you mean…?" from their words, or the plain "not sure" line.
  // With open chat on, a refused facts answer never gets a second model answer without the facts.
  if (openChatOn() && c.deps.llm) {
    const topic = refusedTopic(raw, c.state);
    if (topic) return execute(c, { type: topic } as Intent, raw, snap);
    return notUnderstood(c, raw, snap);
  }
  return llmOrTemplate(c, raw, snap, [], '', 'open', (text) => text, () => notUnderstood(c, raw, snap));
}

/** Ask the LLM (guarded). A missing, failed or rejected reply falls back to the deterministic template. */
async function llmOrTemplate(
  c: Ctx, raw: string, snap: Snapshot, extra: string[], template: string, topic: 'afford' | 'open', finish: (text: string) => string = (text) => text,
  /** Owner phone test, 17 Nov 2026: said instead of the template when the model gave nothing usable (handleTopic's "Did you mean…?"). */
  onMiss?: () => Promise<void>,
): Promise<void> {
  const { deps, state } = c;
  // PRIVACY (run 7 tester, defect 4): a text holding bank details gets the template, never a model reply; any other goes masked.
  if (deps.llm && !hasBankDetails(raw)) {
    // Conversation memory (brain/carryOn.ts): as openAnswer, before an open question's model reply.
    if (topic === 'open' && (worthCarry(raw) || !!state.inbox.at(-1)?.replyTo)) await carryOrGoOn(c, raw);
    const ctx = buildChatContext(state, snap, extra, topic);
    const reply = await watchedModel(c, () => deps.llm!.reply(userTextForModel(raw, ctx), ctx));
    if (reply !== null) {
      const verdict = guardReply(reply, ctx);
      if (verdict.ok) { modelLock(c, ctx); return sayBubbles(c, finish(noSomeonePayee(verdict.text))); } // (live findings L8)
      const at = nowIso(c);
      keepGuardLog(state, at, reply, verdict.reason);
      // The rejected reply is model text: a live server must not keep it. Whoever builds `deps` decides where it may go: `guardLog`
      // (the server sends it to a file only with SIMULATOR=1) or, when only `log` is given (the demo and the tests), the full line.
      if (deps.guardLog) deps.guardLog({ at, userId: c.userId, reason: verdict.reason, reply });
      else deps.log?.(`${at} ${c.userId} ${verdict.reason} :: ${reply}`);
    }
  }
  if (onMiss) return onMiss();
  return say(c, 'reply', finish(template));
}

// ---------------------------------------------------------------------------
// Execute an intent
// ---------------------------------------------------------------------------

async function execute(c: Ctx, intent: Intent, raw: string, snap: Snapshot): Promise<void> {
  const { state } = c;
  // AMOUNT_CAP (task 2.4): whatever parsed it (rules or a model), an amount above THRESHOLDS.amount_cap is never logged or saved.
  const typed = intent.type === 'log_spend' || intent.type === 'goal_add_money' ? intent.amount : intent.type === 'set_goal' ? intent.target : undefined;
  if (typed !== undefined && typed > threshold('amount_cap')) return say(c, 'reply', intent.type === 'set_goal' ? afford.goalTooLarge() : afford.amountTooLarge());
  if (c.asOf && FIGURE_ANSWERS.has(intent.type)) c.figures = true; // run 8 18.1 (BANK_REQUIRED=1, grace period only)
  if (READ_ONLY_INTENTS.has(intent.type)) c.readOnly = true; // fix round 1 (review finding 2): a show or status answer
  switch (intent.type) {
    case 'spend_today': {
      // Review fix 2 (finding 8): today's figure is never the answer to a question about another period or a thing ("how much have I spent
      // today on my essay", "what can I spend at tesco this month"): the honest line instead.
      if (offStatus(c, raw, 'spend_today')) return say(c, 'reply', cantLine(raw, state, snap, !!c.deps.llm && !c.screened));
      const now = await currentSnapshot(c, snap);
      // Owner phone test, 17 Nov 2026: a bare "how much have I got" stays today's amount (as before), and with balances on hand it
      // says that is what it is, so it never reads as their bank balance.
      const bare = /^(?:so |ok |and )?how much (?:money )?(?:have i got|do i have|i have|i got|have i)$/.test(normaliseText(raw).replace(/[?!.]+$/, '').trim());
      const tail = bare && balanceOn() && balancesOf(state).rows.length > 0 ? `\n${copy.BUDGET_NOT_BALANCE}` : '';
      // Hardening C5 (MON-4, BALANCE_ENABLED=1): never more than the money in their current accounts, and said (a locked topic).
      const capped = capByBalance(state, now.day);
      if (capped.cap !== undefined) return sayLocked(c, 'balance', 'reply', `${copy.spendToday({ day: capped.day, capped: true })}\n${balanceCopy.balanceCapLine(capped.cap)}${tail}`);
      return say(c, 'reply', `${styled(c, 'spend_today', copy.spendToday({ day: now.day }), now)}${tail}`);
    }
    case 'week_status': {
      // (Review fix 2, finding 8: "how much did I spend in October" read as the week's status was a confident answer about the wrong period.)
      if (offStatus(c, raw, 'week_status')) return say(c, 'reply', cantLine(raw, state, snap, !!c.deps.llm && !c.screened));
      const now = await currentSnapshot(c, snap);
      const capped = capByBalance(state, now.day);
      if (capped.cap !== undefined) return sayLocked(c, 'balance', 'reply', `${copy.weekStatus({ day: capped.day, plan: now.plan })}\n${balanceCopy.balanceCapLine(capped.cap)}`);
      return say(c, 'reply', styled(c, 'week_status', copy.weekStatus({ day: now.day, plan: now.plan }), now));
    }
    case 'upcoming_bills':
      // (Review fix 3, finding 4: this week's bills are never the answer to "what bills have I got in December" or "anything due this
      // month at school": the code answer for bills in a month took the first, the honest line takes what it could not.)
      if (offStatus(c, raw, 'upcoming_bills')) return say(c, 'reply', cantLine(raw, state, snap, !!c.deps.llm && !c.screened));
      return say(c, 'reply', styled(c, 'upcoming_bills', copy.upcomingBills({ bills: snap.plan.billsThisWeek, today: snap.today }), snap));
    case 'help': { // (P4 audit, PASSKEY_ENABLED=1 only: one more line naming NOT ME while a security notice is recent; unset, exactly help())
      // (Live findings L1, 19 Nov 2026: never the menu twice in a row. Straight after it, one line pointing at where to start.)
      // CORE_THREE_ENABLED=1 (owner decision, 23 Nov 2026): the three core features first, gated as the welcome is (copy/replies.ts coreHelp).
      const menu = helpWithNotMe(state, coreThreeOn() ? copy.coreHelp({ ...linkingCopy.coreFeatureSet(state.profile.country ?? null), ...(canPayNow(state) ? { send: true, later: sendLaterOn(), sendBeta: false } : {}), notify: notifyPrefsOn(), goal: goalPlanOn() }) : copy.help(helpFeatures()), c.now);
      if (lastSaidBefore(c)?.text === menu) return say(c, 'reply', helpAgain());
      return say(c, 'reply', menu);
    }
    case 'explain': // (security S4.4: it says the money coming in: a locked topic)
      // Live test (1 Dec 2026): "why so much" straight after "You spent £30 at Costco yesterday" got how the week's amount is made. A "why"
      // about something else Stash just said is a follow-up to THAT: the open answer reads the recent messages. The week's maths stays the
      // answer when the text or Stash's last message is about the week or the day's figure, and when no model answers.
      // (Only a "why" / "how come", and never in private mode: the week's maths there is a locked answer behind its own link.)
      if (!privateModeOn(state) && /^(?:why|how come)\b/.test(normaliseText(raw)) && !explainsTheWeek(raw, lastSaidBefore(c)?.text) && await openAnswer(c, raw, snap)) return;
      // (Terra test, 20 Nov 2026: "why is my daily amount so low" also gets how today's figure comes from the week.)
      return sayLocked(c, 'income', 'reply', copy.explain({ plan: snap.plan, incomes: snap.analysis.incomes, obligations: snap.analysis.obligations,
        ...(/\b(?:daily|day|today|today'?s|tdy|per day|a day)\b/i.test(raw) ? { day: snap.day } : {}) }));
    case 'daily_on':
      state.profile.dailyReminders = true;
      return say(c, 'reply', copy.dailyOn());
    case 'daily_off':
      state.profile.dailyReminders = false;
      return say(c, 'reply', copy.dailyOff());
    case 'pause':
      state.profile.paused = true;
      state.profile.pausedAt = c.now.toISOString();
      state.flags.pausedNoticeSent = false;
      state.flow = undefined;
      return say(c, 'system', copy.paused());
    case 'resume': {
      const capped = capByBalance(state, snap.day);
      if (capped.cap !== undefined) return sayLocked(c, 'balance', 'reply', `${copy.spendToday({ day: capped.day, capped: true })}\n${balanceCopy.balanceCapLine(capped.cap)}`);
      return say(c, 'reply', copy.spendToday({ day: snap.day }));
    }
    case 'smalltalk': {
      const said = normaliseText(raw);
      // (Probe, 4 Dec 2026: "good morning" was thanked, "Any time": the word "good". A hello is a hello.)
      if (isGreeting(said.replace(/[!.]+$/, ''))) return say(c, 'reply', copy.smalltalk({ name: addressName(state) }));
      if (/\b(thanks?|thx|cheers|ta|brilliant|great|perfect|nice|cool|lovely|awesome|amazing|good|sweet|noted|got it|legend|love)\b/.test(said)) return say(c, 'reply', afford.thanks());
      // Live test (1 Dec 2026): "how are you doing today" got the model's "I am here to help you with your money." Asked how it is, Stash
      // answers like a person would, by code (no model call, no figures nobody asked for).
      if (HOW_ARE_YOU.test(said)) return say(c, 'reply', copy.howAreYou({ name: addressName(state) }));
      // "lol", "haha that's mad": not a hello, so the "Hi Sam, text help" greeting reads as a bot (live test 15 Nov). With open chat on,
      // the model answers it like a person would; a refused or missing answer still gets the greeting.
      // (A bare laugh, "lol" / "haha": a smile back by code, as the rules' own step does when the model read it as small talk.)
      if (BARE_LAUGH.test(said)) return tapbackSent(c, raw) ? undefined : say(c, 'reply', '😄');
      if (!isGreeting(said) && await openAnswer(c, raw, snap)) return;
      return say(c, 'reply', copy.smalltalk({ name: addressName(state) }));
    }
    case 'goals_list': {
      // Polish run (rig D row 41): a question naming one goal answers that goal only.
      const one = goalNamedIn(raw, state.goals);
      if (one) return say(c, 'reply', copy.goalOne(one));
      return say(c, 'reply', styled(c, 'goals_list', copy.goalsList({ goals: state.goals }), snap));
    }
    case 'style_pref': { // quality push: the classifier's reading of a looser "how to answer me" (rules read the clear ones, styleTurn)
      const read = changeFromIntent(intent);
      // Review fix 1 (finding 3): nothing usable in it (only fixed fields and values are): the text is an ordinary message.
      if (!read) {
        if (await openTurn(c, raw, snap)) return;
        return clarify(c, raw, { intent: { type: 'unknown' }, confidence: 0, source: 'rules' });
      }
      await applyStyleRead(c, read, raw, snap);
      return;
    }
    case 'log_spend':
      // Terra fix (20 Nov 2026, T5#14): "spent 1000000 on a car" was counted at once and swamped every figure after it. A spend over
      // £10,000, or over ten full weeks' amount (and £1,000 or more), is asked about first; the yes counts it (bigSpendConfirmed).
      if (bigSpend(intent.amount, snap) && !spendConfirmedNow(c, intent.amount)) {
        state.flow = { type: 'clarify', originalText: raw, options: [intent], attempts: 0, at: nowIso(c), confirm: true };
        return say(c, 'question', notSpendCopy.bigSpendAsk(formatExact(intent.amount), spendLabel(intent.label, raw)));
      }
      return logSpend(c, intent, raw);
    case 'set_goal': {
      // Run 10 live retest (C10, CONVO_TOPIC_ENABLED=1 only): "save £500 for it by March" names the thing said just before.
      const name = intent.name ?? (topicOn() ? goalNameFromBefore(state, raw, c.now, snap.today) : undefined);
      return startGoal(c, snap, paceSeed(raw, snap.today, { name, target: intent.target, targetDate: intent.targetDate }));
    }
    case 'goal_add_money':
      return addMoneyToGoal(c, intent.goalName, intent.amount);
    case 'answer':
    case 'confirm':
    case 'decline':
      return answerOrStray(c, intent, raw);
    case 'unknown':
      return clarify(c, raw, { intent, confidence: 0, source: 'rules' });
    // Run 7 (task 9.1): declared, never produced yet. Until the task that owns one wires it in, it is answered exactly as 'unknown'.
    case 'find': case 'basket_items': case 'split_new': case 'split_list': case 'split_paid': case 'split_cancel':
    case 'plan_build': case 'category_status': case 'suggestions': case 'runway':
      return clarify(c, raw, { intent: { type: 'unknown' }, confidence: 0, source: 'rules' });
  }
}

/** Terra fix (20 Nov 2026, T5#14): a spend so big against their week that it is asked about before it is counted. */
// (In each currency's own units, from its amount cap: £10,000 and £1,000; ₦20m and ₦2m.)
const BIG_SPEND_WEEKS = 10;
function bigSpend(amount: Pence, snap: Snapshot): boolean {
  const cap = threshold('amount_cap');
  const week = Math.max(0, snap.plan.budget);
  return amount > cap / 100 || (amount >= cap / 1000 && week > 0 && amount > week * BIG_SPEND_WEEKS);
}
/** The yes to that question (or to any "Log £X…? Reply yes or no." for this amount) is what this turn is carrying out. */
function spendConfirmedNow(c: Ctx, amount: Pence): boolean {
  const f = c.flowAtStart;
  return f?.type === 'clarify' && !!f.confirm && f.options[0]?.type === 'log_spend' && f.options[0].amount === amount;
}

/** A number, yes, no or free text with a question waiting. With nothing waiting it is just acknowledged. */
async function answerOrStray(c: Ctx, intent: Intent, raw?: string): Promise<void> {
  // Fix round 2 (N1): a bare number or yes to a menu or question let go when Stash asked something newer over it: one line, nothing done.
  // (Only when no set-up question is open to take it: that one is the last thing asked, see below.)
  const closed = c.state.menuClosed;
  const closedLine = () => {
    if (!closed || !(intent.type === 'confirm' || (intent.type === 'answer' && !!intent.optionKey)) || closed.out > (c.outAtStart ?? 0)) return undefined;
    delete c.state.menuClosed;
    return closed.menu ? interruptCopy.MENU_CLOSED : interruptCopy.QUESTION_CLOSED;
  };
  if (c.parked) { const line = closedLine(); if (line) return say(c, 'reply', line); }
  // Hardening round 3: a text handled as itself while a set-up question waits never answers it. (Polish run, live rig: a yes after a
  // closed ask still says that question closed.)
  if (c.parked) {
    if (intent.type === 'confirm' && closedAskRecently(c.state, c.now)) return say(c, 'reply', interruptCopy.QUESTION_CLOSED);
    // (A bare yes or number set aside by a set-up question that takes no yes, asked long ago: that question timed out, as before.)
    // (Fix round 2: never "timed out" for a question Stash asked just now, a model's reply ending in a question: it did not time out.)
    if (intent.type !== 'decline' && staleQuestion(c.state) && !askedJustNow(c.state, c.now) && !openQuestion(c.state, c.now)) return say(c, 'reply', interruptCopy.TIMED_OUT);
    return say(c, 'reply', afford.noted());
  }
  // "1", "yes" and "no" need the question to be open and recent; a sentence in the person's own words is taken for up to a day.
  // (Reply edges, 19 Nov, MR8a A2: a plain yes or no with filler, "yes 100%", "no sorry", "yeah no worries", is a "yes" / "no", not a
  // sentence of their own: it needs the question open and recent too. Past the window it gets the bare reply's line, never an answer.)
  const yn = intent.type === 'answer' && !intent.optionKey && raw !== undefined ? plainLead(raw) : null;
  const q = intent.type === 'answer' && !intent.optionKey && !yn ? latestAsked(c.state, c.now, FREE_TEXT_ANSWER_MS) : openQuestion(c.state, c.now);
  if (!q) {
    // Polish run (live eval, "and last week?" after "what did i spend on food"): words that are no bare reply, read as an answer with
    // nothing open, are never told a question timed out; they are read as a message of their own.
    if (intent.type === 'answer' && raw !== undefined && !bareReply(raw) && !yn) {
      const snap = refresh(c.state, c.now);
      if (await openTurn(c, raw, snap)) return;
      return notUnderstood(c, raw, snap);
    }
    { const line = closedLine(); if (line) return say(c, 'reply', line); }
    // Production readiness (R1-2): a bare "1", "yes" or "no" sent more than OPEN_QUESTION_MS after a set-up question that is still waiting
    // is never taken as its answer (it may be about something else by now), but it is never lost either: the question is asked again, with
    // its clock restarted, so the next bare reply answers it. Nothing is saved by this turn.
    const late = latestAsked(c.state, c.now, FREE_TEXT_ANSWER_MS);
    if (late && !c.flowTimedOut && !closedAskRecently(c.state, c.now)) {
      late.askedAt = nowIso(c);
      return sayLocked(c, 'question', 'question', `${copy.LATE_REASK}\n\n${copy.question(late, 0, 0)}`);
    }
    if (intent.type === 'decline' || yn === 'decline') return say(c, 'reply', afford.noted());
    // Polish run (rig B row 37): Stash asked something in the last OPEN_QUESTION_MS that has closed since (another message took its
    // place): one line says so. Hardening C7 (UX-1): a question asked longer ago has timed out: nothing was saved, and it says so.
    if (closedAskRecently(c.state, c.now)) return say(c, 'reply', interruptCopy.QUESTION_CLOSED);
    return say(c, 'reply', (staleQuestion(c.state) && !askedJustNow(c.state, c.now)) || c.flowTimedOut ? interruptCopy.TIMED_OUT : afford.noted());
  }
  if (intent.type === 'answer') {
    const skip = !intent.optionKey && intent.freeText !== undefined && /^skip$/i.test(intent.freeText.trim());
    if (skip) return skipPending(c, q);
    return answerPending(c, q, { optionKey: intent.optionKey, freeText: intent.freeText }, { attempts: 0, amountAsked: false });
  }
  // (Merge M7, T3: a yes / no question takes a confirm or decline only when the one reader calls the text plain in the same direction.
  // Anything else is no clear reply: nothing answered, asked again once, then left.)
  if (raw !== undefined && YES_NO_KINDS.has(q.kind) && (intent.type === 'confirm' || intent.type === 'decline') && !sameReply(raw, intent.type)) {
    if (await letGoOnSecond(c, q)) return;
    q.askedAt = nowIso(c);
    return sayLocked(c, 'question', 'question', `${askCopy.TAKEN_BACK_QUESTION}\n\n${copy.question(q, 0, 0)}`);
  }
  return answerPending(c, q, { freeText: intent.type === 'confirm' ? 'yes' : 'no' }, { attempts: 0, amountAsked: false });
}
/** "1 yes" / "yes 1" / "2 no" where option 1 reads "Yes…" and option 2 "No…" / "Not yet": that option's key. Anything else: null. */
function agreeingOption(raw: string, q: Question): string | null {
  const echoed = labelEcho(raw, q);
  if (echoed) return echoed;
  const [o1, o2] = q.options ?? [];
  if (!o1 || !o2 || o1.key !== '1' || o2.key !== '2' || !/^yes\b/i.test(o1.label) || !/^(?:no|not)\b/i.test(o2.label)) return null;
  // (Letters, digits, spaces and plain marks only: a keycap "1️⃣" or any other emoji is never the option, as at "Has Jay paid?" before.)
  if (doubtMarks(raw) || !/^[\p{L}\d\s.,!)']+$/u.test(raw.trim())) return null;
  const t = normaliseText(raw).replace(/[.,!)]+/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(?:([12]) (.+)|(.+?) ([12]))$/.exec(t);
  if (!m) return null;
  const key = m[1] ?? m[4];
  const words = m[2] ?? m[3];
  const r = readReply(words);
  if (r.lead === null || r.kind !== 'plain') return null;
  return (key === '1' && r.lead === 'confirm') || (key === '2' && r.lead === 'decline') ? key : null;
}
/**
 * Open items (19 Nov): an option's own words said back, with or without its yes / no: "yes it was a refund", "yes a refund", "no it's
 * income" at "Was it a refund? 1 Yes, a refund 2 No, it's income". That option's key; a yes or no that disagrees with the option's own
 * ("no a refund") or any doubt mark: null.
 */
function labelEcho(raw: string, q: Question): string | null {
  if (!q.options?.length || doubtMarks(raw) || !/^[\p{L}\d\s.,!'’]+$/u.test(raw.trim())) return null;
  const t = normaliseText(raw).replace(/[.,!]+/g, ' ').replace(/\s+/g, ' ').trim();
  const lead = /^(yes|yeah|yep|yup|no|nope|nah)\b\s*/.exec(t);
  const dir = lead ? (/^n/.test(lead[1]) ? 'no' : 'yes') : null;
  const core = (s: string) => s.replace(/^(?:it was|it'?s|its|it is|that was|that'?s|thats|was|is)\s+/, '').replace(/^(?:a|an|the)\s+/, '').trim();
  const said = core(lead ? t.slice(lead[0].length) : t);
  if (!said) return null;
  for (const o of q.options) {
    const l = normaliseText(o.label).replace(/[.,!]+/g, ' ').replace(/\s+/g, ' ').trim();
    const own = /^(yes|no)\b\s*/.exec(l);
    if (!own) continue;
    if (dir && dir !== own[1]) continue;
    if (core(l.slice(own[0].length)) === said) return o.key;
  }
  return null;
}
/** The direction of a plain yes or no with filler round it ("yes 100%", "no sorry"), by the one reader; null for anything else. */
function plainLead(raw: string): 'confirm' | 'decline' | null {
  const r = readReply(raw);
  return r.lead !== null && r.kind === 'plain' ? r.lead : null;
}
/**
 * Merge M7 (T3): the one reader (replyRead.ts) calls the raw text a plain yes (or no) in the same direction. A no followed by a clear cancel
 * ("no cancel it") is the no: the cancel agrees with it.
 */
function sameReply(raw: string, dir: 'confirm' | 'decline'): boolean {
  const r = readReply(raw);
  return r.lead === dir && (r.kind === 'plain' || (dir === 'decline' && r.kind === 'cancel'));
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

/** Merge M3 (MR1a finding 11): a set-up question let go by a cancel, said any way ("cancel", "yes cancel", "nah leave it"): one line. */
async function setupLeft(c: Ctx, q: Question): Promise<void> {
  const { state } = c;
  state.questions = state.questions.map((x) => (x.id === q.id ? skipQuestion(x, nowIso(c)) : x));
  if (state.flow?.type === 'free_text_answer') state.flow = undefined;
  await say(c, 'reply', interruptCopy.SETUP_LEFT);
}

async function skipPending(c: Ctx, q: Question): Promise<void> {
  const { state } = c;
  const skipped = skipQuestion(q, nowIso(c));
  state.questions = state.questions.map((x) => (x.id === q.id ? skipped : x));
  state.flow = undefined;
  await say(c, 'reply', copy.skipped());
  await askNextDuringOnboarding(c);
}

async function answerPending(
  c: Ctx, q: Question, input: { optionKey?: string; freeText?: string },
  /** `lead`: a line put before the acknowledgement (run 7 final review: "Okay, I've taken the £5 back out."). */
  mode: { attempts: number; amountAsked: boolean; lead?: string },
): Promise<void> {
  const { state } = c;
  const analysis = state.analysis;
  if (!analysis || !analysis.questions.some((x) => x.id === q.id)) {
    state.flow = undefined;
    return say(c, 'reply', afford.noted());
  }
  // Task 10.4 (10.2 reviewer note a): a bare "1" or "yes" to the open "What did you get?" (no options) is asked once more plainly,
  // with its one '?', then let go. Only a basket question can be one (BASKETS_ENABLED=1).
  if (isBareBasketReply(q, input)) {
    if (mode.attempts >= 1) return skipPending(c, q);
    state.flow = { type: 'free_text_answer', questionId: q.id, attempts: 1, at: nowIso(c) };
    return say(c, 'question', basketCopy.basketWhatAgain({ photos: receiptsOn() }));
  }
  // (Merge M7, T3: at a yes / no question, free text is a yes or no only as the one reader reads it: a plain one is passed on as "yes" /
  // "no"; a yes or no word it does not call plain ("absolutely not" is a no; "that works 🤔", "that's fine.." no clear yes) answers nothing.)
  let freeText = input.freeText;
  if (YES_NO_KINDS.has(q.kind) && freeText !== undefined && input.optionKey === undefined) {
    const rd = readReply(freeText);
    const echoed = labelEcho(freeText, q);
    if (echoed) { input = { optionKey: echoed }; freeText = undefined; }
    else if (rd.lead !== null && rd.kind === 'plain') freeText = rd.lead === 'confirm' ? 'yes' : 'no';
    else if (rd.lead !== null || genericYesNo(freeText) !== null) freeText = '';
  }
  const rulesBefore = state.rules.map((x) => ({ ...x }));
  const r = applyAnswer({ analysis, questionId: q.id, optionKey: input.optionKey, freeText, at: nowIso(c) });

  if (r.ok) {
    // What THIS answer changed in the rules, and only that: "undo the one before" must not wipe a newer answer's rules.
    const same = (a: AnswerRule, b: AnswerRule) => JSON.stringify(a) === JSON.stringify(b);
    remember(c, {
      kind: 'answer', question: { ...q }, label: q.options.find((o) => o.key === r.question.answer)?.label ?? 'that',
      added: r.rules.filter((x) => !rulesBefore.some((b) => same(b, x))), displaced: rulesBefore.filter((b) => !r.rules.some((x) => same(x, b))),
    });
    // "That's food": the answer applies to this user at once (it is their rule, below). It counts toward other users in the same
    // country only through the library's promotion rule, and only for a key that is safe to share (merchant questions only).
    // `bankTypes` are the payment types this user has under that key; the library refuses anything but card or direct debit.
    if (c.deps.library && q.kind === 'unknown_merchant') {
      for (const rule of r.rules) {
        if (rule.meaning !== 'category' || !rule.category || state.rules.includes(rule)) continue;
        const bankTypes = state.txns.filter((t) => t.amount < 0 && slugKey(normaliseKey(t)) === slugKey(rule.key)).map((t) => t.type);
        learnFromUser(c.deps.library, { userId: c.userId, country: state.profile.country ?? 'GB', key: rule.key, category: rule.category, now: c.now, bankTypes });
      }
    }
    state.rules = r.rules;
    state.questions = state.questions.map((x) => (x.id === r.question.id ? r.question : x));
    state.flow = undefined;
    // Once per question (its id is the key): only the kind of question is kept, never what it was about. A skipped question is not counted.
    track(c.deps, state, 'question_answered', { kind: q.kind }, q.id);
    const change = recomputePlan(state, c.now);
    // Security S4.4 (private mode only): the note names the payer or shop ("I'll count ZED QUARTERMAINE as income"): left out.
    const ack = copy.answerAck({ before: change.before, after: change.after, note: privateModeOn(state) ? undefined : r.note, prorated: change.snapshot.plan.prorated });
    await say(c, 'answer_ack', mode.lead ? `${mode.lead} ${ack}` : ack);
    // Task 10.4 (BASKETS_ENABLED=1): a basket answer with words is priced after this turn, and the priced lines follow as one reply.
    if (r.question.kind === 'basket') startBasketPricing(state, r.question, { deps: c.deps, userId: c.userId });
    return askNextDuringOnboarding(c);
  }

  // Asking for the amount for the first time. Once asked, "need an amount" is just "not understood".
  if (r.reason === 'need_amount' && !mode.amountAsked && mode.attempts < 1) {
    state.flow = { type: 'free_text_answer', questionId: q.id, attempts: 0, at: nowIso(c), amount: true };
    return say(c, 'question', afford.askWeeklyAmount());
  }

  // Not understood: ask once more in simpler words, then let it go.
  if (mode.attempts < 1) {
    state.flow = { type: 'free_text_answer', questionId: q.id, attempts: 1, at: nowIso(c), ...(mode.amountAsked || r.reason === 'need_amount' ? { amount: true as const } : {}) };
    if (!(mode.amountAsked || r.reason === 'need_amount')) c.locked = 'question'; // security S4.4: the question names a payment
    return say(c, 'question', mode.amountAsked || r.reason === 'need_amount' ? afford.amountAgain() : copy.askAgainSimpler(q));
  }
  return skipPending(c, q);
}

/** Task 11.4: a reply to a waiting split_paid question that brain/splitPaid.ts readSplitPaidReply read (see there). */
async function splitPaidReplyTurn(c: Ctx, q: Question, read: SplitPaidReply): Promise<void> {
  const { state } = c;
  const a = splitAskOf(q);
  if (!a) return say(c, 'reply', afford.noted());
  if (read.kind === 'yes') return answerPending(c, q, { optionKey: '1' }, { attempts: 0, amountAsked: false });
  if (read.kind === 'how_much') {
    state.flow = { type: 'free_text_answer', questionId: q.id, attempts: 1, at: nowIso(c), howMuch: true };
    return say(c, 'question', splitPaidCopy.howMuch(a));
  }
  state.flow = undefined;
  if (read.kind === 'let_go') {
    letSplitQuestionGo(state, q, c.now);
    return say(c, 'reply', splitPaidCopy.leftAsIs(a));
  }
  const person = state.splits?.find((s) => s.id === a.s)?.people.find((p) => p.ref === a.r);
  const label = a.label || undefined;
  if (read.kind === 'too_much' || !person) {
    return say(c, 'reply', person ? splitCopy.paidTooMuch({ name: a.name, left: splitLeft(person), label, currency: a.cur }) : afford.noted());
  }
  const done = recordSplitPart(state, q, read.amount, c.now);
  if (!done) return say(c, 'reply', splitCopy.paidTooMuch({ name: a.name, left: splitLeft(person), label, currency: a.cur }));
  remember(c, { kind: 'split_paid', splitId: done.split.id, label: done.split.label, before: done.before });
  return say(c, 'reply', splitCopy.paidPart({ name: a.name, amount: read.amount, left: splitLeft(done.person), label, currency: a.cur }));
}

/** A log_spend the rules are sure enough of to act on (execute's own bar). */
function sureSpend(rr: { intent: Intent; confidence: number }): boolean {
  return rr.intent.type === 'log_spend' && rr.confidence >= ACT_ABOVE;
}

/**
 * Task 10.2, reworked by the run 7 final review (finding 1: count, then ask; basketAsk.ts basketSpendPlan). A typed spend while the
 * basket question waits:
 *  - 'answer': a priced list answers the basket question (kept with its prices for task 10.4, nothing logged);
 *  - 'ask': the visit's own amount ("spent 15.20 at tesco"): the bank's payment already counts it, so nothing is logged (never a
 *    double count); "Is that part of the £15.20 at Tesco?", and a no logs it;
 *  - 'log_ask': logged now like any typed spend, with "Is that part of the £15.20 at Tesco?" on the end of that one reply. A yes
 *    takes exactly that log back out (basketLoggedSpend) and keeps the words as the answer; a no, or no answer, leaves it counted.
 */
async function basketSpendTurn(c: Ctx, raw: string, check: BasketSpendCheck, rr?: Rules): Promise<void> {
  if (check.how === 'answer') return answerPending(c, check.q, { freeText: raw }, { attempts: 0, amountAsked: false });
  const b = check.q.basket!;
  const flow = (): FlowState => ({ type: 'basket', awaiting: 'part_of', shop: b.shop, shopKey: b.shopKey, questionId: check.q.id, txnId: b.txnId, text: raw, at: nowIso(c) });
  const partOf = () => withCurrency(b.currency, () => basketCopy.basketPartOf({ shop: b.shop, amount: b.amountMinor }));
  if (check.how === 'log_ask' && rr && rr.intent.type === 'log_spend') {
    let asked = false;
    // FAIL-SAFE (money out): counted first. The question rides the log's own reply (one message, one question); a reply that already
    // asks something else (the same-payment question) gets no second one and no flow.
    await logSpend(c, rr.intent, raw, { tail: (asking) => (asking ? { text: '', asks: false } : (asked = true, { text: partOf(), asks: true })) });
    if (asked && basketLoggedSpend(c.state, nowIso(c))) c.state.flow = flow();
    return;
  }
  c.state.flow = flow();
  return say(c, 'question', partOf());
}

/** The spend logged by basketSpendTurn at `at` (its undo record has the same time), while it is still in the spending. */
function basketLoggedSpend(state: UserState, at: string): { txn: Txn; index: number } | undefined {
  const list = state.undo ?? [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const rec = list[i];
    if (rec.at !== at || rec.change.kind !== 'spend') continue;
    const id = rec.change.txn.id;
    const txn = state.txns.find((t) => t.id === id);
    return txn ? { txn, index: i } : undefined;
  }
  return undefined;
}

/**
 * Task 11.1: the answer to a split's read-back. A save that owes a new spend logs it through logSpend (the same-payment question and the
 * figures as for any typed spend), with the "Split saved" line inside that one reply; then the one message to forward. One undo takes
 * back the split and the spend its yes logged together (the spend's own undo entry is folded into the split's).
 */
async function splitConfirm(c: Ctx, flow: Extract<FlowState, { type: 'split' }>, answer: SplitAnswer, snap: Snapshot): Promise<void> {
  const { state } = c;
  state.flow = undefined;
  const draft = flow.draft;
  const plan = splitAnswer(state, draft, answer, { today: snap.today });
  if (plan.kind === 'say' && answer !== 'yes' && draft.basketId) {
    // Open item A5: a receipt whose split was just declined is not "this" for the next few minutes (splitTurn.ts DECLINED_SKIP_MS).
    const b = (state.baskets ?? []).find((x) => x.id === draft.basketId);
    if (b) b.splitDeclinedAt = nowIso(c);
  }
  if (plan.kind === 'say') return say(c, 'reply', plan.text);
  if (plan.kind === 'ask_log') {
    state.flow = { type: 'split', awaiting: 'confirm', draft: plan.draft, at: nowIso(c) };
    return say(c, 'question', plan.text);
  }
  const made = createSplit(state, draft, { now: c.now, today: snap.today, ...(plan.spendTxnId ? { spendTxnId: plan.spendTxnId } : {}) });
  const { split } = made;
  let lines: ReturnType<typeof splitSavedMessages> | undefined;
  let logged: Txn | undefined;
  if (plan.log) {
    const undoBefore = state.undo?.length ?? 0;
    // Open item A1: a receipt with no shop name is logged as 'shopping' (as "Add this £14.60…?" logs it), never as a cash spend or 'Shop'.
    const logLabel = draft.label ?? (draft.basketId ? 'shopping' : undefined);
    await withCurrency(draft.currency, () => logSpend(c, { amount: draft.totalMinor, ...(logLabel ? { label: logLabel } : {}), ...(draft.day ? { day: draft.day } : {}) }, '', {
      exact: true, noQuestion: true, skipBills: true, ...(plan.notSameAs ? { notSameAs: plan.notSameAs } : {}),
      tail: (asking) => { lines = splitSavedMessages(state, split, { deps: c.deps, now: c.now, asking }); return { text: lines.saved, asks: lines.asks, para: true }; },
    }));
    const rec = state.undo?.[state.undo.length - 1];
    if (rec && (state.undo?.length ?? 0) >= undoBefore && rec.at === nowIso(c) && rec.change.kind === 'spend' && rec.change.txn.amount === -draft.totalMinor
      && state.txns.some((t) => t.id === (rec.change as { txn: Txn }).txn.id)) {
      logged = rec.change.txn;
      state.undo!.pop();
      split.spendTxnId = logged.id;
      // A split made from a receipt photo: the receipt belongs to the spend just logged.
      if (draft.basketId) { const b = (state.baskets ?? []).find((x) => x.id === draft.basketId); if (b && !b.txnId) b.txnId = logged.id; }
      skipOneOffAsk(state, logged.id, c.now);
    }
  }
  // Run 10 task 26.1 (PHOTO_SPLIT_ENABLED=1 only sets both): a receipt split on a payment already in Stash (its cash log) goes with it.
  if (draft.basketId && plan.spendTxnId) linkLoggedSpend(state, draft.basketId, plan.spendTxnId, { deps: c.deps, now: c.now });
  if (!lines) {
    lines = splitSavedMessages(state, split, { deps: c.deps, now: c.now, asking: false });
    await say(c, lines.asks ? 'question' : 'reply', lines.saved);
  }
  remember(c, {
    kind: 'split_new', splitId: split.id, label: split.label, ...(logged ? { txn: { ...logged } } : {}), contacts: made.contacts,
    ...(made.noSplitsBefore ? { noSplitsBefore: true as const } : {}), ...(made.noKnowledgeBefore ? { noKnowledgeBefore: true as const } : {}),
  });
  await say(c, 'reply', lines.forward);
  // Rehearsal fix 3: the pay-back question last, whole, after the message to forward and its link.
  if (lines.question) await say(c, 'question', lines.question);
}

/**
 * Run 7 tester, defect 3: the person just told Stash what this spend is (a bill they split), so "Was the £1,200 to … a one-off?" is
 * not asked about it, now or later: a waiting large_one_off question about this spend is closed (skipped, nothing applied). SAFE
 * DIRECTION (money out): the spend stays counted as usual spending; only the question goes.
 */
function skipOneOffAsk(state: UserState, txnId: string, now: Date): void {
  for (const q of state.questions) {
    if (q.kind !== 'large_one_off' || q.status !== 'queued') continue;
    if (!q.options.some((o) => o.effect.type === 'mark_one_off' && o.effect.txnIds.includes(txnId))) continue;
    q.status = 'skipped';
    q.answeredAt = now.toISOString();
  }
}

/**
 * Task 10.3: the yes to "Add this £15.20 to today's spending?". Its payment may have come in since (then it is linked, nothing logged);
 * otherwise the receipt's total is logged by logSpend like a typed spend, and the basket is linked to that log.
 */
async function receiptLogTurn(c: Ctx, flow: Extract<FlowState, { type: 'receipt_log' }>, yes: boolean, snap: Snapshot): Promise<void> {
  const r = receiptFlowAnswer(c.state, flow, yes, {
    deps: c.deps, now: c.now, today: snap.today,
    canLogOn: (day) => day === snap.today || (day === addDays(snap.today, -1) && datedSpendAllowed(c, day, snap)),
  });
  // (Hardening C7: a receipt that is gone answers a yes like any yes with nothing open, so a timed-out question still says so.)
  if (r.kind === 'say') return say(c, r.out, yes && r.text === afford.noted() && staleQuestion(c.state) ? interruptCopy.TIMED_OUT : r.text);
  // The question named the receipt's exact total ("Add this £15.20…?"), so the confirmation does too.
  await logSpend(c, { amount: r.amount, label: r.label, day: r.day }, '', { exact: true });
  const rec = c.state.undo?.[c.state.undo.length - 1];
  if (rec && rec.at === nowIso(c) && rec.change.kind === 'spend' && rec.change.txn.amount === -r.amount && c.state.txns.some((t) => t.id === (rec.change as { txn: Txn }).txn.id)) {
    linkLoggedSpend(c.state, flow.basketId, rec.change.txn.id, { deps: c.deps, now: c.now });
  }
}

/** During the first chat (up to 3 questions) the next question follows each answer as its own message. */
async function askNextDuringOnboarding(c: Ctx): Promise<void> {
  const { state } = c;
  const asked = state.flags.onboardingQuestionsAsked;
  if (c.holdNextQuestion || asked >= 3 || askedQuestion(state)) return;
  // A basket question (task 10.2) only rides a message going out anyway: never sent here as its own message, nor counted.
  const q = nextQuestion(state.questions.filter((x) => x.kind !== 'basket'));
  if (!q) return;
  const queued = state.questions.filter((x) => x.status === 'queued' && x.kind !== 'basket').length;
  const total = Math.min(3, asked + queued);
  await sayLocked(c, 'question', 'question', copy.question(q, asked + 1, total)); // (security S4.4: it names a payment)
  q.status = 'asked';
  q.askedAt = nowIso(c);
  state.flags.onboardingQuestionsAsked = asked + 1;
}

// ---------------------------------------------------------------------------
// Flows
// ---------------------------------------------------------------------------

/** Returns true when the flow used the message. */
async function handleFlow(c: Ctx, raw: string, rr: Rules, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flow = state.flow as FlowState;
  // A bare laugh ("lol", "haha", "😂") is never the answer to an open question: it is chat, so it is let past the flow (which stays
  // open) and answered as chat. Live test 15 Nov: "lol" while a goal waited for 1/2/3 got the whole Dubai proposal sent again.
  const side = (rr.confidence >= 0.85 && SIDE_REQUESTS.has(rr.intent.type)) || pickReaction(raw) === 'laugh';
  // Hardening round 4 (item 1): a text that does not plainly answer the flow's question is never its yes, no or pick.
  const answer = !c.notAnswer;
  const optionKey = answer && rr.intent.type === 'answer' ? rr.intent.optionKey : undefined;
  // (Merge M7, T3: a confirm or decline the rules (or any other pattern) read is the flow's yes or no only when the one reader calls the
  // raw text a PLAIN yes or no in the same direction: "that works 🤔", "that works.." never move the £20. flowReply passes "yes" / "no".)
  const yes = answer && rr.intent.type === 'confirm' && sameReply(raw, 'confirm');
  // (A way out, rewritten above to "never mind", keeps its own meaning: it lets the flow go, as its no does.)
  const no = answer && rr.intent.type === 'decline' && (sameReply(raw, 'decline') || wayOutWord(raw));

  switch (flow.type) {
    case 'clarify': {
      const n = optionKey ? Number(optionKey) : 0;
      state.flow = undefined;
      // Hardening A4 (LLM-10): "Log £50 on lunch? Reply yes or no." Yes saves it; no saves nothing; anything else is a fresh message.
      if (flow.confirm) {
        // (Merge M6, MR3a finding 4: the one reader. Only a plain yes saves it (confirmAskTurn reads every other yes or no first).)
        if (plainYes(raw) || (yes && raw === 'yes') || /^1[.!]?$/.test(raw.trim())) { await execute(c, flow.options[0], flow.originalText, snap); return true; }
        if (plainNo(raw) || (no && raw === 'no')) {
          await say(c, 'reply', confirmNoLine(flow));
          return true;
        }
        // Terra round 2 (R5): an emoji or a laugh ("😂😂😂") is never this yes or no: it is answered as chat and the question stays open.
        if (side || /^[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}\s]+$/u.test(raw.trim())) { state.flow = { ...flow, at: nowIso(c) }; return false; }
        // (Terra round 3 S3, fixed in round 4: a message of its own lets the read-back go in its one line, "I haven't logged the £43.20.",
        // after its reply or before a newer question; it was let go with no word when that reply was not the not-understood line.)
        if (!c.splitLetGo) c.splitLetGo = flow;
        return false;
      }
      if (n >= 1 && n <= flow.options.length) {
        const command = flow.commands?.[n - 1];
        if (command) {
          if (!(await runCommand(c, command))) await say(c, 'reply', copy.notSure());
          return true;
        }
        await execute(c, flow.options[n - 1], flow.originalText, snap);
        return true;
      }
      // Hardening C10 (UX-10): the menu's last line, "Neither", by its number or its word.
      if (n === flow.options.length + 1 || NEITHER_RE.test(normaliseText(raw).replace(/[.!]+$/, ''))) {
        await say(c, 'reply', copy.neitherPicked());
        return true;
      }
      // Fix round 3 (item 11): a yes to a menu asked just now picks nothing: the menu is asked again (never "that question timed out").
      if (yes) {
        const again = heldQuestionText(state, flow);
        if (again) {
          state.flow = { ...flow, at: nowIso(c) };
          c.flowAsked = true;
          await say(c, 'question', `${interruptCopy.NOT_CAUGHT}\n\n${again}`);
          return true;
        }
      }
      // (Merge M3, MR1b F1: read fresh; the menu's one let-go line follows the reply, end of routeAll. Not after a way out, which says
      // its own line.)
      if (!CANCEL.test(normaliseText(raw).replace(/[.!]+$/, '').trim())) c.splitLetGo = flow;
      return false; // anything else: treat it as a fresh message
    }

    case 'leftover': {
      if (yes || optionKey === '1') {
        state.flow = undefined;
        // Merge M4 (MR2b N3, the owner's decision): at most what is left NOW and what the goal has room for NOW. An offer from a week that
        // has ended moves nothing; when the week's left has changed since the offer, it is said again with today's figures.
        const now = refresh(state, c.now);
        if (flow.weekStart && now.plan.weekStart !== flow.weekStart) { await say(c, 'reply', copy.leftoverWeekEnded()); return true; }
        const leftNow = floorToPound(Math.max(0, now.day.remainingWeek)) as Pence;
        const changed = flow.left !== undefined ? floorToPound(Math.max(0, flow.left)) !== leftNow : leftNow < flow.amount;
        if (changed) {
          const goal = state.goals.find((g) => g.id === flow.goalId);
          const amount = Math.min(leftNow, flow.amount, goal ? floorToPound(Math.max(0, goal.target - goal.saved)) : 0) as Pence;
          if (!goal || amount <= 0) { await say(c, 'reply', copy.leftoverNoneNow()); return true; }
          state.flow = { ...flow, amount, left: now.day.remainingWeek as Pence, at: nowIso(c) };
          c.flowAsked = true;
          await say(c, 'question', copy.leftoverAgain({ amount, left: leftNow, goalName: goal.name }));
          return true;
        }
        await moveLeftover(c, Math.min(flow.amount, leftNow) as Pence, flow.goalId);
        return true;
      }
      if (no || optionKey === '2') {
        state.flow = undefined;
        await say(c, 'reply', copy.leftoverKept({ amount: flow.amount }));
        return true;
      }
      // Merge M4 (MR2b F12, the owner's decision): a text of its own lets the offer go with the amount-free line ("I've let the earlier
      // question go…", safe in private mode), before any newer question; it never waits unasked to be answered later on old figures.
      state.flow = undefined;
      c.splitLetGo = flow;
      return false;
    }

    case 'shortfall': {
      // "Is there money coming in that I'm missing? 1 Yes 2 No". Anything else is a fresh message and the question is let go (not asked twice).
      const answered = yes || optionKey === '1' ? copy.shortfallYes() : no || optionKey === '2' ? copy.shortfallNo() : null;
      state.flow = undefined;
      if (!answered) return false;
      await say(c, 'reply', answered);
      await askNextDuringOnboarding(c);
      return true;
    }

    case 'undo_confirm': {
      // Fix round 1 (review finding 4): the flow the question was asked over keeps its OWN clock. It is open again only when this
      // reply asks it again, in the same message, while it is still open on that clock; otherwise it is let go in one line. A bare
      // "yes" later can never save it without being asked.
      state.flow = undefined;
      const held = flow.held;
      // Finish build (19 Nov, hunt table): an undo question is answered only while it is open (OPEN_QUESTION_MS on its own clock). A bare
      // "yes" was already held to that (flowSuperseded); a yes joined to a spend ("yes, and £48 dinner") 40 minutes on still undid the
      // change. Now it undoes nothing and the text is read as a fresh message.
      if (!recent(flow.at, c.now)) {
        if (held) await say(c, 'reply', heldLetGoLine(held));
        return false;
      }
      if (!yes && !no) { // anything else is a fresh message; nothing changes
        if (held) await say(c, 'reply', heldLetGoLine(held));
        else c.splitLetGo = flow; // (Merge M3, MR1b F1: the undo question's own let-go line follows the reply)
        return false;
      }
      let kind: OutboundKind = 'reply';
      let text: string;
      if (no) text = copy.undoLeft();
      else if (flow.ownTxnId) text = removeOwnConfirmed(c, flow.ownTxnId); // (finish build: no undo record behind it)
      else {
        // (The record the question named, by its own id; an older save without ids: the newest made at that time and named that way.)
        const rec = flow.recId ? (state.undo ?? []).find((r) => r.id === flow.recId && !r.undone)
          : [...(state.undo ?? [])].reverse().find((r) => r.at === flow.recAt && !r.undone && (!flow.recSay || describeChange(c, r).say === flow.recSay));
        const limit = rec ? recordLimit(c, rec) : 'old';
        if (!rec || limit === 'old') text = copy.nothingToUndo();
        else if (limit === 'review') text = copy.beforeReview();
        else {
          const out = performUndo(c, rec, false);
          if (!out.blocked) { rec.undone = true; c.stamp = true; c.undid = true; }
          kind = out.kind;
          text = out.text;
        }
      }
      if (held) {
        const again = heldStillOpen(state, held, c.now) ? heldQuestionText(state, held) : undefined;
        if (again) { state.flow = held; await say(c, 'question', `${text}\n\n${again}`); return true; }
        text = `${text}\n\n${heldLetGoLine(held)}`;
      }
      await say(c, kind, text);
      return true;
    }

    case 'same_payment': {
      if (!yes && !no) { state.flow = undefined; c.splitLetGo = flow; return false; } // anything else is a fresh message; both stay as they are (its line follows, MR1b F1)
      await resolveSamePayment(c, flow, yes);
      return true;
    }

    case 'goal': {
      // Terra round 5 (F3): "make it 30 a week" while the goal is being set up: the new pace, to the same date (or PACE_DEFAULT_MONTHS
      // when none was said), read back again. Never the goal let go.
      const newPace = flow.awaiting !== 'name' ? goalPaceChange(raw) : null;
      if (newPace) {
        const defaulted = !flow.draft.targetDate || !!flow.draft.pace?.defaulted;
        const date = flow.draft.targetDate || paceEnd(snap.today);
        const times = paceTimes(newPace.unit, snap.today, date);
        if (times >= 1) {
          flow.draft = { ...flow.draft, target: (newPace.each * times) as Pence, targetDate: date, pace: { ...newPace, ...(defaulted ? { defaulted: true as const } : {}) } };
          flow.proposal = undefined;
          await advanceGoal(c, snap);
          return true;
        }
      }
      // A fresh goal request ("make me a goal for £1500 Abu Dhabi") is not the answer to
      // "What's it for?": a named goal with an amount replaces the half-finished one, and
      // a single new piece (just a name, just an amount) fills in the draft.
      if (rr.intent.type === 'set_goal' && rr.confidence >= 0.85 && (rr.intent.name || rr.intent.target !== undefined)) {
        // (Terra round 5, F3: "save 25 a week for festival tickets" said again: its pace is its total, as when it was first said.)
        const i = { ...rr.intent, ...paceSeed(raw, snap.today, { name: rr.intent.name, target: rr.intent.target, targetDate: rr.intent.targetDate }) };
        flow.draft = i.name && i.target !== undefined
          ? { name: i.name, target: i.target, ...(i.targetDate ? { targetDate: i.targetDate } : {}) }
          : {
            ...flow.draft,
            ...(i.name ? { name: i.name } : {}),
            ...(i.target !== undefined ? { target: i.target } : {}),
            ...(i.targetDate ? { targetDate: i.targetDate } : {}),
          };
        if (i.pace) flow.draft.pace = i.pace;
        flow.proposal = undefined;
        await advanceGoal(c, snap);
        return true;
      }
      if (flow.awaiting === 'confirm') {
        if (yes || optionKey === '1') return confirmGoal(c, snap, 'start');
        if (optionKey === '2') return confirmGoal(c, snap, 'smaller');
        if (no || optionKey === '3') return confirmGoal(c, snap, 'cancel');
        // Terra round 2 (R1): "how much do i need to put away each week for that": the read-back's own weekly figure, and what to reply.
        if (flow.proposal && weeklySaveAsk(raw)) { flow.at = nowIso(c); flow.reminded = true; await say(c, 'goal_confirm', copy.goalWeeklyAnswer(flow.proposal)); return true; }
        if (side) return false;
        // Terra fix (20 Nov 2026, T2#13, #20, #21): "dont judge me", "you're useless", "sorry, long day" got the whole goal card again. Only
        // a text that asks to see it again ("what?", "options?") does; anything else is answered as itself and the goal waits quietly.
        // (Handled as itself with the goal set aside, routeParked: the goal is offered again in one line the first time, then waits.)
        if (!SHOW_AGAIN.test(normaliseText(raw).replace(/[?!.]+$/, '').trim()) && !linkingGoal(c)) {
          const goalItem = c.parked ? undefined : openAskOf(state, undefined)?.item;
          if (goalItem?.kind === 'goal') { await routeParked(c, raw, goalItem); return true; }
          return false;
        }
        if (flow.proposal) { flow.at = nowIso(c); await say(c, 'goal_confirm', copy.goalConfirm(flow.proposal, { signUp: linkingGoal(c), leftThisWeek: leftWithGoal(c, flow.proposal), daily: goalDaily(c, snap) })); }
        return true;
      }
      if (side) return false;
      if (no) return cancelGoalFlow(c);
      await goalInput(c, raw, flow, snap);
      return true;
    }

    case 'redo':
      return false; // read before any flow (redoFlow); never left open here

    case 'free_text_answer': {
      const q = state.questions.find((x) => x.id === flow.questionId);
      if (!q || q.status !== 'asked') { state.flow = undefined; return false; }
      if (side) return false;
      const skip = !optionKey && rr.intent.type === 'answer' && /^skip$/i.test((rr.intent.freeText ?? '').trim());
      if (skip) { await skipPending(c, q); return true; }
      // Task 10.4 (10.2 reviewer note b): in a basket question's own free-text flow, a spend that is clearly something else ("spent
      // £40 on a taxi") is logged as usual, never kept as the list; one that may be the same shopping is asked about first.
      // Run 7 final review, finding 1: the same count-then-ask plan as a typed spend outside the flow (basketAsk.ts basketSpendPlan).
      const read = q.kind === 'basket' && q.basket ? parseRules(raw, { today: snap.today }) : null;
      const spend = read && q.basket ? basketSpendPlan(q.basket, raw, read) : null;
      if (read && (spend === 'log' || (spend === 'log_ask' && !sureSpend(read)))) {
        state.flow = undefined;
        await dispatch(c, raw, read, snap);
        return true;
      }
      if (read && (spend === 'ask' || spend === 'log_ask')) { state.flow = undefined; await basketSpendTurn(c, raw, { q, how: spend }, read); return true; }
      const input = yes ? { freeText: 'yes' } : no ? { freeText: 'no' } : { optionKey, freeText: optionKey ? undefined : raw };
      await answerPending(c, q, input, { attempts: flow.attempts, amountAsked: flow.attempts === 0 });
      return true;
    }

    case 'basket': {
      // Task 10.2: "Is that part of the £15.20 at Tesco?". Yes: the words answer the basket question (nothing logged). No: they are
      // read again as a spend and logged as usual. Anything else, or any other basket flow: dropped, the message is read fresh, and the
      // earlier words are not logged (FAIL-SAFE, a user's sentence).
      // Task 10.4: "Do you have a Clubcard?" (the priced reply's one question): a yes or a no is saved as knowledge; anything else
      // drops the flow and the text is read fresh (nothing saved).
      if (flow.awaiting === 'loyalty') {
        state.flow = undefined;
        const line = basketLoyaltyAnswer(state, flow, raw, rr.intent.type, c.now);
        if (!line) return false;
        await say(c, 'reply', line);
        return true;
      }
      const text = flow.awaiting === 'part_of' ? flow.text : undefined;
      // Run 7 final review, finding 1: when the words were logged first (count, then ask), a yes takes exactly that log back out (and
      // its undo entry, so "undo" cannot act on a spend that is gone) and a no keeps it counted.
      const logged = text !== undefined ? basketLoggedSpend(state, flow.at) : undefined;
      if (text !== undefined && (yes || optionKey === '1')) {
        state.flow = undefined;
        let lead: string | undefined;
        if (logged) {
          state.txns = state.txns.filter((t) => t.id !== logged.txn.id);
          state.undo!.splice(logged.index, 1);
          lead = basketCopy.basketPartOfTakenOut({ amount: -logged.txn.amount });
        }
        const q = state.questions.find((x) => x.id === flow.questionId && x.status === 'asked');
        if (!q) { const line = rr.intent.type !== 'decline' && staleQuestion(state) ? interruptCopy.TIMED_OUT : afford.noted(); await say(c, 'reply', lead ? `${lead} ${line}` : line); return true; }
        await answerPending(c, q, { freeText: text }, { attempts: 0, amountAsked: false, ...(lead ? { lead } : {}) });
        return true;
      }
      if (text !== undefined && (no || optionKey === '2')) {
        state.flow = undefined;
        if (logged) { await say(c, 'reply', basketCopy.basketPartOfKept({ amount: -logged.txn.amount })); return true; }
        await dispatch(c, text, parseRules(text, { today: snap.today }), snap);
        return true;
      }
      state.flow = undefined;
      return false;
    }

    case 'receipt_log': {
      // Task 10.3: "Add this £15.20 to today's spending?" or "Is this the £15.20 taxi you told me about?". Yes / no go to the receipt's
      // own answer (receiptTurn.ts receiptFlowAnswer); a spend is logged through the usual log path (undo and the same-payment check
      // apply). Anything else: dropped and the message is read fresh; nothing is logged (FAIL-SAFE, a user's sentence).
      state.flow = undefined;
      if (yes || optionKey === '1') { await receiptLogTurn(c, flow, true, snap); return true; }
      if (no || optionKey === '2') { await receiptLogTurn(c, flow, false, snap); return true; }
      return false;
    }

    case 'split': {
      // Task 11.1: the read-back of a split ("… Shall I save it?" or "Is this the £60 … already in your spending?"). "cancel" / "never
      // mind" save nothing whatever was asked; anything else drops the flow and the message is read fresh (FAIL-SAFE, a user's sentence).
      // With SPLIT_ENABLED unset (a read-back saved while it was on) the flow is dropped as before task 11.1: nothing is saved.
      if (!splitOn()) { state.flow = undefined; return false; }
      if (answer && /\b(?:cancel|never ?mind|forget it|don'?t split|do not split|stop)\b/.test(normaliseText(raw)) && !yes) { await splitConfirm(c, flow, 'cancel', snap); return true; }
      if (yes || optionKey === '1') { await splitConfirm(c, flow, 'yes', snap); return true; }
      if (no || optionKey === '2') { await splitConfirm(c, flow, 'no', snap); return true; }
      // Terra round 4 (H3): "Flatmate owes you £30 for the internet. Shall I save it?" then "she's paid me back now": nothing to save, said
      // so; "how much does my sister owe me": the owe being asked about, still open (never "Nobody owes you anything").
      if (flow.draft.owed && flow.draft.people.length === 1) {
        // Terra round 5 (F1): "Cousin owes you £50. Shall I save it?" then "he gave me 20 of it back": what is still owed, asked again.
        const part = partPaidRead(normaliseText(raw), flow.draft.people[0].name);
        const p = flow.draft.people[0];
        const paid = part ? ('half' in part ? Math.round(p.owedMinor / 2) : parseMoney(part.amount)) : null;
        if (paid !== null && paid > 0) {
          if (paid >= p.owedMinor) { state.flow = undefined; await say(c, 'reply', splitCopy.OWE_REPAID_UNSAVED); return true; }
          const left = (p.owedMinor - paid) as Pence;
          const draft = { ...flow.draft, totalMinor: (flow.draft.totalMinor === p.owedMinor ? left : flow.draft.totalMinor) as Pence, people: [{ ...p, owedMinor: left }] };
          state.flow = { ...flow, draft, at: nowIso(c) };
          c.flowAsked = true;
          await say(c, 'question', splitCopy.owePartUnsaved(draft, paid as Pence));
          return true;
        }
        const about = unsavedOweRead(normaliseText(raw), flow.draft.people[0].name);
        if (about === 'paid') { state.flow = undefined; await say(c, 'reply', splitCopy.OWE_REPAID_UNSAVED); return true; }
        if (about === 'asked') { state.flow = { ...flow, at: nowIso(c) }; c.flowAsked = true; await say(c, 'question', splitCopy.oweNotSavedYet(flow.draft)); return true; }
      }
      state.flow = undefined;
      c.splitLetGo = flow; // (the text is read fresh; the split's one let-go line follows its reply, end of routeAll)
      return false;
    }

    case 'payee':
      // Task 11.2: payeeTurn (routeAll, before parseRules) takes every message this flow can use and drops the flow for any other, so
      // one reaches here only when it was not run (SPLIT_ENABLED unset, a picture with no words). FAIL-SAFE: dropped, nothing saved,
      // the message read as a fresh one (as before the task).
      state.flow = undefined;
      return false;

    case 'send_money':
      // Owner question 1: sendMoneyTurn (routeAll) takes every message this flow can use and drops it for any other, so one reaches here
      // only when it was not run (SEND_MONEY_ENABLED unset: a flow saved while it was on). Dropped, nothing set up; read fresh.
      state.flow = undefined;
      return false;

    case 'plan_build':
      // Task 12.2: "Use this?" after a budget by category was read back. Yes saves it (one undo entry); no saves nothing; anything else
      // drops the flow and the text is read fresh (FAIL-SAFE, a user's sentence: nothing saved). Flag unset: dropped, as before.
      return planFlowTurn(state, flow, yes || optionKey === '1' ? 'yes' : no || optionKey === '2' ? 'no' : 'other', {
        say: (kind, text) => say(c, kind, text), remember: (change) => remember(c, change),
      });

    case 'plan_offer':
      // Run 8, question 175: "Want a budget built from your spending?". Yes gives the build read-back ("Use this?": nothing saved yet);
      // no gets one line and the offer is never made again; anything else drops the flow and the text is read fresh. Like a suggestion,
      // it shows no numbered options, so only yes / no WORDS answer it. Flag unset: dropped, as before.
      return planOfferFlowTurn(state, yes ? 'yes' : no ? 'no' : 'other', { snap, now: c.now, say: (kind, text) => say(c, kind, text) });

    case 'plan_suggest':
      // Task 12.3: a plan suggestion (the Sunday review's one prompt, or the answer to "any suggestions"). Yes applies it (one undo
      // entry); no changes nothing and rests suggestions; anything else drops the flow and the text is read fresh (FAIL-SAFE, a user's
      // sentence: nothing changed). Flag unset: dropped, as before. Rework 12.3: only yes / no WORDS answer it; the suggestion shows no
      // numbered options, so a bare "1" or "2" is never read as its answer (it is read fresh: it may be meant for a money question).
      return planSuggestFlowTurn(state, flow, yes ? 'yes' : no ? 'no' : 'other', {
        snap, say: (kind, text) => say(c, kind, text), remember: (change) => remember(c, change),
      });

    case 'owe':
      // Run 8 task 17.3: oweTurn (route, step 1c-owe) takes every message this flow can use and drops it for any other, so one reaches
      // here only when it was not run (OWE_ENABLED unset: a question saved while it was on). Dropped; the message is read fresh.
      state.flow = undefined;
      return false;

    case 'screenshot': {
      // Task 13.1: "I read 6 payments, £84.20, … Add them?". Yes adds the rows as one batch (screenshotTurn.ts screenshotFlowTurn: checked
      // again against what is counted now; one undo takes the whole batch back); no adds nothing. Anything else, or SCREENSHOT_ENABLED
      // unset (a question saved while it was on): dropped and the message is read fresh; nothing is added (FAIL-SAFE, a user's sentence).
      state.flow = undefined;
      if (!screenshotsOn()) return false;
      const said = yes || optionKey === '1' || (answer && screenshotYes(raw)) ? true : no || optionKey === '2' ? false : null;
      if (said === null) return false;
      await screenshotFlowTurn({
        deps: c.deps, userId: c.userId, state, now: c.now, say: (kind, text) => say(c, kind, text), remember: (ch) => remember(c, ch),
        canLogOn: (day) => day === snap.today || (day === addDays(snap.today, -1) && datedSpendAllowed(c, day, snap)),
      }, flow, said);
      return true;
    }
  }
}

// ---------------------------------------------------------------------------
// Goals (PLAN.md section 8.7)
// ---------------------------------------------------------------------------

type GoalFlow = Extract<FlowState, { type: 'goal' }>;

/** Hardening C10 (UX-9, live 8.2): the help list names each feature that is switched on (copy/replies.ts help groups them). */
function helpFeatures(): copy.HelpFeatures {
  return { receipts: receiptsOn(), split: splitOn(), send: sendMoneyOn(), find: findOn() };
}

/** Hardening C12: what is open that a standing-alone text must not be read into: a goal being set up, or a set-up question. */
function openItemOf(state: UserState, q: Question | undefined): OpenItem | null {
  const flow = state.flow;
  if (flow?.type === 'goal') return { kind: 'goal', awaiting: flow.awaiting, ...(flow.draft.name ? { draftName: flow.draft.name } : {}) };
  // A basket question ("What did you get?") and a split repayment question ("Has Jay paid?") read spends and amounts themselves.
  const own = (x: Question) => x.kind === 'basket' || x.kind === 'split_paid';
  if (flow?.type === 'free_text_answer') {
    const fq = state.questions.find((x) => x.id === flow.questionId);
    return fq && !own(fq) ? { kind: 'question' } : null;
  }
  // (A "did you mean" menu lets go of anything that is not one of its numbers, so the question behind it is still the one to protect.)
  if ((!flow || flow.type === 'clarify') && q && !own(q)) return { kind: 'question' };
  return null;
}

/** Hardening round 3: the set-up question (not a basket or split repayment question) a text could be read into, still asked. */
function setupQuestionOf(state: UserState, q: Question | undefined): Question | undefined {
  const flow = state.flow;
  const fq = flow?.type === 'free_text_answer' ? state.questions.find((x) => x.id === flow.questionId) : undefined;
  const pick = fq ?? q;
  return pick && pick.status === 'asked' && pick.kind !== 'basket' && pick.kind !== 'split_paid' ? pick : undefined;
}

/** Hardening round 3: the set-up question a "cancel" or "never mind" closes: its "How much a week…?" open, or asked in the last 30 minutes. */
function setupQuestionOpen(state: UserState, now: Date): Question | undefined {
  const flow = state.flow;
  if (flow && flow.type !== 'free_text_answer') return undefined;
  return setupQuestionOf(state, flow ? undefined : latestAsked(state, now, OPEN_QUESTION_MS));
}

/** Hardening round 4 (item 1): flows whose question is a yes or no (or a numbered choice): how many numbered options it shows. */
const YES_NO_FLOWS: Partial<Record<FlowState['type'], number>> = {
  leftover: 2, shortfall: 2, undo_confirm: 0, receipt_log: 2, split: 2, plan_build: 2, plan_offer: 0, plan_suggest: 0, screenshot: 2,
};

/**
 * Hardening round 4 (item 1): the open item a text could be read into, what it waits for (setupAnswer.ts OpenAsk), and its key (as
 * state.lastAsk names it). `own`: no other flow (a "did you mean" menu) owns a bare reply first. Null: nothing open that this rule
 * guards (send money, payee details, a basket question, a split repayment, a same-payment question read their own replies).
 */
function openAskOf(state: UserState, q: Question | undefined): { item: OpenItem; ask?: OpenAsk; key: string; own: boolean } | null {
  const flow = state.flow;
  if (flow?.type === 'goal') {
    return { item: { kind: 'goal', awaiting: flow.awaiting, ...(flow.draft.name ? { draftName: flow.draft.name } : {}) }, ask: { kind: 'goal', awaiting: flow.awaiting }, key: 'flow:goal', own: true };
  }
  const options = flow ? YES_NO_FLOWS[flow.type] : undefined;
  if (flow && options !== undefined) return { item: { kind: 'flow' }, ask: { kind: 'yes_no', options }, key: `flow:${flow.type}`, own: true };
  // (Polish run, live rig: "Log £3.20 on coffee? Reply yes or no." is a yes/no of its own: its "no" is never a set-up question's.)
  if (flow?.type === 'clarify' && flow.confirm) return { item: { kind: 'flow' }, ask: { kind: 'yes_no', options: 0 }, key: 'flow:clarify', own: true };
  if (flow?.type === 'owe' && oweOn()) return { item: { kind: 'flow' }, ask: flow.awaiting === 'when' ? { kind: 'owe_when' } : { kind: 'yes_no', options: 0 }, key: 'flow:owe', own: true };
  const item = openItemOf(state, q);
  if (!item) return null;
  const sq = setupQuestionOf(state, q);
  const ft = flow?.type === 'free_text_answer' && sq && flow.questionId === sq.id ? flow : undefined;
  if (sq) return { item, ask: { kind: 'setup', q: sq, amountAsked: ft?.amount === true }, key: `q:${sq.id}`, own: !flow || !!ft };
  return { item, key: 'other', own: false };
}

/** Hardening round 4 (item 1): an open flow's key, as openAskOf names it. */
function flowKey(flow: FlowState): string {
  return flow.type === 'free_text_answer' ? `q:${flow.questionId}` : `flow:${flow.type}`;
}

/**
 * Fix round 1 (review finding 4): a flow held under another question is still open on its OWN clock (never a fresh one): asked under
 * OPEN_QUESTION_MS ago, and no set-up question asked after it.
 */
function heldStillOpen(state: UserState, held: FlowState, now: Date): boolean {
  if (!held.at || !recent(held.at, now)) return false;
  return !state.questions.some((q) => q.status === 'asked' && !!q.askedAt && q.askedAt > held.at!);
}

/** The question a held flow asked, exactly as Stash sent it (the message tagged as asking it at its own time), or undefined. */
function heldQuestionText(state: UserState, held: FlowState): string | undefined {
  // Fix round 4 (item 11): "Undo the £12 on lunch?" asked again says the change as it stands NOW (a correction since may have made it £18).
  if (held.type === 'undo_confirm') {
    const rec = held.recId ? (state.undo ?? []).find((r) => r.id === held.recId && !r.undone) : undefined;
    if (rec) {
      const what = describeChange({ state } as Ctx, rec).what;
      const asked = [...state.outbox].reverse().find((m) => m.asks?.key === flowKey(held))?.text ?? '';
      return withoutNotCaught(asked).startsWith('Do you mean') ? copy.didYouMeanUndo({ what }) : copy.undoAsk({ what });
    }
  }
  const key = flowKey(held);
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    // (Fix round 4, H-2: the question alone, never an earlier "I didn't catch that." said over it, so a re-ask never stacks.)
    if (m.asks?.key === key && !!held.at && m.asks.flowAt === held.at) {
      const text = withoutNotCaught(m.text);
      // Fix round 5 (M1): "Is that the £12 Pret from your bank?" asked again is that question alone, never the "Logged £5 coffee. Got it,
      // £12 on lunch." it rode on (after an undo or a correction since, that line is false, and it reads as logging again).
      if (held.type === 'same_payment') return text.match(/(?:^|[.!?]\s+)((?:Is that the|Is the) [^?]*\?)\s*$/)?.[1] ?? text;
      return text;
    }
  }
  if (held.type === 'goal') return interruptCopy.goalStill(held.awaiting, held.draft.name ?? held.proposal?.name, !!held.proposal && copy.goalTakesWholeWeek(held.proposal));
  // Fix round 2 (N3): a question sent outside a turn (the weekly review's leftover offer) is not tagged: the last paragraph of the message
  // that asked it (state.flowAsk), when that paragraph asks.
  const fa = state.flowAsk;
  if (fa && fa.type === held.type && fa.flowAt === held.at) {
    const m = state.outbox[fa.out - 1 - (state.threadTrimmed?.outbox ?? 0)];
    const ask = m?.text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).at(-1);
    if (ask && asksSomething(ask)) return ask;
  }
  return undefined;
}

/**
 * Terra round 3 (S3): a text that is a message of its own, never a try at answering a yes or no: its own figure, a question, or a sentence
 * of five words or more. ("hmm", "wdym", "what?" stay a try: the question is asked again once.) Pure.
 */
export function ownMessage(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t) return false;
  const words = t.split(' ').length;
  if (/\d/.test(t) && words >= 2) return true;
  if (words >= 3 && QUESTIONISH.test(String(raw).trim())) return true;
  return words >= 5;
}

/** Terra round 3 (S2, T#E3): a removal, then why ("remove the coffee, it was a mistake"): the removal alone, or null. Pure. */
const REMOVAL_REASON = /^((?:(?:please|pls|can you|could you|just|oh|ah|oops|wait|actually|no)\s+)*(?:undo|remove|delete|take off|take out|get rid of|scrap|bin|cancel) (?:that|the|my|this|that last|the last) [a-z' ]{2,30}?)(?:\s*[,.;-]\s*|\s+)(?:(?:cos|because|coz|as|since|cause)\s+)?(?:i (?:didnt|didn't|did not|never) (?:buy|bought|get|got|spend|spent|have|had|order|ordered|pay for|paid for|actually buy) (?:it|that|them|one|on it)|(?:it|that|this) (?:was|were|is) (?:a mistake|wrong|not me|a typo|refunded|cancelled|returned|a dupe|a duplicate|never bought)|(?:it |that )?(?:never happened|didnt happen|didn't happen|did not happen)|(?:it was |that was )?(?:by mistake|my bad|my mistake|the wrong one|wrong one|not mine|a mistake)|i made a mistake|i got (?:a |it )?refunded|got refunded|typo|mistake)(?:\s+(?:lol|sorry|soz|tbh|please|pls|thanks|x+))*[.!]*$/i;
export function removalWithoutReason(raw: string): string | null {
  const m = REMOVAL_REASON.exec(String(raw ?? '').trim().replace(/[’‘]/g, "'"));
  return m ? m[1].trim() : null;
}

/** Fix round 4 (H-2): a question as Stash asked it, without the "I didn't catch that." said in front of it. */
function withoutNotCaught(text: string): string {
  let t = text.startsWith(interruptCopy.NOT_CAUGHT) ? text.slice(interruptCopy.NOT_CAUGHT.length).replace(/^\s+/, '') : text;
  // A question offered again once already: never "Still open from earlier: Still open from earlier: …" (live iMessage test, 2 Dec 2026).
  while (t.startsWith(interruptCopy.STILL_FROM_EARLIER)) t = t.slice(interruptCopy.STILL_FROM_EARLIER.length).replace(/^\s+/, '');
  return t;
}

/**
 * Terra round 5 (F4): the let-go line said after the reply to a message of its own, or undefined. A "Did you mean one of these?" menu
 * that offered nothing to save (no spend to log, no yes / no) is let go quietly: "I've let the earlier question go, so nothing was saved
 * from it." named a question the person never saw as one.
 */
function letGoAfterReply(held: FlowState, c?: Ctx): string | undefined {
  if (held.type === 'clarify' && !held.confirm && !held.options.some((o) => o.type === 'log_spend')) return undefined;
  return c ? keptOrLetGo(c, held) : heldLetGoLine(held);
}

/**
 * Owner test, 21 Nov 2026 (brain/shelf.ts): on iMessage and WhatsApp, where a message can be replied to, a question let go by a text of its
 * own is KEPT (set aside, marked for the shelf at the end of the turn) and its one line says so; anywhere else, or for a question that
 * cannot be kept, the let-go line as before.
 */
function keptOrLetGo(c: Ctx, held: FlowState): string {
  const base = heldLetGoLine(held);
  if ((c.channel !== 'imessage' && c.channel !== 'whatsapp') || c.noShelf || held.type === 'same_payment' || !shelvable(c.state, held, 'let_go')) return base;
  c.keptAside = held;
  if (base === interruptCopy.heldLetGo('other')) return interruptCopy.KEPT_ASIDE;
  if (base === interruptCopy.heldLetGo('split')) return interruptCopy.KEPT_SPLIT;
  return `${base} ${interruptCopy.KEPT_SUFFIX}`;
}

/** Fix round 1: the one line saying a held flow was let go (nothing was saved from it). */
/** Terra round 6 (G6): the let-go line for an unsaved owe, with what remains owed ("I haven't saved Mate owing you £15 for petrol."). */
function oweLetGoLine(d: SplitDraft): string {
  const p = d.people[0];
  return interruptCopy.oweLetGo(p.name, formatExact(p.owedMinor as Pence), d.label);
}

function heldLetGoLine(held: FlowState): string {
  // (Merge M3, MR1b F1: each item's own line when it is let go by a text of its own.)
  if (held.type === 'clarify') {
    const spend = held.options.find((o) => o.type === 'log_spend');
    return spend && spend.type === 'log_spend' ? interruptCopy.menuLetGo(formatExact(spend.amount)) : interruptCopy.heldLetGo('other');
  }
  if (held.type === 'same_payment') return interruptCopy.SAME_PAYMENT_LET_GO;
  if (held.type === 'undo_confirm') return copy.undoLeft();
  if (held.type === 'goal') return interruptCopy.heldLetGo('goal', held.draft.name ?? held.proposal?.name);
  if (held.type === 'split' && held.draft.owed && held.draft.people.length === 1) return oweLetGoLine(held.draft);
  return interruptCopy.heldLetGo(held.type === 'split' ? 'split' : 'other');
}

/**
 * Hardening round 4 (item 1): whose question the turn's last asking message was, when no flow was open as it was said: a set-up
 * question still asked whose own words it carries (read at the end of the turn, once the question is marked asked), or 'other' ("How
 * much did Bill pay you?").
 */
function askOwner(state: UserState, text: string): string {
  const q = state.questions.find((x) => x.status === 'asked' && x.prompt && text.includes(x.prompt.replace(/\?[\s\S]*$/, '').slice(0, 40)));
  return q ? `q:${q.id}` : 'other';
}

/**
 * Hardening round 4 (item 1): does the open flow take this text? Only a plain answer to what it asked (setupAnswer.ts plainAnswer). A
 * goal being set up also takes a whole goal said again with its own name ("save £400 for a holiday by March"), as it always did; a goal
 * naming something else ("I want a new phone, around £600") is handled as itself and the draft is let go or offered again.
 */
function flowTakes(state: UserState, raw: string, ask: OpenAsk, rr: Rules, today: IsoDay): boolean {
  if (plainAnswer(raw, ask, today)) return true;
  if (ask.kind === 'goal' && rr.intent.type === 'set_goal' && rr.confidence >= 0.85 && (rr.intent.name || rr.intent.target !== undefined)) {
    const draft = state.flow?.type === 'goal' ? (state.flow.draft.name ?? state.flow.proposal?.name) : undefined;
    const said = rr.intent.name;
    return !draft || !said || nameMatches({ name: draft } as Goal, said);
  }
  // A yes or no the rules read as one, said in a few words with nothing of its own ("yes please add it to today").
  if (ask.kind === 'yes_no' && (rr.intent.type === 'confirm' || rr.intent.type === 'decline')) return plainYesNo(raw.split(/[,.!]/)[0] ?? '') && raw.trim().split(/\s+/).length <= 6 && !/\d|\?/.test(raw);
  // Task 13.1: "add them all" and the like to a screenshot read-back.
  if (ask.kind === 'yes_no' && state.flow?.type === 'screenshot' && screenshotYes(raw)) return true;
  return false;
}

/**
 * Fix round 5 (H4, M3): a set-up question and a don't-know or a way out. "dunno", "idk", "not sure": asked again once with one line of
 * help (nothing picked, nothing changed); the next one lets it go. "later", "whatever", "skip for now": let go at once. Returns false
 * for anything else (a figure, "stop", an answer), which is read as before.
 */
async function setupWayOut(c: Ctx, sq: Question, raw: string): Promise<boolean> {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  if (!t || t === 'stop' || /\d|£/.test(t)) return false;
  const q = c.state.questions.find((x) => x.id === sq.id);
  if (!q) return false;
  if (dontKnow(raw)) {
    if (!q.dontKnowAt) {
      q.dontKnowAt = nowIso(c);
      q.askedAt = nowIso(c);
      if (c.state.flow?.type === 'free_text_answer' && c.state.flow.questionId === q.id) c.state.flow = undefined;
      await say(c, 'question', interruptCopy.setupDontKnow(q));
      return true;
    }
    await skipPending(c, q);
    return true;
  }
  if (!wayOutWord(raw)) return false;
  await skipPending(c, q);
  return true;
}

/** Fix round 5 (H2): a way out or a don't-know at the goal's "By when?" that is not a cancel: the question's own answer, no date. */
function dateWayOut(ask: OpenAsk | undefined, raw: string): boolean {
  if (ask?.kind !== 'goal' || ask.awaiting !== 'date' || /\d|£/.test(raw)) return false;
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  return t !== 'stop' && !GOAL_DATE_CANCEL.test(t) && (wayOutWord(raw) || dontKnow(raw));
}

/** Review fix 2 (finding 6): how long a set-up question offered again stays quiet before it may be offered once more. */
export const STILL_QUIET_MS = 24 * 60 * 60 * 1000;
/** A text after which no "Still open: …" follows: a style change, a note, a recap or "what do you remember", small talk. */
function quietAfter(raw: string, today: IsoDay): boolean {
  if (!raw.trim()) return false;
  const n = normaliseText(raw);
  return readStylePref(raw) !== null || noteRequest(raw) !== null || aboutNotesOrRecap(raw) || recapAsked(raw) || isGreeting(n)
    || parseRules(raw, { today }).intent.type === 'smalltalk';
}

/**
 * Hardening round 3: after a text handled as itself while a set-up question waited, the question is put back as it was and offered again
 * in one line, unless this turn already asked something (one question per message) or opened something new. Showing it again starts its
 * 30 minutes again, so a bare "1" now answers it.
 */
async function setupStill(c: Ctx, sq: Question, held: FlowState | undefined, sentBefore: number, reask: boolean, raw = ''): Promise<void> {
  const { state } = c;
  const q = state.questions.find((x) => x.id === sq.id);
  if (!q || q.status !== 'asked') return;
  const asked = c.sent.slice(sentBefore).some((m) => m.kind === 'question' || asksSomething(m.text));
  // Only a question still live (shown in the last 30 minutes, or its "How much a week…?" open) is offered again: an older one has been
  // moved on from, and the 24-hour release in context.ts retires it.
  const live = recent(q.askedAt, c.now) || (held?.type === 'free_text_answer' && held.questionId === q.id && recent(held.at, c.now));
  // Review fix 2 (finding 6): "Still open: …" under nearly every reply read as a bot. It is offered again after an unrelated reply at
  // most ONCE, then not again for STILL_QUIET_MS (or until they ask: "any questions for me?", openQuestionsAsk), and never straight
  // after a style change, a note, a recap or small talk. The question itself stays open and answerable all along: while it waits
  // quietly its clock is kept running (askedAt), so a bare "1" or "skip" still answers it.
  const quiet = (!!q.stillShownAt && recent(q.stillShownAt, c.now, STILL_QUIET_MS)) || quietAfter(raw, toLocalIsoDay(c.now, timeZoneFor(state.profile)));
  if (state.flow || asked || !live || !reask || quiet) {
    if (!state.flow && held?.type === 'free_text_answer') state.flow = { ...held, at: nowIso(c) };
    if (live && !asked && quiet) { q.askedAt = nowIso(c); q.quietAt = q.askedAt; }
    return;
  }
  q.stillShownAt = nowIso(c);
  const amount = held?.type === 'free_text_answer' && held.questionId === q.id && held.amount === true;
  if (held?.type === 'free_text_answer' && held.questionId === q.id) state.flow = { ...held, at: nowIso(c) };
  await sayLocked(c, 'question', 'question', amount ? interruptCopy.setupAmountStillLine() : interruptCopy.setupStill(q));
  q.askedAt = nowIso(c);
}

/**
 * Hardening C12: route `raw` as its own message with the open item set aside, then put it back. A goal being set up is offered again
 * in one line; a set-up question simply waits (still asked, so the next bare answer reaches it). When the text opened something new,
 * that wins: a goal set aside is let go with one line saying so.
 */
async function routeParked(c: Ctx, raw: string, item: OpenItem, setup?: { q: Question; reask: boolean }): Promise<void> {
  const { state } = c;
  const held = state.flow;
  const goalsBefore = JSON.stringify(state.goals.map((g) => [g.id, g.status, g.weeklyContribution]));
  const sentBefore = c.sent.length;
  state.flow = undefined;
  c.parked = true;
  c.heldFlow = held;
  const letGoLine = held?.type === 'goal' && item.kind === 'goal' ? interruptCopy.goalLetGo(held.draft.name ?? held.proposal?.name) : undefined;
  if (held && letGoLine) c.letGo = { held, line: letGoLine };
  // Merge M4 (MR2b N4, N5, N7): a held yes / no flow (a split, an undo, a menu, the bank question) that this text's reply closes under a newer
  // question says its one line, BEFORE that question (say: letGoLinesFirst); never closed in silence.
  const armed = !!held && held.type !== 'goal' && !setup && !c.splitLetGo;
  if (armed) { c.splitLetGo = held; c.splitLetGoSaid = false; }
  try {
    await route(c, raw);
    // (Merge M3: the question said with the spend, answered after the spend's reply and before the open item is asked again.)
    if (c.alsoAnswer) { const q = c.alsoAnswer; c.alsoAnswer = undefined; await answerRest(c, q, refresh(state, c.now)); }
  } finally { c.parked = false; c.heldFlow = undefined; }
  const letGoSaid = !!c.letGo?.said;
  c.letGo = undefined;
  const dropped = !!c.heldDropped;
  c.heldDropped = undefined;
  if (setup) return setupStill(c, setup.q, dropped ? undefined : held, sentBefore, setup.reask, raw);
  if (armed && !c.splitLetGoSaid) c.splitLetGo = undefined; // (not said: the outcome below decides)
  if (!held || dropped) return;
  const goalsChanged = JSON.stringify(state.goals.map((g) => [g.id, g.status, g.weeklyContribution])) !== goalsBefore;
  if (!state.flow) {
    // Hardening round 4 (item 1): one question per message. When the text's own reply asked something ("Reply yes to forget all of
    // it."), the open item just waits, with its own time kept, so a bare yes next answers that newer question, never this one.
    const asked = c.sent.slice(sentBefore).some((m) => m.kind === 'question' || asksSomething(m.text));
    // Fix round 2 (N1): only a goal being set up waits under the newer question (a bare answer later is the newer question's, 1-since,
    // and the goal is offered again after it). A menu, a "did you mean" or any other yes/no is let go: never kept underneath, so a "1"
    // can never answer it now. One line says so if they answer it anyway (answerOrStray, state.menuClosed).
    if (asked) {
      if (held.type === 'goal') { state.flow = held; return; }
      state.menuClosed = { at: nowIso(c), out: turnMark(state).outbox, menu: held.type === 'clarify' && !held.confirm };
      // (Owner test, 21 Nov 2026: let go under the newer question, but kept: an inline reply to it later picks it back up.)
      if ((c.channel === 'imessage' || c.channel === 'whatsapp') && shelvable(state, held, 'let_go')) c.keptAside = held;
      return;
    }
    // Fix round 1 (review finding 4): any other flow is open again only when it is asked again now, on its own clock; else let go.
    if (held.type !== 'goal') {
      const again = heldStillOpen(state, held, c.now) ? heldQuestionText(state, held) : undefined;
      if (again) { state.flow = held; await say(c, 'question', again); } else if (!(armed && c.splitLetGoSaid)) await say(c, 'reply', keptOrLetGo(c, held));
      return;
    }
    state.flow = { ...held, at: nowIso(c) };
    // A goal was cancelled in between (live 8.2): the proposal's "your week goes from…" is stale, so it is worked out again.
    if (held.awaiting === 'confirm' && held.proposal && goalsChanged) { (state.flow as GoalFlow).proposal = undefined; return advanceGoal(c, refresh(state, c.now)); }
    // Terra fix (20 Nov 2026, T2#11-#21, T4#33-#40): offered again ONCE under other texts; after that it waits quietly for its answer.
    if (held.reminded) return;
    (state.flow as GoalFlow).reminded = true;
    await say(c, 'question', interruptCopy.goalStill(held.awaiting, held.draft.name ?? held.proposal?.name, !!held.proposal && copy.goalTakesWholeWeek(held.proposal)));
    return;
  }
  if (letGoLine && !letGoSaid) await say(c, 'reply', letGoLine);
}

/**
 * Hardening C13: "cancel my holiday goal", "delete my goal", "stop saving for the car". Cancels the named goal (or the only one), says
 * so with the week as the engine now has it, and keeps an undo. A goal being set up (the goal flow) is dropped when it is the one named,
 * or when nothing is named and no goal is running. Several goals and none named: asks which, changes nothing.
 */
async function goalCancelTurn(c: Ctx, raw: string): Promise<boolean> {
  // Polish run (rig D row 13): "change the holiday target to 600" (no way to change a target by text): the way, in one line. Nothing changes.
  const change = parseGoalTargetChange(raw);
  if (change) {
    const match = resolveGoal(c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused'), change.name);
    if (match.kind === 'one') {
      const typed = parseMoney(change.amount) ?? parseBareAmount(change.amount);
      const by = match.goal.targetDate ? formatDayMonth(match.goal.targetDate) : undefined;
      await say(c, 'reply', goalCancelCopy.targetChangeWay({ name: match.goal.name, amount: typed ? money(typed) : change.amount, ...(by ? { by } : {}) }));
      return true;
    }
  }
  // Polish run (rig A row 22): "dont cancel my italy holiday goal" keeps it: nothing changes, and the goal is named back.
  const keep = parseGoalKeep(raw);
  if (keep !== null) {
    const running = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
    if (c.state.goalAsk?.action === 'cancel') c.state.goalAsk = undefined; // ("Cancel your Holiday goal?" is answered: no)
    if (keep === '') { await say(c, 'reply', goalCancelCopy.goalStays()); return true; }
    const match = resolveGoal(running, keep);
    if (match.kind === 'one') { await say(c, 'reply', goalCancelCopy.goalStays(match.goal.name)); return true; }
    if (match.kind === 'many') { await say(c, 'reply', goalCancelCopy.goalStays()); return true; }
  }
  const goalNames = c.state.goals.filter((g) => g.status !== 'done').map((g) => g.name);
  // (Open wordings, 20 Nov 2026: straight after the goals list, "stop the holiday", "get rid of the car" too: asked about first.)
  const ask = parseGoalCancel(raw, goalNames) ?? (goalsListJustSent(c) ? parseGoalCancelAfterList(raw, goalNames) : null);
  if (!ask) return false;
  const { state } = c;
  // Second review (17 Nov 2026, finding 6b): "stop saving for a bit" is a break, never a goal called "a bit": nothing changes, one line.
  if (ask.pauseLike) {
    const open = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
    await say(c, 'reply', goalCancelCopy.savingBreak(open.map((g) => g.name)));
    return true;
  }
  // Owner phone test, 17 Nov 2026: "cancel the first one" straight after Stash listed the goals is that goal, asked about first.
  // Anything else ("cancel the first one" with no list just sent) is not read here.
  if (ask.place !== undefined) {
    if (!goalsListJustSent(c)) return false;
    const listed = state.goals.filter((g) => g.status !== 'pending_confirm').slice(0, 5);
    const goal = ask.place === 'last' ? listed[listed.length - 1] : listed[ask.place - 1];
    if (!goal || (goal.status !== 'active' && goal.status !== 'paused')) return false;
    await askGoal(c, 'confirm', 'cancel', [goal]);
    return true;
  }
  const draft = state.flow?.type === 'goal' ? state.flow : undefined;
  const draftName = draft ? (draft.draft.name ?? draft.proposal?.name) : undefined;
  const open = state.goals.filter((g) => g.status === 'active' || g.status === 'paused' || g.status === 'pending_confirm');
  // Owner phone test, 17 Nov 2026 (brain/goalResolve.ts): the whole name wins ("Holiday" beside "Italy holiday"), then the one goal its
  // distinguishing words fit ("the italy one"); only a truly ambiguous name asks, once, with numbered choices.
  const match = ask.name ? resolveGoal(open, ask.name) : null;
  const named = !ask.name ? open : match!.kind === 'one' ? [match!.goal] : match!.kind === 'many' ? match!.goals : [];
  const draftNamed = !!draft && (!ask.name || (!!draftName && resolveGoal([{ name: draftName } as Goal], ask.name).kind === 'one'));
  // Review fix (17 Nov 2026, finding 1): a text that is not plainly a goal cancel ("cancel holiday", "cancel the italy one") and names
  // none of their running goals is not ours: it goes on to whatever read it before (never "I can't find that goal", never a draft dropped).
  // Second review (17 Nov 2026, findings 1 and 5): a question is never plainly a cancel, and the goals list Stash sent is no licence to
  // cancel either: only the explicit form ("cancel my Car goal", "stop saving for the car") acts at once. "cancel car" after the list,
  // "cancel holiday?" and "can I cancel my gym goal" ask yes/no first.
  const plainly = ask.explicit === true && !ask.question;
  if (!plainly && named.length === 0) return false;
  // Hardening round 4 (rig R3-T1 GOAL-12): "delete my goal" with a running Holiday goal AND a Holiday goal being set up dropped only the
  // draft, said "I've dropped Holiday", and the running goal stayed. A running goal named (or, with no name, the one running) is the one
  // meant; the draft alone is dropped only when no running goal fits.
  if (draft && draftNamed && (open.length === 0 || (ask.name !== undefined && named.length === 0))) return cancelGoalFlow(c);
  if (open.length === 0) { await say(c, 'reply', goalCancelCopy.NO_GOALS); return true; }
  if (ask.name && named.length === 0) { await say(c, 'reply', goalCancelCopy.noSuchGoal(open.map((g) => g.name))); return true; }
  // No name, a running goal and a draft of another name: which one is not known, so nothing changes.
  const sameAsDraft = !!draftName && named.some((g) => { const m = resolveGoal([g], draftName); return m.kind === 'one' && m.how === 'name'; });
  if (!ask.name && draft && draftName && !sameAsDraft) { await say(c, 'reply', goalCancelCopy.whichGoalDraft([...named.map((g) => g.name), draftName], draftName)); return true; }
  if (named.length > 1) { await askGoal(c, 'pick', 'cancel', named); return true; }
  const goal = named[0];
  // Review fix (17 Nov 2026, findings 1 and 2): done at once ONLY when the text is plainly a goal cancel (it says "goal", "stop saving
  // for", or answers the goals list Stash just sent) AND names the goal by its whole name (or names none, with one goal running).
  // Everything else (part of a name, extra words, no "goal", the model's rewrite) asks "Cancel your <goal> goal? Reply yes or no." first.
  const wholeName = !ask.name || (match?.kind === 'one' && match.how === 'name');
  if (c.rewritten || !plainly || !wholeName) { await askGoal(c, 'confirm', 'cancel', [goal]); return true; }
  await cancelGoalNow(c, goal, { named: !!ask.name, draftNamed, sameAsDraft });
  return true;
}

/** Second review (finding 5): how long "the first one" is read against the goals list Stash sent. */
const GOALS_LIST_ANSWER_MS = 5 * 60 * 1000;

/** Stash's LAST message is the goals list, sent within 5 minutes: "the first one" points at it (and is still only asked about). */
/**
 * Open wordings (20 Nov 2026): "remove the holiday", "remove my holiday" (goalCancel.ts parseGoalRemoveThe), read only once no spend of
 * that name was found to remove (the correction step runs first). One running goal of that whole name: "Cancel your Holiday goal? Reply
 * yes or no."; nothing changes without the yes.
 */
async function removeGoalAfterSpend(c: Ctx, raw: string): Promise<boolean> {
  const running = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  const ask = parseGoalRemoveThe(raw, running.map((g) => g.name));
  if (!ask?.name) return false;
  const match = resolveGoal(running, ask.name);
  if (match.kind !== 'one') return false;
  await askGoal(c, 'confirm', 'cancel', [match.goal]);
  return true;
}

function goalsListJustSent(c: Ctx): boolean {
  const last = lastSent(c.state);
  return !!last && recent(last.at, c.now, GOALS_LIST_ANSWER_MS) && last.text.startsWith(copy.GOALS_LIST_HEAD);
}

/** Cancels one goal (undo puts it back), and the draft named with it; says so. */
async function cancelGoalNow(c: Ctx, goal: Goal, o: { named: boolean; draftNamed: boolean; sameAsDraft: boolean } = { named: true, draftNamed: false, sameAsDraft: false }): Promise<void> {
  const { state } = c;
  const draft = state.flow?.type === 'goal' ? state.flow : undefined;
  const draftName = draft ? (draft.draft.name ?? draft.proposal?.name) : undefined;
  state.goals = state.goals.filter((g) => g.id !== goal.id);
  remember(c, { kind: 'goal_cancel', goal: { ...goal } });
  // The draft named with it (or one of the same name, with no name said) goes too, and the reply says so: the reply only claims what
  // is really gone.
  const dropDraft = !!draft && state.flow === draft && o.draftNamed && (o.named || o.sameAsDraft || !draftName);
  if (dropDraft) state.flow = undefined;
  const change = recomputePlan(state, c.now);
  const text = copy.goalUpdate({ kind: 'cancelled', goal, budgetNow: change.snapshot.plan.budget });
  await say(c, 'goal_update', dropDraft ? `${text} ${goalCancelCopy.DRAFT_TOO}` : text);
  // Hardening C12 / live 8.2: another goal was being set up. Its proposal was worked out with the cancelled goal still taking its share,
  // so it is worked out again from the week as it is now ("Your week goes from £1,224…" was stale live) and offered again.
  if (draft && state.flow === draft && !c.parked) {
    if (draft.awaiting === 'confirm') { draft.proposal = undefined; await advanceGoal(c, refresh(state, c.now)); }
    else { draft.at = nowIso(c); await say(c, 'question', interruptCopy.goalStill(draft.awaiting, draft.draft.name)); }
  }
}

/**
 * Owner phone test, 17 Nov 2026: asks which goal (numbered) or for a yes, and keeps the ask for the very next message only
 * (state.goalAsk, read by goalAskTurn). Saved after it is said, with the outbox length then, so a newer message from Stash retires it.
 */
async function askGoal(c: Ctx, kind: 'pick' | 'confirm', action: 'cancel' | 'add', goals: Goal[], amount?: Pence, prefix?: string): Promise<void> {
  const o = { action, ...(amount !== undefined ? { amount } : {}) };
  const shown = kind === 'pick' ? goals.slice(0, goalCancelCopy.whichGoalShown(goals, o)) : goals.slice(0, 1);
  const text = prefix ?? (kind === 'pick' ? goalCancelCopy.whichGoal(goals, o)
    : action === 'cancel' ? goalCancelCopy.cancelAsk(shown[0]) : goalCancelCopy.addAsk(amount ?? 0, shown[0].name));
  await say(c, 'question', text);
  c.state.goalAsk = { kind, action, goalIds: shown.map((g) => g.id), ...(amount !== undefined ? { amount } : {}), at: nowIso(c), mark: turnMark(c.state).outbox };
}

/**
 * The answer to askGoal's question, by the very next message, while that question is still Stash's last message and recent. A pick by
 * number, "the first", a name or a figure acts (the person chose it); "never mind" or a no changes nothing; anything else is not an
 * answer: false, and the text is read as itself (the question is gone either way, so it can never loop).
 */
async function goalAskTurn(c: Ctx, raw: string): Promise<boolean> {
  const ask = c.goalAsk;
  c.goalAsk = undefined;
  if (!ask || !recent(ask.at, c.now)) return false;
  const goals = ask.goalIds.map((id) => c.state.goals.find((g) => g.id === id && (g.status === 'active' || g.status === 'paused' || g.status === 'pending_confirm'))).filter((g): g is Goal => !!g);
  if (turnMark(c.state).outbox !== ask.mark) {
    // Fix round 2 (N3): Stash sent something of its own since asking (a reminder, a nudge), and nothing else happened: a bare answer
    // does not act; the question is asked again, once, and only an answer to that acts. (A text in between retired it: as before.)
    const onlyOwnSince = c.state.turnOut === ask.mark && (c.outAtStart ?? 0) > ask.mark;
    // (Fix round 3, C2: anything the pick below would take, a goal's name or "the first" included, is an answer here too.)
    const every = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
    const wouldTake = bareAnswer(raw) || (ask.kind === 'pick' && readGoalPick(raw, goals, every) !== null);
    if (onlyOwnSince && goals.length > 0 && wouldTake) { await askGoal(c, ask.kind, ask.action, goals, ask.amount); return true; }
    return false;
  }
  if (goals.length === 0) return false;
  // (Review MR5a A6: "1 🤔", "1?", "1 👎" picks nothing: the question is asked again for the number alone.)
  if (numberWithDoubt(raw)) { await say(c, 'reply', askCopy.TAKEN_BACK); await askGoal(c, ask.kind, ask.action, goals, ask.amount); return true; }
  let goal: Goal | undefined;
  if (ask.kind === 'confirm') {
    const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
    // (Merge M6, MR3a finding 10: the one reader. A plain no or a way out keeps the goal; only a plain yes cancels it or adds the money;
    // any other yes or no ("yes 👎", "yes..", "yes can you wait") is asked again, and nothing is changed.)
    const rd = readReply(raw);
    if ((rd.lead === 'decline' && (rd.kind === 'plain' || rd.kind === 'cancel')) || /^(?:never ?mind|nevermind|leave it|keep it)$/.test(t)) { await say(c, 'reply', goalCancelCopy.goalKept(goals[0].name)); return true; }
    if (rd.lead !== null && rd.kind !== 'plain') {
      // (Asked again once; a second not-clear reply in a row lets it go in its line.)
      if ((lastBeforeTurn(c)?.text ?? '').startsWith(askCopy.TAKEN_BACK)) { await say(c, 'reply', goalCancelCopy.goalKept(goals[0].name)); return true; }
      const again = ask.action === 'cancel' ? goalCancelCopy.cancelAsk(goals[0]) : goalCancelCopy.addAsk(ask.amount ?? 0, goals[0].name);
      await askGoal(c, ask.kind, ask.action, goals, ask.amount, `${askCopy.TAKEN_BACK}\n\n${again}`);
      return true;
    }
    if (rd.lead !== 'confirm') return false;
    goal = goals[0];
  } else {
    // (Review fix, finding 6: a name is read against every goal they have, a number only against the list.)
    const every = c.state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
    // (Merge M3, MR1b sweep: "no £30", "no wait it was £15" are no pick by a goal's figure: a reply word with an amount is a correction.)
    const pick = /^(?:no|nah|nope|yes|yeah|yep|ok|okay)\b/.test(normaliseText(raw)) && /\d/.test(raw) ? null : readGoalPick(raw, goals, every);
    // (Merge M3: a way out lets the pick go in its one line; a bare yes picks nothing: the pick is asked again.)
    if (pick === null && wayOutWord(raw)) { await say(c, 'reply', goalCancelCopy.goalKept()); return true; }
    if (pick === null && yesNoOf(normaliseText(raw).replace(/[.!?]+$/, '').trim()) === 'confirm' && plainYesWithFiller(raw.replace(/\?/g, ''))) { await askGoal(c, ask.kind, ask.action, goals, ask.amount); return true; }
    // (Merge M7, MR4a finding 7: a yes or no that is no clear reply, "yes £40 dinner", "yes but it was £40 on dinner", picks nothing and
    // logs nothing: the pick is asked again once with the take-back line, then let go. A joined sure spend of its own is read below.)
    const rd = pick === null ? readReply(raw) : null;
    if (rd && rd.lead !== null && rd.kind !== 'plain' && !(rd.kind === 'rest' && clearRest(c, refresh(c.state, c.now))(rd))) {
      if ((lastBeforeTurn(c)?.text ?? '').startsWith(askCopy.TAKEN_BACK)) { await say(c, 'reply', goalCancelCopy.goalKept()); return true; }
      const o = { action: ask.action, ...(ask.amount !== undefined ? { amount: ask.amount } : {}) };
      await askGoal(c, ask.kind, ask.action, goals, ask.amount, `${askCopy.TAKEN_BACK}\n\n${goalCancelCopy.whichGoal(goals, o)}`);
      return true;
    }
    // (Merge M4, MR2b N6, the owner's decision: a spend is no answer: it is logged, nothing goes into any goal, and the pick is asked again last.)
    if (pick === null && !isSplitTalk(raw) && sureSpend(parseRules(raw, { today: toLocalIsoDay(c.now, timeZoneFor(c.state.profile)) }))) {
      const was = c.parked;
      c.parked = true;
      try { await route(c, raw); } finally { c.parked = was; }
      await askGoal(c, ask.kind, ask.action, goals, ask.amount);
      return true;
    }
    if (pick === null) return false;
    if (pick === 'none') { await say(c, 'reply', goalCancelCopy.goalKept()); return true; }
    if ('outOfRange' in pick) {
      // A number not on the list: one plain line, and the same question stays open for the next message.
      await askGoal(c, 'pick', ask.action, goals, ask.amount, goalCancelCopy.notOnList(pick.outOfRange, goals.length));
      return true;
    }
    goal = pick;
  }
  if (ask.action === 'cancel') { await cancelGoalNow(c, goal); return true; }
  if (ask.amount === undefined) return false;
  await addToGoalNow(c, goal, ask.amount);
  return true;
}

type GoalSeed = { name?: string; target?: Pence; targetDate?: IsoDay; pace?: GoalPaceDraft };
type GoalPaceDraft = NonNullable<Extract<FlowState, { type: 'goal' }>['draft']['pace']>;

async function startGoal(c: Ctx, snap: Snapshot, seed: GoalSeed): Promise<void> {
  c.state.flow = {
    type: 'goal', awaiting: 'name',
    draft: { name: seed.name, target: seed.target, ...(seed.targetDate ? { targetDate: seed.targetDate } : {}), ...(seed.pace ? { pace: seed.pace } : {}) },
    at: nowIso(c),
  };
  await advanceGoal(c, snap);
}

/** Terra round 5 (F3): the day a goal said only as a pace runs to (PACE_DEFAULT_MONTHS, in whole weeks: 13). */
const paceEnd = (today: IsoDay): IsoDay => addDays(today, Math.round((PACE_DEFAULT_MONTHS * 365.25) / 12 / 7) * 7);

/**
 * Terra round 5 (F3): "want to save 25 a week for festival tickets" (a pace, no total, no date) is enough to start: it runs
 * PACE_DEFAULT_MONTHS (the read-back says so), so the total is the pace times that. A pace with a date keeps the total the rules worked
 * out; either way the pace is kept, so "make it 30 a week" changes it.
 */
function paceSeed(raw: string, today: IsoDay, seed: GoalSeed): GoalSeed {
  const pace = goalPaceOf(raw);
  if (!pace) return seed;
  if (seed.target !== undefined) return seed.targetDate ? { ...seed, pace } : seed;
  const date = seed.targetDate ?? paceEnd(today);
  const times = paceTimes(pace.unit, today, date);
  if (times < 1) return seed;
  return { ...seed, target: (pace.each * times) as Pence, targetDate: date, pace: { ...pace, ...(seed.targetDate ? {} : { defaulted: true as const }) } };
}

/** Ask for the next missing piece (name, then amount, then date), or show the plan once there is enough. */
async function advanceGoal(c: Ctx, snap: Snapshot): Promise<void> {
  const flow = c.state.flow as GoalFlow;
  flow.at = nowIso(c); // every goal question is a new question: the flow's clock starts again
  const d = flow.draft;
  const known = { name: d.name, target: d.target };
  if (!d.name) { flow.awaiting = 'name'; return say(c, 'reply', copy.goalAsk('name', known)); }
  if (!d.target) { flow.awaiting = 'target'; return say(c, 'reply', copy.goalAsk('target', known)); }
  if (d.targetDate === undefined) { flow.awaiting = 'date'; return say(c, 'reply', copy.goalAsk('date', known)); }

  const proposal = proposeGoal({
    name: d.name, target: d.target, ...(d.targetDate ? { targetDate: d.targetDate } : {}), today: snap.today,
    incomes: snap.analysis.incomes, obligations: snap.analysis.obligations, goals: c.state.goals, usualWeek: snap.usualWeek,
  });
  // Hardening C2 (MON-7): already saved in full: said, never offered as "Yes, start it".
  if (proposal.target > 0 && proposal.saved >= proposal.target) {
    c.state.flow = undefined;
    return say(c, 'reply', afford.goalAlreadyDone({ name: proposal.name }));
  }
  flow.awaiting = 'confirm';
  flow.proposal = proposal;
  const note = d.pace?.defaulted ? copy.goalPaceNote(d.pace, PACE_DEFAULT_MONTHS) : undefined;
  return say(c, 'goal_confirm', copy.goalConfirm(proposal, { signUp: linkingGoal(c), leftThisWeek: leftWithGoal(c, proposal), daily: goalDaily(c, snap), ...(note ? { note } : {}) }));
}

/**
 * GOAL_PLAN_ENABLED=1 only: the plan read back says a day's amount beside the new weekly one. Not when the money in their current
 * accounts is less than the week has left (engine/balanceCap.ts): a day's share of a week they do not hold is not theirs to spend.
 */
const goalDaily = (c: Ctx, snap: Snapshot): boolean => goalPlanOn() && capByBalance(c.state, snap.day).cap === undefined;

/**
 * Rehearsal fix 4: what would be left of THIS week with the proposed goal on, by the engine itself (the same re-plan activate runs, on a
 * copy of the person's state: nothing of theirs changes). Undefined when it cannot be worked out (the plan then names only the weekly amount).
 */
function leftWithGoal(c: Ctx, proposal: GoalProposal): Pence | undefined {
  try {
    const trial = structuredClone(c.state);
    trial.goals.push(activateGoal(proposal, 'g_trial', nowIso(c)));
    return capByBalance(trial, recomputePlan(trial, c.now).snapshot.day).day.remainingWeek; // (never more than the money in their current accounts)
  } catch { return undefined; }
}

async function goalInput(c: Ctx, raw: string, flow: GoalFlow, snap: Snapshot): Promise<void> {
  const norm = normaliseText(raw);
  if (flow.awaiting === 'name') {
    // "it's for Abu Dhabi", "a trip to Italy": the phrase parser finds the name inside a
    // sentence; a bare reply ("Abu Dhabi") is the name as typed.
    const name = parseGoalPhrase(raw, snap.today).name ?? cleanGoalName(raw);
    // (Terra round 3, S3, L#E1: each re-ask here is the goal's own question, so a "cancel" next is the goal's: c.flowAsked.)
    if (!name) { c.flowAsked = true; return say(c, 'reply', copy.goalAsk('name')); }
    flow.draft.name = name;
  } else if (flow.awaiting === 'target') {
    // Hardening round 5 (rig R4-T1 GOAL-5): "March" at "How much do you want to save?" was handed to the model, which offered "Holiday
    // goal by 1 Mar still needs £400" from the running Holiday goal. A date said first is kept as the date and the amount is asked for
    // again; the target is only ever a figure typed for this goal.
    if (goalDateOnly(raw, snap.today)) {
      const date = parseTargetDate(normaliseText(raw), snap.today);
      if (date) flow.draft.targetDate = date;
      flow.at = nowIso(c);
      c.flowAsked = true;
      return say(c, 'reply', copy.goalAsk('target', { name: flow.draft.name, ...(date ? { by: date } : {}) }));
    }
    const target = parseBareAmount(raw) ?? amountOf(raw);
    if (!target || target > threshold('amount_cap')) { c.flowAsked = true; return say(c, 'reply', afford.goalTargetAgain()); }
    flow.draft.target = target;
  } else if (flow.awaiting === 'date') {
    // Hardening C14 (live 8.3): a way out. "3" (the proposal's Cancel), "cancel", "never mind" leave the goal; a bare number is never
    // read as a date or an amount here.
    if (GOAL_DATE_CANCEL.test(norm)) return void (await cancelGoalFlow(c));
    if (GOAL_NO_DATE.test(norm) || wayOutWord(raw) || dontKnow(raw)) {
      flow.draft.targetDate = null;
    } else {
      const asSpan = /^(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:day|week|month|year)s?$/.test(norm);
      const date = parseTargetDate(asSpan ? `in ${norm}` : raw, snap.today);
      if (!date) { c.flowAsked = true; return say(c, 'reply', afford.goalDateAgain()); }
      flow.draft.targetDate = date;
    }
  }
  return advanceGoal(c, snap);
}

/**
 * A goal named while linking (the first chat): the budget message that follows says what the goal does to the week (and the goal's own
 * line), so its own "Done, it's on" text would be a third message in a row. Only then is it left out (brain/linking.ts continueAfterGoal).
 */
const linkingGoal = (c: Ctx): boolean => c.state.onboarding?.step === 'goal_flow';

async function cancelGoalFlow(c: Ctx): Promise<boolean> {
  const name = c.state.flow?.type === 'goal' ? c.state.flow.draft.name : undefined;
  c.state.flow = undefined;
  if (linkingGoal(c)) return true;
  // Hardening round 4 (rig R3-T1 GOAL-12): a draft with the name of a running goal is never reported as that goal dropped.
  const running = name ? c.state.goals.find((g) => (g.status === 'active' || g.status === 'paused') && g.name.toLowerCase() === name.toLowerCase()) : undefined;
  if (running) await say(c, 'goal_update', goalCancelCopy.draftDropped(running.name));
  else await say(c, 'goal_update', copy.goalUpdate({ kind: 'cancelled', ...(name ? { goal: { name } as Goal } : {}) }));
  return true;
}

async function confirmGoal(c: Ctx, snap: Snapshot, choice: 'start' | 'smaller' | 'cancel'): Promise<boolean> {
  const { state } = c;
  const flow = state.flow as GoalFlow;
  const proposal = flow.proposal;
  if (choice === 'cancel' || !proposal) return cancelGoalFlow(c);

  if (choice === 'start') {
    // Hardening C2 (MON-8): a goal that would take the whole week is not started by a yes; the proposal is shown again.
    // (Intent push, 20 Nov 2026: the yes is answered in one line that says why and what to reply, never the same proposal again.)
    if (copy.goalTakesWholeWeek(proposal) && !linkingGoal(c)) { flow.at = nowIso(c); await say(c, 'goal_confirm', copy.goalWholeWeekYes(proposal, { leftThisWeek: leftWithGoal(c, proposal), daily: goalDaily(c, snap) })); return true; }
    await activate(c, proposal);
    return true;
  }
  // 'Make it smaller' / 'Use a later date'
  if (proposal.tooTight && proposal.laterDate) {
    const later = proposeGoal({
      name: proposal.name, target: proposal.target, saved: proposal.saved, targetDate: proposal.laterDate, today: snap.today,
      incomes: snap.analysis.incomes, obligations: snap.analysis.obligations, goals: state.goals, usualWeek: snap.usualWeek,
    });
    await activate(c, later);
    return true;
  }
  flow.draft.target = undefined;
  flow.proposal = undefined;
  flow.awaiting = 'target';
  await say(c, 'reply', copy.goalAsk('target'));
  return true;
}

async function activate(c: Ctx, proposal: GoalProposal): Promise<void> {
  const { state } = c;
  // Hardening C2 (MON-7): the target is already saved, so there is nothing to start (and no weekly amount to take).
  if (proposal.target > 0 && proposal.saved >= proposal.target) {
    state.flow = undefined;
    return say(c, 'reply', afford.goalAlreadyDone({ name: proposal.name }));
  }
  const goal = activateGoal(proposal, `g_${c.now.getTime().toString(36)}_${state.goals.length}`, nowIso(c));
  state.goals.push(goal);
  state.flow = undefined;
  remember(c, { kind: 'goal_new', goalId: goal.id, goalName: goal.name });
  const change = recomputePlan(state, c.now);
  // (GOAL_PLAN_ENABLED=1 only: and when the money goes in and where they will see it, copy/goalPlan.ts STARTED_NEXT.)
  if (!linkingGoal(c)) await say(c, 'goal_update', `${copy.goalUpdate({ kind: 'started', goal, budgetNow: change.snapshot.plan.budget, leftThisWeek: capByBalance(state, change.snapshot.day).day.remainingWeek })}${goalPlanOn() ? `\n${goalPlanCopy.STARTED_NEXT}` : ''}`);
}

async function addMoneyToGoal(c: Ctx, goalName: string | undefined, amount: Pence): Promise<void> {
  const { state } = c;
  const open = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  if (open.length === 0) {
    const done = state.goals.find((g) => g.status === 'done' && (!goalName || resolveGoal([g], goalName).kind === 'one'));
    return say(c, 'reply', done ? afford.goalAlreadyDone({ name: done.name }) : afford.noGoalYet());
  }
  // Owner phone test, 17 Nov 2026 (brain/goalResolve.ts): "put £20 into holiday" is Holiday, never Italy holiday; a name that fits
  // several (or none named, with several running) asks once, numbered; a loose fit ("italy trip") or a rewrite is asked about first.
  const match = resolveGoal(open, goalName);
  if (match.kind === 'none') return say(c, 'reply', afford.goalNotFound({ names: open.map((g) => g.name) }));
  if (match.kind === 'many') return askGoal(c, 'pick', 'add', match.goals, amount);
  // (Review fix: only the whole name adds at once; part of a name, or more words than it, is asked about: "holiday" beside Italy holiday + Car.)
  if (c.rewritten || match.how !== 'name') return askGoal(c, 'confirm', 'add', [match.goal], amount);
  return addToGoalNow(c, match.goal, amount);
}

/** Puts money into one goal (undo takes it back out) and says so. */
async function addToGoalNow(c: Ctx, goal: Goal, amount: Pence): Promise<void> {
  const { state } = c;
  const updated = addToGoal(goal, amount);
  state.goals = state.goals.map((g) => (g.id === goal.id ? updated : g));
  remember(c, { kind: 'goal_add', goalId: goal.id, goalName: goal.name, amount, wasStatus: goal.status });
  if (updated.status === 'done') {
    const change = recomputePlan(state, c.now);
    return say(c, 'goal_update', copy.goalUpdate({ kind: 'done', goal: updated, budgetNow: change.snapshot.plan.budget }));
  }
  return say(c, 'goal_update', copy.goalUpdate({ kind: 'added', goal: updated, amount }));
}

function nameMatches(g: Goal, wanted: string): boolean {
  const a = g.name.toLowerCase();
  const b = wanted.toLowerCase();
  return a === b || a.includes(b) || b.includes(a);
}

async function moveLeftover(c: Ctx, amount: Pence, goalId: string): Promise<void> {
  const { state } = c;
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return say(c, 'reply', copy.leftoverKept({ amount }));
  // Merge M3 (MR1b F2): only what the goal still needs moves (the goal may have filled since the offer); the reply says the true amount.
  amount = Math.min(amount, Math.max(0, goal.target - goal.saved)) as Pence;
  if (amount <= 0) return say(c, 'reply', copy.leftoverGoalFull(goal.name));
  const updated = addToGoal(goal, amount);
  state.goals = state.goals.map((g) => (g.id === goal.id ? updated : g));
  remember(c, { kind: 'goal_add', goalId: goal.id, goalName: goal.name, amount, wasStatus: goal.status });
  if (updated.status === 'done') {
    const change = recomputePlan(state, c.now);
    // (Merge M3, MR1b F2: the true amount moved, then the true total.)
    return say(c, 'goal_update', `${copy.leftoverMoved({ amount, goal: updated })} ${copy.goalUpdate({ kind: 'done', goal: updated, budgetNow: change.snapshot.plan.budget })}`);
  }
  return say(c, 'reply', copy.leftoverMoved({ amount, goal: updated }));
}

// ---------------------------------------------------------------------------
// Cash spends
// ---------------------------------------------------------------------------

type SamePaymentFlow = Extract<FlowState, { type: 'same_payment' }>;

/** The answer to "Is that the £12 Pret from the bank?": yes keeps one payment, no keeps both; either way it is not asked again. */
async function resolveSamePayment(c: Ctx, flow: SamePaymentFlow, yes: boolean): Promise<void> {
  const { state } = c;
  state.flow = undefined;
  const bank = state.txns.find((t) => t.id === flow.bankId);
  const cash = state.txns.find((t) => t.id === flow.cashId);
  if (!bank || !cash) return say(c, 'reply', afford.noted());
  bank.cashMatched = true;
  if (yes) state.txns = state.txns.filter((t) => t.id !== flow.cashId);
  // The figure the question held back, as it stands after the answer (yes counts the payment once, no keeps both).
  const after = refresh(state, c.now);
  const figure = copy.spendFigure({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) });
  await say(c, 'reply', `${yes ? samePaymentYes() : samePaymentNo()} ${figure}`);
  overSaid(state, after);
}

/** A reply that carried the over-budget line counts as today's over alert (and the week's, when it said the week is over). */
function overSaid(state: UserState, after: Snapshot): void {
  // spendFigure says the week is over whenever it is, so that counts as the week's alert even when today is not over (a spend dated
  // yesterday that takes the week over, DATED_SPEND). For a spend today, over the week always means over today too, as before.
  if (after.day.overWeek) state.flags.overWeekAlertWeek = after.plan.weekStart;
  if (!after.day.overToday) return;
  state.flags.overAlertDay = after.today;
}

/**
 * The question goes stale: when the user's local day ends, or when a newer question has been asked since (a "yes" must answer that one,
 * not this). Nothing is merged either way.
 */
function expireSamePayment(c: Ctx, today: IsoDay): void {
  const flow = c.state.flow;
  if (flow?.type !== 'same_payment') return;
  if (flow.day !== today || c.state.questions.some((q) => q.status === 'asked' && (q.askedAt ?? '') >= flow.at)) c.state.flow = undefined;
}

/** 'PRET A MANGER 4821' -> 'Pret A Manger' for a sentence: capitals and card numbers are the bank's, not how a person says it. */
function sentenceCase(raw: string): string {
  const w = raw.toLowerCase().replace(/[^a-z' &-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return w.replace(/\b[a-z]/g, (ch) => ch.toUpperCase()) || 'payment';
}

/**
 * DATED_SPEND (task 8.6 follow-up): may a spend the person dated ("yesterday") go on that day? Only a day of this budget week that Stash
 * counts: not before the week's first counted day (the week start, or the join day), not on or before the last Sunday review, never after
 * today. The same rule as moving a spend's day ("that was yesterday").
 */
function datedSpendAllowed(c: Ctx, day: IsoDay, snap: Snapshot): boolean {
  const reviewed = lastReviewDay(c);
  return day >= snap.plan.countFrom && day >= snap.plan.weekStart && day <= snap.today && !(reviewed !== undefined && day <= reviewed);
}

/** A run of 6 or more digits, with at most one space, dot or hyphen between two: a sort code, an account number, a NUBAN. */
const DETAIL_DIGITS = /\d(?:[ .-]?\d){5,}/g;

/**
 * SPEND_LABEL_PRIVACY (run 7 tester, defect 4): a logged spend's label never keeps bank details, in any flag state. When the message
 * held a sort code with an account number, or a NUBAN (prompt.ts hasBankDetails), the label is only the spend words after "on" at
 * its end ("…87654321 and I spent £4 on coffee" -> 'coffee'), else none (the plain cash spend): the account name typed beside the
 * numbers is never kept, shown or said back. Any other label loses runs of 6 or more digits. The amount is untouched (money out is
 * still counted).
 */
/**
 * Terra round 4 (H2): an earlier "Log £20 on brother? Reply yes or no." (in Stash's last few messages) whose thing is `said` and that was
 * never logged (no yes followed it): its amount and thing, or null.
 */
function unloggedAsk(c: Ctx, said: string): { amount: string; label: string } | null {
  const words = labelWords(said).filter((w) => !/^(?:one|spend|entry|thing)$/.test(w));
  if (words.length === 0) return null;
  for (const m of [...c.state.outbox].slice(-8).reverse()) {
    const ask = /^Log (£[\d,]+(?:\.\d{2})?) on (.+)\? Reply yes or no\.$/.exec(m.text.trim().split('\n').pop() ?? '');
    if (!ask) continue;
    const own = labelWords(ask[2]);
    if (!words.every((w) => own.some((x) => sameWord(x, w)))) continue;
    const pence = parseMoney(ask[1]);
    const logged = (c.state.undo ?? []).some((u) => u.at >= m.at && !u.undone && u.change.kind === 'spend' && -u.change.txn.amount === pence);
    return logged ? null : { amount: ask[1], label: ask[2] };
  }
  return null;
}

function spendLabel(label: string | undefined, raw: string): string | undefined {
  const l = label?.trim();
  if (!l) return undefined;
  if (hasBankDetails(raw) || hasBankDetails(l)) {
    const on = raw.toLowerCase().trim().replace(/[.!?]+$/, '').match(/\bon ((?:an? |the |some |my )?[a-z][a-z' ]{0,28})$/)?.[1]?.trim();
    return on?.replace(/^(?:an?|the|some|my) /, '') || undefined;
  }
  DETAIL_DIGITS.lastIndex = 0;
  if (!DETAIL_DIGITS.test(l)) return l;
  return l.replace(DETAIL_DIGITS, ' ').replace(/(?:^|\s)[-.]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() || undefined;
}

/**
 * Open item A3 (PHOTO_SPLIT_ENABLED=1): a receipt with "spent £4 on coffee" beside it. The £4 is logged as the words alone would log it,
 * and the receipt's answer goes after it in the same message: "Got it, £4 on coffee. £28 left for today. Also got your Tesco receipt, 3
 * items. Add this £15.20 to today's spending?". Only one plain spend sentence of that amount; anything else is false (the one line, as before).
 */
async function logCaptionSpend(c: Ctx, raw: string, today: IsoDay, amount: Pence, reply: { kind: OutboundKind; text: string }): Promise<boolean> {
  const rr = parseRules(raw, { today });
  // Live recheck R2 (16 Nov): "can I afford a £60 jacket?" beside a receipt was logged as a £60 spend (the rules offered a spend only as
  // an alternative). Only a plain spend sentence is logged: the rules' FIRST reading, no question mark, no afford question.
  const i = rr.intent;
  if (rr.notSpend || i.type !== 'log_spend' || i.amount !== amount || /\?\s*$/.test(raw.trim()) || /\bafford\b/i.test(raw)) return false;
  const also = /^Got your /.test(reply.text) ? `Also got your ${reply.text.slice('Got your '.length)}` : reply.text;
  await logSpend(c, { amount, ...(i.label ? { label: i.label } : {}), ...(i.category ? { category: i.category } : {}), ...(i.day ? { day: i.day } : {}) }, raw, {
    noQuestion: true, brief: true, tail: () => ({ text: also, asks: reply.kind === 'question' }),
  });
  return true;
}

/**
 * Open item B3: a cash log's id, never one already in use. The time and list length repeat when the clock stands still and a log was
 * removed between two logs (tests, or a stopped clock), so a counter is added until the id is free.
 */
export function cashId(state: Pick<UserState, 'txns' | 'undo'>, now: Date): string {
  const base = `cash_${now.getTime().toString(36)}_${state.txns.length}`;
  const used = new Set([...state.txns.map((t) => t.id), ...(state.undo ?? []).flatMap((u) => ('txn' in u.change && u.change.txn ? [u.change.txn.id] : []))]);
  if (!used.has(base)) return base;
  let k = 1;
  while (used.has(`${base}_${k}`)) k += 1;
  return `${base}_${k}`;
}

const SAVED_TO_GOAL = /^(?:i\s+)?(?:just\s+|have\s+|'ve\s+)?saved\s+([£₦$€]?\d[\d,]*(?:\.\d{1,2})?)\s+(?:to|in|into)\s+(.+)$/;
const SAVE_TO_GOAL = /^(?:i\s+)?(?:just\s+|have\s+|'ve\s+)?(?:saved|save)\s+([£₦$€]?\d[\d,]*(?:\.\d{1,2})?)\s+(?:to|in|into)\s+(.+)$/;
/**
 * Fix round 5 (M6): "saved £20 to holiday", "saved £50 into my bike goal": a top-up, as "add £20 to holiday", but only when the words after
 * "to / in / into" name a goal of theirs (exactly, or near enough that the top-up asks). Else null: "saved £20 in the sale",
 * "saved £20 to my mum" are no top-up.
 */
function savedToGoal(raw: string, state: UserState, saveToo = false): string | null {
  // (Alone, only "saved": "save £400 for a holiday" starts a goal. Next to a spend, "save £30 to holiday" was a top-up already, fix round 4.)
  const m = normaliseText(raw).replace(/[.!]+$/, '').trim().match(saveToo ? SAVE_TO_GOAL : SAVED_TO_GOAL);
  if (!m || figures(m[2]) > 0) return null;
  const goals = state.goals.filter((g) => g.status === 'active');
  return goals.length && resolveGoal(goals, m[2]).kind !== 'none' ? `add ${m[1]} to ${m[2]}` : null;
}

/** Fix round 4 (item 10): one part of a text that is plainly one spend made today, as the rules alone read it; else null. */
function sureSpendPart(p: string, snap: Snapshot): Extract<Intent, { type: 'log_spend' }> | null {
  if (figures(p) !== 1 || /\?/.test(p)) return null;
  const r = parseRules(p, { today: snap.today });
  const ok = r.intent.type === 'log_spend' && r.confidence >= RULES_SURE && !r.alternatives?.length && !r.notSpend && !r.unsure
    && (r.intent.day === undefined || r.intent.day === snap.today) && spendVerdict(p) === null;
  return ok ? (r.intent as Extract<Intent, { type: 'log_spend' }>) : null;
}

/** Fix round 4 (item 10): a part that surely puts money into a goal ("add £30 to holiday", "saved £20 to holiday"), as the text to answer. */
function sureTopUpPart(p: string, snap: Snapshot, state: UserState): string | null {
  if (figures(p) !== 1 || /\?/.test(p)) return null;
  // (Fix round 5, M6/L1: "saved £X" is a top-up only when it names a goal of theirs, exactly as when said alone; "saved £20 in the sale" is not.)
  const saved = /^(?:i\s+)?(?:also\s+)?(?:saved|save)\s+(?=[£₦$€]?\d)/i.test(p.trim());
  const text = saved ? savedToGoal(p.replace(/^(?:i\s+)?also\s+/i, ''), state, true) : p;
  if (!text) return null;
  const r = parseRules(text, { today: snap.today });
  return r.intent.type === 'goal_add_money' && r.confidence >= RULES_SURE && !!r.intent.goalName ? text : null;
}

/** Fix round 5 (H3): "add £30 to holiday?": a top-up said as a question (never acted on as one: it is answered as it would be alone). */
function topUpQuestion(p: string, snap: Snapshot, state: UserState): boolean {
  return /\?\s*$/.test(p) && sureTopUpPart(p.replace(/\?+\s*$/, ''), snap, state) !== null;
}

/**
 * Fix round 5 (H3): with a question open, "spent £12 on lunch, how much is left today?", "spent £8 on lunch and add £30 to holiday": the
 * sure spend part is routed as the whole message would be if it were only that (route), and its reply ends with one line asking for the
 * rest on its own. Nothing else is read from the text. False when the text is not a sure spend plus a question or a top-up.
 */
async function spendsWithOpenItem(c: Ctx, raw: string, snap: Snapshot, held: ReturnType<typeof openAskOf>): Promise<boolean> {
  // (Merge M4, MR2b N11: the "did you mean" menu and the bank-duplicate question too, as at the other kinds: both spends logged, never a
  // one-pick menu, and the item asked again last or let go in its line.)
  const flowType = c.state.flow?.type;
  const open1 = held ?? (flowType === 'clarify' || flowType === 'same_payment' ? { item: { kind: 'flow' } as OpenItem, key: `flow:${flowType}`, own: true } : null);
  if (!open1 || figures(raw) < 2) return false;
  const body = raw.replace(/^\s*(?:ok|okay|yes|yeah|yep|sure|no|nah|nope)\b[\s,.!-]*/i, '').trim();
  let text: string | null = null;
  const parts = spendParts(body);
  if (parts && parts.every((p) => {
    const r = parseRules(p, { today: snap.today });
    return r.intent.type === 'log_spend' && r.confidence >= RULES_SURE && !r.alternatives?.length && !r.notSpend && !r.unsure
      && (r.intent.day === undefined || r.intent.day === snap.today) && spendVerdict(p) === null && !!(spendLabel(r.intent.label, p) ?? partThing(p));
  })) text = body;
  // (Review MR3b finding 2: at the bank-duplicate question, "Is that the £12 Pret from your bank?", a part that says the asked spend
  // again, "ok £12 lunch and £3 bus", IS that spend: it is never logged a second time. Only the other parts are logged.)
  if (text && parts && flowType === 'same_payment') {
    const flow = c.state.flow as Extract<FlowState, { type: 'same_payment' }>;
    const cash = c.state.txns.find((x) => x.id === flow.cashId);
    const same = (p: string): boolean => {
      const r = parseRules(p, { today: snap.today });
      if (!cash || r.intent.type !== 'log_spend' || r.intent.amount !== Math.abs(cash.amount)) return false;
      const label = (spendLabel(r.intent.label, p) ?? partThing(p) ?? '').toLowerCase().trim();
      const was = String(cash.description ?? '').toLowerCase().trim();
      return !!label && (label === was || was.includes(label) || label.includes(was));
    };
    const rest = parts.filter((p) => !same(p));
    if (rest.length === 0) return false;
    if (rest.length < parts.length) text = rest.join(' and ');
  }
  if (!text) { const f = focusSpend(body); if (f && figures(f) === 1 && figures(body) >= 2) text = f; }
  if (!text) return false;
  const was = c.allowTwo;
  c.allowTwo = true;
  try { await routeParked(c, text, open1.item, open1.ask?.kind === 'setup' ? { q: open1.ask.q, reask: true } : undefined); } finally { c.allowTwo = was; }
  return true;
}

async function spendWithOpenQuestion(c: Ctx, raw: string, snap: Snapshot, open1: ReturnType<typeof openAskOf>): Promise<boolean> {
  if (figures(raw) < 1 || figures(raw) > 2) return false;
  for (const { left, right } of cutsOf(raw)) {
    const pairs: [string, string, 'question' | 'topup'][] = [];
    if (/\?\s*$/.test(right) && (figures(right) === 0 || topUpQuestion(right, snap, c.state))) pairs.push([left, right, 'question']);
    if (sureTopUpPart(right, snap, c.state)) pairs.push([left, right, 'topup']);
    if (sureTopUpPart(left, snap, c.state)) pairs.push([right, left, 'topup']);
    for (const [sp, other, rest] of pairs) {
      if (!sureSpendPart(sp, snap)) continue;
      // Merge M3 (MR1b sweep, principle 4): a question of their money with no figure in it ("how much is left this week?") is answered
      // after the spend's reply, as its own message; the open item is still asked again last. A top-up, which would act, still gets the
      // one line asking for it on its own.
      const ask = rest === 'question' && figures(other) === 0 && !topUpQuestion(other, snap, c.state);
      if (ask) c.alsoAnswer = other.trim();
      else c.tailNote = rest === 'question' ? copy.askAgainAlone() : copy.topUpAgainAlone();
      // (Set aside and asked again last, exactly as for a text of its own while a question is open: routeParked.)
      try {
        if (open1) await routeParked(c, sp.trim(), open1.item, open1.ask?.kind === 'setup' ? { q: open1.ask.q, reask: true } : undefined);
        else { await route(c, sp.trim()); if (c.alsoAnswer) { const q = c.alsoAnswer; c.alsoAnswer = undefined; await answerRest(c, q, refresh(c.state, c.now)); } }
      } finally { c.tailNote = undefined; c.alsoAnswer = undefined; }
      return true;
    }
  }
  return false;
}

/**
 * Fix round 4 (item 10): "spent £12 on lunch, how much is left today?", "bought trainers for £65 - can I afford a meal out too?": the spend
 * is logged with its usual reply, then the question is answered as its own message. "put £50 in my holiday pot and spent £8 on lunch",
 * "bought a £15 shirt, also add £30 to holiday": the spend is logged, then the top-up is read as its own message (it names the goal, and
 * it gets the usual "which goal?" or confirmation when the goal is not certain). Anything less certain is read as before.
 */
async function spendPlusTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  if (figures(raw) < 1 || figures(raw) > 2) return false;
  const log = async (intent: Extract<Intent, { type: 'log_spend' }>, part: string): Promise<void> => {
    const label = spendLabel(intent.label, part) ?? partThing(part);
    await logSpend(c, { amount: intent.amount, ...(label ? { label } : {}), ...(intent.category ? { category: intent.category } : {}) }, part);
  };
  for (const { left, right } of cutsOf(raw)) {
    // (a) a spend, then a question about their money.
    // (Fix round 5, H3: "spent £8 on lunch, add £30 to holiday?": a top-up asked as a question is a question here, answered as alone.)
    if (/\?\s*$/.test(right) && (figures(right) === 0 || topUpQuestion(right, snap, c.state))) {
      const spend = sureSpendPart(left, snap);
      if (spend) {
        await log(spend, left);
        if (!c.state.flow) {
          // ("am I still on track?" is read by the rules as a week question only as an alternative: with the spend just said, that is it.)
          const q = parseRules(right, { today: snap.today });
          const alt = q.intent.type === 'unknown' && q.alternatives?.length === 1 && ['week_status', 'spend_today'].includes(q.alternatives[0].type) ? q.alternatives[0] : undefined;
          await dispatch(c, right, alt ? { intent: alt, confidence: RULES_SURE, source: 'rules' } : q, refresh(c.state, c.now));
        }
        return true;
      }
    }
    // (b) a spend and a goal top-up, in either order.
    for (const [sp, tu] of [[left, right], [right, left]] as const) {
      const spend = sureSpendPart(sp, snap);
      const topUp = spend ? sureTopUpPart(tu, snap, c.state) : null;
      if (spend && topUp) {
        await log(spend, sp);
        if (!c.state.flow) {
          const r = parseRules(topUp, { today: snap.today });
          await dispatch(c, topUp, r, refresh(c.state, c.now));
        }
        return true;
      }
      // Fix round 5 (L1): "spent £40 on shoes and saved £20 in the sale": the "saved" part names no goal, so it is no top-up and no
      // spend. Only the spend is logged, with its usual reply; nothing else is said or moved.
      if (spend && figures(tu) === 1 && !/\?/.test(tu) && /^(?:i\s+)?(?:also\s+)?saved\s+[£₦$€]?\d/i.test(normaliseText(tu))) {
        await log(spend, sp);
        return true;
      }
    }
  }
  return false;
}

/**
 * Fix round 3 (item 10): "spent £12 on lunch and £5 on coffee": both logged, when the rules are sure of each part (spendFocus.ts).
 * Fix round 4 (H-3, item 10): two or three parts, each plainly a spend of its own; anything else is read as today (the menu).
 * Fix round 4 (M-2): with a bank linked, a part that looks like a payment the bank already has is asked about, one spend at a time: the
 * other parts are logged and said first in the same message, then that one with the usual "Is that the £12 Pret…?" question.
 */
async function twoSpendsTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const parts = spendParts(raw);
  if (!parts) return false;
  const read = parts.map((p) => ({ p, r: parseRules(p, { today: snap.today }) }));
  const sure = read.every(({ p, r }) => r.intent.type === 'log_spend' && r.confidence >= RULES_SURE && !r.alternatives?.length && !r.notSpend && !r.unsure
    && (r.intent.day === undefined || r.intent.day === snap.today) && spendVerdict(p) === null && !!(spendLabel(r.intent.label, p) ?? partThing(p)));
  if (!sure) return false;
  const { state, deps } = c;
  const today = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  const made = read.map(({ p, r }) => {
    const intent = r.intent as Extract<Intent, { type: 'log_spend' }>;
    const label = spendLabel(intent.label, p) ?? partThing(p);
    return { intent, label, txn: { id: '', date: today, amount: -Math.abs(intent.amount), description: (label ?? 'cash spend').toUpperCase(), type: 'cash_manual', category: intent.category ?? guessCategory(label) } as Txn };
  });
  // (M-2) The bank's own payments today, as one spend's log checks them (logSpend): a part that looks like one is asked about.
  const bankTxns = state.bank && !askedQuestion(state) ? state.txns.filter((t) => !t.id.startsWith('cash_')) : [];
  const looks = made.filter((m) => bankTxns.length > 0 && !!(lookalikeFor(m.txn, bankTxns) ?? nearLookalikeFor(m.txn, bankTxns)));
  if (looks.length > 1) return false; // (two parts like bank payments: read as today, never two questions at once)
  const plain = made.filter((m) => !looks.includes(m));
  const txns: Txn[] = [];
  const shown: string[] = [];
  for (const m of plain) {
    const txn: Txn = { ...m.txn, id: cashId(state, c.now) };
    state.txns.push(txn); // (for the next id only: afterNewTxns adds them, as for one spend)
    txns.push(txn);
    shown.push(`${formatExact(m.intent.amount)}${m.label ? ` ${m.label}` : ''}`);
  }
  state.txns = state.txns.filter((t) => !txns.includes(t));
  await afterNewTxns(deps, c.userId, txns, { source: 'cash' });
  remember(c, txns.length === 1 ? { kind: 'spend', txn: { ...txns[0] }, ...(plain[0].label ? { shown: plain[0].label } : {}) } : { kind: 'spends', txns: txns.map((t) => ({ ...t })), shown });
  if (looks.length === 1) {
    const m = looks[0];
    const rec = (state.undo ?? [])[(state.undo ?? []).length - 1];
    if (rec) rec.withNext = true; // (the spend about to be logged with its bank question is the same change: fix round 5, M1)
    c.leadNote = copy.spendsLogged(shown);
    await logSpend(c, { amount: m.intent.amount, ...(m.label ? { label: m.label } : {}), ...(m.intent.category ? { category: m.intent.category } : {}) }, read[made.indexOf(m)].p);
    return true;
  }
  const after = refresh(state, c.now);
  await say(c, 'reply', `${copy.spendsLogged(shown)} ${copy.spendFigure({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) })}`);
  overSaid(state, after);
  return true;
}

/** Fix round 3 (item 10): an emoji standing for the thing bought, when the text is only that emoji and an amount ("☕️ £3.20"). */
const EMOJI_THING: Record<string, string> = { '☕': 'coffee', '🍕': 'pizza', '🍔': 'burger', '🍟': 'chips', '🍺': 'beer', '🍻': 'drinks', '🍷': 'wine', '🍸': 'cocktail',
  '🚕': 'taxi', '🚖': 'taxi', '⛽': 'petrol', '🛒': 'groceries', '🍣': 'sushi', '🎬': 'cinema', '💇': 'haircut', '🚌': 'bus', '🚆': 'train', '🥪': 'sandwich',
  '🌯': 'wrap', '🍦': 'ice cream', '🍰': 'cake', '🧋': 'bubble tea', '🥐': 'pastry', '💐': 'flowers', '🎟': 'tickets', '🎫': 'tickets' };
function emojiThing(raw: string): string {
  const rest = raw.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ');
  if (/\p{L}/u.test(rest.replace(/\b(?:quid|pounds?|p)\b/gi, '')) || !/\d/.test(rest)) return raw;
  const found = [...raw].map((ch) => EMOJI_THING[ch]).filter(Boolean);
  return found.length === 1 ? `${found[0]} ${rest.trim()}` : raw;
}

async function logSpend(
  c: Ctx, intent: { amount: Pence; label?: string; category?: Category; day?: IsoDay }, raw = '',
  /** Task 10.3: the amount is shown exactly ('£15.20', not '£15') in the reply, as the receipt question showed it. */
  o: {
    exact?: boolean;
    /**
     * Task 11.1: a line to put in this reply (the "Split saved" line), made once the reply's shape is known: `asking` is true when the
     * reply holds the same-payment question (the line then goes before it, and must not ask). `asks`: the line is the reply's question.
     */
    tail?: (asking: boolean) => { text: string; asks: boolean; /** polish run: on its own paragraph (a saved split) */ para?: boolean };
    /** Task 11.1: the person just said this spend is not that payment ("Is this the £60 Dishoom payment…?" "no"): not asked about it again. */
    notSameAs?: string;
    /** A split's bill (owner, 15 Nov 2026): a direct debit or standing order is never asked about as the same payment. */
    skipBills?: boolean;
    /**
     * Run 7 tester, defect 3: the log raises no question of its own in this turn (afterNewTxns `silent`: for a cash log that only
     * holds back step 3, "I spotted something new…"). A split's yes sets it: that reply already holds the split's own question.
     */
    noQuestion?: boolean;
    /** Live recheck K3: only "Got it, £4 on coffee." before the tail (the figure is left for the next answer). */
    brief?: boolean;
  } = {},
): Promise<void> {
  const { state, deps } = c;
  // Hardening C1: what they typed is said back to the penny ("£12.50 on lunch", never "£13"). The left figures keep their rounding.
  const shown$ = (text: string): string => (o.exact !== false ? text.replace(`Got it, ${formatMoney(intent.amount)}`, `Got it, ${formatExact(intent.amount)}`) : text);
  const label = spendLabel(intent.label, raw);
  const today = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  // A day that is not today and not a counted day of this week: nothing is logged, one line (FAIL-SAFE: never filed under today).
  const dated = intent.day !== undefined && intent.day !== today ? intent.day : undefined;
  // Terra fix (20 Nov 2026, T1#6, #7, #10): a day of the last week that this week's amount does not count (before they joined, or the
  // budget week before, not yet wrapped up by a Sunday review) is logged on that day with one line saying this week's figures stay as they
  // are. A day in a reviewed week, a future day, or one over a week ago: nothing logged, one line. FAIL-SAFE: never filed under today.
  let outsideWeek: 'joined' | 'week' | undefined;
  if (dated !== undefined && !datedSpendAllowed(c, dated, refresh(state, c.now))) {
    const reviewed = lastReviewDay(c);
    if (dated > today || dated < addDays(today, -7)) return say(c, 'reply', copy.notASpend('other_day', { amount: intent.amount }));
    if (reviewed !== undefined && dated <= reviewed) return say(c, 'reply', copy.datedReviewedWeek(intent.amount));
    const snap0 = refresh(state, c.now);
    outsideWeek = dated < snap0.plan.weekStart ? 'week' : 'joined';
  }
  const onDay = (s: string): string => (dated === undefined ? s : s.replace(/\.$/, dated === addDays(today, -1) ? ' yesterday.' : ` on ${formatDayShort(dated)}.`));
  const txn: Txn = {
    id: cashId(state, c.now),
    date: dated ?? today,
    amount: -Math.abs(intent.amount),
    description: (label ?? 'cash spend').toUpperCase(),
    type: 'cash_manual',
    category: intent.category ?? guessCategory(label),
  };
  // Source 'cash': events sends no separate over alert, this reply says it.
  await afterNewTxns(deps, c.userId, [txn], { source: 'cash', ...(o.noQuestion ? { silent: true } : {}) });
  const after = refresh(state, c.now);
  const tomorrow = tomorrowDaily(after.plan, after.day);
  // Echo their own words ('on a haircut', not 'on haircut') when the label ends their message.
  const onPhrase = raw.toLowerCase().trim().replace(/[.!]+$/, '').match(/\bon ((?:an? |the |some |my )?[a-z][a-z' ]{0,28})$/)?.[1]?.trim();
  // (Merge M2, XR4-6: never a reply word echoed in front of the label: "£5 on yes coffee" is "£5 on coffee".)
  const shown = label && onPhrase && onPhrase.endsWith(label.toLowerCase())
    && !/\b(?:yes|yeah|yea|yep|yup|yh|no|nah|nope|ok|okay)\b/.test(onPhrase.slice(0, -label.length)) ? onPhrase : label;
  remember(c, { kind: 'spend', txn: { ...txn }, ...(shown ? { shown } : {}) });
  // A real bank is linked and the same payment is already there: one message, the short acknowledgement and the one question
  // (yes keeps one, no keeps both). Never assumed; until they answer both count.
  const others = state.bank && !state.flow && !askedQuestion(state) ? state.txns.filter((t) => t.id !== txn.id && t.id !== o.notSameAs && !(o.skipBills && (t.type === 'direct_debit' || t.type === 'standing_order'))) : undefined;
  // Hardening C3 (MON-3): a same-day card payment close to the typed amount ("spent 4 on coffee", the £4.20 Pret) is asked about too.
  const same = others ? (lookalikeFor(txn, others) ?? nearLookalikeFor(txn, others)) : undefined;
  if (same) {
    // The figure (and any over-budget line) waits for the answer, which changes it: the yes or no reply says it.
    state.flow = { type: 'same_payment', cashId: txn.id, bankId: same.id, at: nowIso(c), day: after.today };
    const what = sentenceCase(same.counterparty ?? same.description);
    const ask = same.amount === txn.amount
      ? samePaymentAsk({ amount: formatMoney(intent.amount), what })
      : samePaymentNearAsk({ bankAmount: formatExact(-same.amount), what, typed: formatExact(intent.amount), ...(shown ? { label: shown } : {}) });
    const tail = o.tail ? ` ${o.tail(true).text}` : '';
    await say(c, 'question', shown$(`${copy.spendLoggedShort({ amount: intent.amount, ...(shown ? { label: shown } : {}) })}${tail} ${ask}`));
    return;
  }
  // A spend put on yesterday says so ("Got it, £20 on lunch yesterday."); the figure after it is today's, with yesterday's spend counted.
  const logged = copy.spendLoggedShort({ amount: intent.amount, ...(shown ? { label: shown } : {}) });
  const tail = o.tail?.(false);
  if (outsideWeek) {
    await say(c, tail?.asks ? 'question' : 'reply', shown$(`${onDay(logged)} ${copy.datedBeforeWeek({ joined: outsideWeek === 'joined' })}`) + (tail ? `${tail.para ? '\n\n' : ' '}${tail.text}` : ''));
    return;
  }
  // Live recheck K3: a log carrying another answer (o.brief: the receipt's question) says only "Got it, £4 on coffee." before it, so the
  // reply stays short; the day's figure (and any over-budget line, not marked said) comes with the next answer that gives one.
  if (o.brief) {
    await say(c, tail?.asks ? 'question' : 'reply', shown$(onDay(logged)) + (tail ? `${tail.para ? '\n\n' : ' '}${tail.text}` : ''));
    return;
  }
  await say(c, tail?.asks ? 'question' : 'reply', shown$(dated ? `${onDay(logged)} ${copy.spendFigure({ day: after.day, tomorrow })}`
    : copy.spendLogged({ amount: intent.amount, ...(shown ? { label: shown } : {}), day: after.day, tomorrow })) + (tail ? `${tail.para ? '\n\n' : ' '}${tail.text}` : ''));
  overSaid(state, after);
}

// ---------------------------------------------------------------------------
// Undo and correct (task 4.2)
// ---------------------------------------------------------------------------
//
// What Stash changes from a person's own text is kept in `state.undo` (the newest UNDO_KEEP, each UNDO_WINDOW_MS old at most): a logged
// spend, an edit to one, money put into a goal, a goal started, an answer to a question. "undo" puts back the NEWEST one and only that
// one; once it is undone, a second "undo" says so and touches nothing, and only "undo the one before" goes further back.
// FAIL-SAFE (a user's sentence): when it is not certain which item "that" is, NOTHING changes and one short line names the likely one.
// Never more than one item per message. A bank payment is never removed and its amount and day are the bank's (a bank payment may be
// re-categorised or marked as not spending, which only changes how Stash counts it). Nothing before the last Sunday review is touched.
// A new amount comes only from the person's sentence (the existing amount reader); the engine recomputes every other figure.

/** Add the change to what can be undone; the oldest fall off. */
function remember(c: Ctx, change: UndoChange): void {
  const list = c.state.undo ?? (c.state.undo = []);
  // (Fix round 1: an id of its own, so the undo question names exactly this record even when others share its time.)
  const stem = `u_${c.now.getTime().toString(36)}_`;
  const n = 1 + Math.max(0, ...list.map((r) => (r.id?.startsWith(stem) ? Number(r.id.slice(stem.length)) || 0 : 0)));
  list.push({ id: `${stem}${n}`, at: nowIso(c), change });
  c.stamp = true;
  if (list.length > UNDO_KEEP) list.splice(0, list.length - UNDO_KEEP);
}

/** When the last Sunday review went out (it locks everything before it), or undefined when none has. */
function lastReviewAt(state: UserState): number | undefined {
  for (let i = state.outbox.length - 1; i >= 0; i--) {
    if (state.outbox[i].kind === 'weekly_review') {
      const t = Date.parse(state.outbox[i].at);
      return Number.isFinite(t) ? t : undefined;
    }
  }
  return undefined;
}

/** The local day of the last review (items dated on or before it belong to a reviewed week), or undefined. */
function lastReviewDay(c: Ctx): IsoDay | undefined {
  const at = lastReviewAt(c.state);
  return at === undefined ? undefined : toLocalIsoDay(new Date(at), timeZoneFor(c.state.profile));
}

/** Can this change still be undone? 'old': outside the window. 'review': from before the last Sunday review. */
function recordLimit(c: Ctx, rec: UndoRecord): 'ok' | 'old' | 'review' {
  const at = Date.parse(rec.at);
  if (!Number.isFinite(at) || c.now.getTime() - at > UNDO_WINDOW_MS || at > c.now.getTime()) return 'old';
  const review = lastReviewAt(c.state);
  return review !== undefined && at < review ? 'review' : 'ok';
}

/** When a cash log was made, read from its id (`cash_<time in base 36>_<n>`), or undefined when it cannot be read. */
function loggedAt(t: Txn): number | undefined {
  const m = t.id.match(/^cash_([0-9a-z]+)_\d+$/);
  const ms = m ? parseInt(m[1], 36) : NaN;
  return Number.isFinite(ms) && ms > 0 ? ms : undefined;
}

/**
 * A payment the person may correct: money out, not from a reviewed week, and inside the window EXACTLY as undo has it
 * (UNDO_WINDOW_MS): a cash log by the time it was logged. A bank payment has only its day, so it counts only when its whole day is
 * after the day the window starts (FAIL-SAFE: a payment that may be older than the window is not touched).
 */
function correctable(c: Ctx, t: Txn): boolean {
  if (t.amount >= 0) return false;
  const reviewed = lastReviewDay(c);
  if (reviewed !== undefined && t.date <= reviewed) return false;
  const at = isOwnEntry(t) ? loggedAt(t) : undefined;
  if (at !== undefined) return c.now.getTime() - at <= UNDO_WINDOW_MS;
  return t.date > toLocalIsoDay(new Date(c.now.getTime() - UNDO_WINDOW_MS), timeZoneFor(c.state.profile));
}

/**
 * Is the newest change the LAST thing that happened? Nothing from them and nothing from Stash (of any kind) since the turn that made it
 * (state.undoTurn), apart from the message being read now. Otherwise "that" is not certain: nothing changes and Stash asks which one.
 */
function isLastThing(c: Ctx): boolean {
  return isLastTurn(c.state, c.state.undoTurn); // (brain/lastThing.ts: the one rule, shared with the automatic budget change's undo)
}

/** One the person logged themselves by text (cash): its amount and day are theirs to change. A bank payment is not. */
const isOwnEntry = (t: Txn): boolean => t.id.startsWith('cash_') && t.account === undefined;

/** What to call an item in a reply: the person's own words for a log ('a haircut'; "cash spend" has no name), the bank's cleaned name for a bank payment. */
function itemLabel(c: Ctx, t: Txn): string | undefined {
  if (isOwnEntry(t)) {
    // Terra, 16 Nov 2026: on a clock that does not move (the simulator's virtual clock) a new log can carry the id of one undone before
    // it ("cash_<time>_<n>"), so the NEWEST record not yet undone names it ("the £5 on coffee", never the old "lunch").
    const records = [...(c.state.undo ?? [])].reverse().filter((r) => r.change.kind === 'spend' && r.change.txn.id === t.id);
    const said = (records.find((r) => !r.undone) ?? records[0])?.change;
    if (said && said.kind === 'spend' && said.shown) return said.shown;
    const d = t.description.toLowerCase();
    return d === 'cash spend' ? undefined : d;
  }
  return sentenceCase(bankName(t));
}

/** Where today stands now (the engine's own line), for the end of an undo or correction. */
function standing(c: Ctx): string {
  return copy.todayLine(refresh(c.state, c.now).day);
}

/**
 * Returns true when the text was an undo or correction and has been answered; false when it is not one in this situation and
 * must be routed as usual (a bare "it was £15" while a question or a flow is open, or with nothing recent to change).
 */
async function correct(c: Ctx, cor: Correction, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  if (cor.type === 'undo') { await undoLast(c, { older: cor.older, ask: false }); return true; }
  if (cor.type === 'undo_ref') return undoNamed(c, cor);
  if (cor.type === 'wrong' && !cor.fix) { await undoLast(c, { older: false, ask: true }); return true; }
  const fix: TxnCorrection = cor.type === 'wrong' ? (cor.fix as TxnCorrection) : cor;
  // A goal is being set up ("make that £1500" is its target) or a weekly amount is being asked for: that flow has the sentence. Any other
  // flow (a menu, a "same payment?" question) cannot be answered by one of these. ("that's wrong, it was £15" says it is a correction.)
  if (cor.type !== 'wrong' && (state.flow?.type === 'goal' || state.flow?.type === 'free_text_answer')) return false;
  // A bare "it was £15" / "it was for food" with a question waiting is that question's answer. It must name the amount, say "not X",
  // "make that" or "should be" to be a correction then.
  // (Fix round 5, M1: "the coffee was £6" names a spend of the last thing logged today by its label: it is no answer to the question
  // waiting, "Is that the £12 Pret from your bank?", and never a second coffee.)
  if (!fix.explicit && latestAsked(state, c.now, FREE_TEXT_ANSWER_MS) && !namesLastSpend(c, fix, snap)) return false;
  return fixItem(c, fix, snap);
}

// ---- undo -------------------------------------------------------------------

/** What a change is called, and the words that name it exactly ("undo the £12 on lunch"): for "Do you mean...?" and for matching a named undo. */
function describeChange(c: Ctx, rec: UndoRecord): { what: string; say: string; amount?: Pence; text: string } {
  const ch = rec.change;
  // (a top-up is named by its amount and the goal's name; the words "<name> goal" belong to the goal being STARTED, so "delete my holiday goal" never undoes a top-up)
  const goalLine = (name: string, amount: Pence) => ({ what: `the ${formatExact(amount)} you put in ${name}`, say: `undo the ${formatExact(amount)} in ${name}`, amount, text: name.toLowerCase() });
  switch (ch.kind) {
    case 'spend':
    case 'txn_edit': {
      const was = ch.kind === 'spend' ? ch.txn : ch.after;
      const txn = c.state.txns.find((t) => t.id === was.id) ?? was; // as it stands now (a changed amount is the one to name)
      const label = itemLabel(c, txn);
      const amount = -txn.amount;
      const tail = label ? ` on ${label}` : '';
      // (Open items, 19 Nov, MR2b N14 b: another spend of the same amount and label logged since, "£12 lunch" twice: the undo question names
      // this one by the time it was logged, so "Undo the £12 on lunch?" never stands for two.)
      const tz = timeZoneFor(c.state.profile);
      const at = localMinutes(new Date(rec.at), tz);
      // (Only when the time tells them apart: two logged in the same minute are named as before.)
      const twin = c.state.txns.some((t) => t.id !== txn.id && t.amount === txn.amount && isOwnEntry(t) && t.date === txn.date && itemLabel(c, t) === label
        && !(c.state.undo ?? []).some((r) => r !== rec && r.change.kind === 'spend' && r.change.txn.id === t.id && localMinutes(new Date(r.at), tz) === at));
      const when = twin ? ` you logged at ${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` : '';
      return { what: `the ${formatExact(amount)}${tail}${when}`, say: `undo the ${formatExact(amount)}${tail}`, amount, text: `${label ?? ''} ${txn.description}`.toLowerCase() };
    }
    case 'goal_add': return goalLine(ch.goalName, ch.amount);
    case 'goal_new': return { what: `your ${ch.goalName} goal`, say: `undo the ${ch.goalName} goal`, text: `${ch.goalName} goal`.toLowerCase() };
    case 'goal_cancel': return { what: `cancelling ${ch.goal.name}`, say: `undo cancelling ${ch.goal.name}`, text: `${ch.goal.name} goal cancel`.toLowerCase() };
    case 'answer': return { what: `your answer "${ch.label}"`, say: 'undo my answer', text: `answer ${ch.label}`.toLowerCase() };
    case 'split_new': {
      const named = splitCopy.splitChangeName(ch.kind, ch.label);
      // Live test (17 Nov, Terra R7c): "undo the £24 on dinner" could not find the £24 a split had logged ("I can't find that to undo").
      // A split that logged a spend is also named by that spend's amount and words; undoing it takes back the split and the spend.
      const txn = ch.txn && (c.state.txns.find((t) => t.id === ch.txn!.id) ?? ch.txn);
      if (!txn) return named;
      return { ...named, amount: -txn.amount, text: `${named.text} ${itemLabel(c, txn) ?? ''} ${txn.description}`.toLowerCase() };
    }
    case 'split_cancel': return splitCopy.splitChangeName(ch.kind, ch.label);
    case 'split_paid': return splitCopy.splitChangeName(ch.kind, ch.label, ch.before.name);
    case 'category_plan': return { what: 'your budget by category', say: 'undo the budget by category', text: 'budget by category plan' };
    case 'screenshot_batch': return describeScreenshotBatch(ch);
    case 'spends': {
      const amount = ch.txns.reduce((n, t) => n - t.amount, 0);
      return { what: ch.shown.join(' and '), say: `undo the ${ch.shown.join(' and ')}`, amount, text: ch.txns.map((t) => t.description.toLowerCase()).join(' ') };
    }
    case 'owe': return describeOwe(c.state, ch);
    // (No amount: "undo the £12 on lunch" never puts back a spend just removed; "undo" does.)
    case 'spend_removed': {
      const what = `removing the ${formatExact(-ch.txn.amount)}${ch.shown ? ` on ${ch.shown}` : ''}`;
      return { what, say: `undo ${what}`, text: `removed ${ch.shown ?? ''} ${ch.txn.description}`.toLowerCase() };
    }
  }
}

/**
 * Fix round 1 (review finding 2): a bare "undo" may act at once on the newest change, with things said since, only when ALL hold:
 *  - it is the newest change, not undone, made under UNDO_DIRECT_MS ago;
 *  - nothing of any kind is open: no flow or menu (now or when the turn began), no set-up question, no "forget everything" ask, and
 *    Stash's last message before this text asks nothing;
 *  - every text from the person since that change was read-only (state.undoQuiet: the READ_ONLY answers, none of which did anything)
 *    and Stash sent only answers to them (lastThing.ts onlyAnswersSince);
 *  - and, as one more reason to ask, what they keep is the same as when the change was made (lastThing.ts changeMark).
 * Anything else asks one yes/no naming the change.
 */
function undoCertain(c: Ctx, rec: UndoRecord, newest: UndoRecord, o: { older: boolean; ask: boolean }): boolean {
  const { state } = c;
  if (o.older || o.ask || rec !== newest || rec.undone || !recent(rec.at, c.now, UNDO_DIRECT_MS)) return false;
  if (c.flowAtStart || state.flow || c.parked || openQuestion(state, c.now) || forgetAllWaiting(state)) return false;
  const lastBefore = state.outbox[state.outbox.length - 1 - c.sent.length];
  if (!lastBefore || asksSomething(lastBefore.text)) return false;
  return state.undoQuiet === true && onlyAnswersSince(state, state.undoTurn) && !!state.undoChange && state.undoChange === changeMark(state);
}

/** Terra round 2 (R5): the undo records that are a spend logged or changed. */
const SPEND_CHANGES = new Set<UndoChange['kind']>(['spend', 'spends', 'txn_edit', 'screenshot_batch']);

async function undoLast(c: Ctx, o: { older: boolean; ask: boolean }): Promise<void> {
  // Fix round 1 (review finding 2): "undo" while a goal is being set up stops setting it up, the thing they are in the middle of, and
  // says so. It never reaches back to an older change ("undo the £12 on lunch" still does, by name).
  const goalFlow = !o.older && !o.ask ? (c.state.flow?.type === 'goal' ? c.state.flow : c.parked && c.letGo?.held.type === 'goal' ? c.letGo.held : undefined) : undefined;
  if (goalFlow?.type === 'goal') {
    if (c.state.flow === goalFlow) c.state.flow = undefined;
    else { c.heldDropped = true; if (c.letGo) c.letGo.said = true; }
    return say(c, 'reply', goalCancelCopy.draftUndone(goalFlow.draft.name ?? goalFlow.proposal?.name));
  }
  // Fix round 2: the newest change was a note or a reply-style change (which undo does not cover): say so, never offer an older change.
  const newestKind = c.state.newestChange;
  if (!o.older && !o.ask && (newestKind === 'note' || newestKind === 'style')) {
    const notes = (c.state.memories ?? []).filter((m) => m.status === 'active');
    const note = notes.length ? notes.reduce((a, b) => (b.at >= a.at ? b : a)) : undefined;
    if (newestKind === 'style' || note) return say(c, 'reply', copy.undoNotCovered({ kind: newestKind, ...(note ? { label: note.label, plan: note.kind === 'event' } : {}) }));
  }
  const list = c.state.undo ?? [];
  const nothing = () => say(c, 'reply', o.ask ? copy.wrongNothing() : copy.nothingToUndo());
  const newest = list[list.length - 1];
  if (!newest || recordLimit(c, newest) === 'old') return nothing();
  // Terra round 2 (R5): "its a work expense, dont count it" is about the newest SPEND, never a set-up answer, a goal or anything else
  // changed since: that spend is the one asked about (or nothing to undo when there is none).
  if (c.spendUndo && !o.older && !SPEND_CHANGES.has(newest.change.kind)) {
    const spend = [...list].reverse().find((r) => SPEND_CHANGES.has(r.change.kind));
    if (!spend || spend.undone || recordLimit(c, spend) === 'old') return nothing();
    if (recordLimit(c, spend) === 'review') return say(c, 'reply', copy.beforeReview());
    const d = describeChange(c, spend);
    const now = c.state.flow;
    const held = now?.type === 'undo_confirm' ? now.held : now;
    c.state.flow = { type: 'undo_confirm', recAt: spend.at, recSay: d.say, ...(spend.id ? { recId: spend.id } : {}), at: nowIso(c), ...(held ? { held } : {}) };
    return say(c, 'question', copy.undoAsk({ what: d.what }));
  }
  let rec: UndoRecord | undefined = newest;
  if (o.older) {
    rec = list.slice(0, -1).reverse().find((r) => !r.undone);
    if (!rec) { c.stamp = true; return say(c, 'reply', copy.nothingBefore()); }
    if (recordLimit(c, rec) === 'old') return nothing();
  } else if (newest.undone) {
    // Rehearsal fix 2 (19 Nov live run): the bare word "undo" straight after an undo that acted (nothing from them or Stash in between) means
    // the one before: "no i meant 15", "undo" (back to £12), "undo" takes the £12 lunch off. It goes the way "undo the one before" goes
    // today, with every check that has (the record's age, the Sunday review, the last-thing rule below that asks first when unsure).
    // Anything else in between, the newest undone longer ago, or other words ("undo that", "take it back", which may mean put it back
    // again), still say it is already undone and change nothing.
    const straightAfter = !o.ask && c.bareUndo === true && isLastTurn(c.state, c.state.undoneTurn);
    const stepBack = straightAfter ? list.slice(0, -1).reverse().find((r) => !r.undone) : undefined;
    if (straightAfter && !stepBack) { c.stamp = true; return say(c, 'reply', copy.nothingBefore()); }
    if (!stepBack) {
      c.stamp = true; // "undo the one before" may follow this line
      return say(c, 'reply', copy.alreadyUndone());
    }
    if (recordLimit(c, stepBack) === 'old') return nothing();
    rec = stepBack;
    o = { older: true, ask: false };
  }
  if (recordLimit(c, rec) === 'review') return say(c, 'reply', copy.beforeReview());
  // FAIL-SAFE: only the last thing that happened is undone on "undo" / "that's wrong". With a text or a message of Stash's in between,
  // "that" may be anything: nothing changes and ONE yes/no question names the likely one (a yes undoes exactly that change).
  // Fix round 1 (review finding 2): a bare "undo" acts at once otherwise only when there is no doubt (undoCertain).
  if (!isLastThing(c) && !undoCertain(c, rec, newest, o)) {
    const d = describeChange(c, rec);
    // (An open flow, a goal being set up or a "did you mean" menu, waits under the question with its own clock: handleFlow
    // 'undo_confirm' asks it again in the same message while it is still open, or lets it go in one line. A second "undo" while the
    // undo question is open keeps what that one held.)
    const now = c.state.flow;
    const held = now?.type === 'undo_confirm' ? now.held : now;
    c.state.flow = { type: 'undo_confirm', recAt: rec.at, recSay: d.say, ...(rec.id ? { recId: rec.id } : {}), at: nowIso(c), ...(held ? { held } : {}) };
    return say(c, 'question', o.ask ? copy.didYouMeanUndo({ what: d.what }) : copy.undoAsk({ what: d.what }));
  }
  const out = performUndo(c, rec, o.ask);
  if (!out.blocked) { rec.undone = true; c.stamp = true; c.undid = true; }
  await say(c, out.kind, out.text);
}

/** "undo the £12 lunch", "undo the £20 in Holiday", "undo my answer": the named change (the newest that fits), wherever it is in the list. */
async function undoNamed(c: Ctx, ref: { amount?: Pence; words: string[]; label?: 'undo' | 'other' }): Promise<boolean> {
  if (ref.label) return undoByLabel(c, ref.words, ref.label === 'undo');
  const list = c.state.undo ?? [];
  const matches = [...list].reverse().filter((r) => {
    const d = describeChange(c, r);
    // "undo the £20 in Holiday goal" says the amount, so the word "goal" adds nothing; without an amount "<name> goal" is the goal itself.
    const words = ref.amount === undefined ? ref.words : ref.words.filter((w) => w !== 'goal');
    return (ref.amount === undefined || d.amount === ref.amount) && words.every((w) => d.text.includes(w));
  });
  // Terra round 6: "undo the pizza split" after "undo" put a cancelled split back means the split itself, not the cancel already undone.
  const rec = matches.find((r) => !r.undone) ?? matches[0];
  // Finish build (19 Nov, live): the change has left the undo list (UNDO_KEEP, UNDO_WINDOW_MS) but the spend is still there: their own
  // log with that amount and words is found and asked about first (removeOwnLog). Only a clear yes removes it.
  if ((!rec || recordLimit(c, rec) === 'old') && ref.amount !== undefined && (await removeOwnLog(c, { amount: ref.amount, words: ref.words }))) return true;
  if (!rec) {
    // "undo the £12 lunch" with no such change says so. Something that only looks like it ("delete my savings goal") is routed as usual.
    if (ref.amount === undefined) return false;
    await say(c, 'reply', copy.noSuchChange());
    return true;
  }
  const limit = recordLimit(c, rec);
  if (limit === 'old') await say(c, 'reply', copy.nothingToUndo());
  else if (rec.undone) { c.stamp = true; await say(c, 'reply', copy.alreadyUndone()); }
  else if (limit === 'review') await say(c, 'reply', copy.beforeReview());
  else {
    const out = performUndo(c, rec, false);
    if (!out.blocked) { rec.undone = true; c.stamp = true; c.undid = true; }
    await say(c, out.kind, out.text);
  }
  return true;
}

/** Fix round 5 (C1): one word of a spend's label and one the person said are the same word, allowing a plural either way ("coffees", "buses"). */
export function sameWord(label: string, said: string): boolean {
  if (!label || !said) return false;
  return label === said || label === `${said}s` || label === `${said}es` || said === `${label}s` || said === `${label}es`;
}

/**
 * Fix round 4 (item 11): "undo the coffee", "remove the lunch": the recent spend with that label (logged alone or as one of two or three
 * in one text), undone on its own. None: "undo the tea" says so, "remove the reminder" is routed as before. Several: nothing changes and one line asks which, by
 * amount. Only spends still in the undo window and after the last review.
 */
async function undoByLabel(c: Ctx, words: string[], undoSaid: boolean): Promise<boolean> {
  const { state } = c;
  const hits: { rec: UndoRecord; txn: Txn }[] = [];
  let nearMiss = false;
  for (const rec of [...(state.undo ?? [])].reverse()) {
    if (rec.undone || recordLimit(c, rec) !== 'ok') continue;
    const ch = rec.change;
    const made = ch.kind === 'spend' ? [ch.txn] : ch.kind === 'spends' ? ch.txns : [];
    for (const was of made) {
      const txn = state.txns.find((t) => t.id === was.id);
      if (!txn || hits.some((h) => h.txn.id === txn.id)) continue;
      // Fix round 5 (C1): whole words only, a plural either way ("undo the train" never takes the trainers, "the bus" never the
      // business cards). No whole-word hit: nothing changes.
      const tokens = `${itemLabel(c, txn) ?? ''} ${txn.description}`.toLowerCase().replace(/'/g, '').split(/[^a-z]+/).filter(Boolean);
      const said = words.map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean);
      if (said.length && said.every((w) => tokens.some((tk) => sameWord(tk, w)))) hits.push({ rec, txn });
      else if (said.some((w) => tokens.some((tk) => tk.includes(w) || w.includes(tk)))) nearMiss = true;
    }
  }
  // (None: "undo the tea" says so; "delete my account", "remove the reminder" are routed as before. Fix round 5 (C1): "remove the bar"
  // with only the barbers logged says so too, and changes nothing.)
  if (hits.length === 0) {
    // (Finish build, 19 Nov: none in the undo list, but one of their own logs from the last 14 days has that label: asked first.)
    if (await removeOwnLog(c, { words })) return true;
    if (!undoSaid && !nearMiss) return false;
    await say(c, 'reply', copy.noSuchChange());
    return true;
  }
  if (hits.length > 1) {
    await say(c, 'reply', copy.whichToUndo(hits.slice(0, 3).map((h) => ({ amount: -h.txn.amount, label: itemLabel(c, h.txn) }))));
    return true;
  }
  const { rec, txn } = hits[0];
  await undoOneSpend(c, rec, txn);
  return true;
}

/** One spend taken off: alone, or the one of several logged together (the rest stay, and "undo" still takes them back together). */
async function undoOneSpend(c: Ctx, rec: UndoRecord, txn: Txn): Promise<void> {
  const { state } = c;
  const ch = rec.change;
  if (ch.kind === 'spends' && ch.txns.length > 1) {
    // One of several logged together: only this one goes; the rest stay, and "undo" still takes them back together.
    const i = ch.txns.findIndex((t) => t.id === txn.id);
    state.txns = state.txns.filter((t) => t.id !== txn.id);
    if (state.flow?.type === 'same_payment' && state.flow.cashId === txn.id) state.flow = undefined;
    ch.txns = ch.txns.filter((t) => t.id !== txn.id);
    if (i >= 0) ch.shown = ch.shown.filter((_, k) => k !== i);
    c.stamp = true;
    await say(c, 'reply', copy.undoneSpend({ amount: -txn.amount, label: itemLabel(c, txn), figure: standing(c) }));
    return;
  }
  const out = performUndo(c, rec, false);
  if (!out.blocked) { rec.undone = true; c.stamp = true; c.undid = true; }
  await say(c, out.kind, out.text);
}

/** Finish build (19 Nov): how far back "undo the £12 on lunch" looks among their own logs once the undo list has nothing for it. */
export const OWN_LOOKBACK_DAYS = 14;
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Words said with "remove the £12 on lunch" that name no spend. */
const REMOVE_FILLER = new Set(['please', 'pls', 'thanks', 'thx', 'one', 'spend', 'spends', 'spent', 'that', 'i', 'logged', 'entry', 'from', 'last', 'x']);

/**
 * Finish build (19 Nov): the day said with a removal ("from Thu 19 Nov", "from thu", "yesterday", "today"), taken out of the words.
 * Returns the words left and, when a day was said, a test for it. A weekday on its own fits every such day in the window.
 */
export function dayInWords(words: string[], today: IsoDay): { words: string[]; onDay?: (d: IsoDay) => boolean } {
  const tests: ((d: IsoDay) => boolean)[] = [];
  const rest: string[] = [];
  const wd = (w: string) => WEEKDAYS.findIndex((x) => w === x || w === `${x}s` || (w.length > 3 && `${x}${({ sun: 'day', mon: 'day', tue: 'sday', wed: 'nesday', thu: 'rsday', fri: 'day', sat: 'urday' } as Record<string, string>)[x]}` === w));
  const mo = (w: string) => MONTHS.findIndex((x) => w === x || (w.length > 3 && w.startsWith(x)));
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const n = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w);
    if (w === 'today') { tests.push((d) => d === today); continue; }
    if (w === 'yesterday') { tests.push((d) => d === addDays(today, -1)); continue; }
    if (wd(w) >= 0) { const k = wd(w); tests.push((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === k); continue; }
    if (n && i + 1 < words.length && mo(words[i + 1]) >= 0) {
      const dd = Number(n[1]); const mm = mo(words[i + 1]) + 1;
      tests.push((d) => Number(d.slice(8, 10)) === dd && Number(d.slice(5, 7)) === mm); i++; continue;
    }
    if (mo(w) >= 0 && i + 1 < words.length && /^\d{1,2}(?:st|nd|rd|th)?$/.test(words[i + 1])) {
      const dd = Number(words[i + 1].replace(/\D/g, '')); const mm = mo(w) + 1;
      tests.push((d) => Number(d.slice(8, 10)) === dd && Number(d.slice(5, 7)) === mm); i++; continue;
    }
    rest.push(w);
  }
  return { words: rest, ...(tests.length ? { onDay: (d: IsoDay) => tests.every((f) => f(d)) } : {}) };
}

/**
 * Finish build (19 Nov, live): "undo the £12 on lunch" after more than UNDO_KEEP other changes (or a day later) found nothing to undo,
 * though the spend was still there. When the undo list has nothing for it, this looks at the person's OWN logs (isOwnEntry: typed or
 * added by them, never a bank row) from the last OWN_LOOKBACK_DAYS with that amount and every word said (whole words), and never at a
 * log a split or a receipt holds (taking it alone would leave the split or receipt pointing at nothing; "undo the dinner split" does
 * that). One: ONE yes/no naming it with its day, always (no undo record is behind it, so it is never removed straight away). Several:
 * which one, by day; nothing changes. One from before the last Sunday review: says so; nothing changes. None: false, and the caller
 * says what it said before. Never more than one item.
 */
async function removeOwnLog(c: Ctx, ref: { amount?: Pence; words: string[] }): Promise<boolean> {
  const { state } = c;
  const today = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  const { words, onDay } = dayInWords(ref.words, today);
  const said = words.map((w) => w.replace(/'/g, '').replace(/[^a-z]/g, '')).filter((w) => w && !REMOVE_FILLER.has(w));
  if (ref.amount === undefined && said.length === 0) return false;
  // (A goal, a split or an answer is never a spend of theirs: those keep their own paths.)
  if (said.some((w) => /^(?:goal|goals|split|splits|answer|bill|bills)$/.test(w))) return false;
  const from = addDays(today, -(OWN_LOOKBACK_DAYS - 1));
  const held = new Set((state.baskets ?? []).map((b) => b.txnId).filter((id): id is string => !!id));
  const fits = state.txns.map((t, i) => ({ t, i })).filter(({ t }) => isOwnEntry(t) && t.type === 'cash_manual' && t.amount < 0
    && t.date >= from && t.date <= today && !held.has(t.id) && !heldBySplit(state, t.id)
    && (ref.amount === undefined || -t.amount === ref.amount)
    && said.every((w) => spendWords(c, t).some((tk) => sameWord(tk, w)))
    && (!onDay || onDay(t.date)));
  if (fits.length === 0) return false;
  const reviewed = lastReviewDay(c);
  const open = fits.filter(({ t }) => reviewed === undefined || t.date > reviewed)
    .sort((a, b) => (a.t.date === b.t.date ? b.i - a.i : a.t.date < b.t.date ? 1 : -1)).map(({ t }) => t);
  if (open.length === 0) { await say(c, 'reply', copy.beforeReview()); return true; }
  const named = (t: Txn) => ({ amount: -t.amount as Pence, label: itemLabel(c, t), day: t.date });
  if (open.length > 1) { await say(c, 'reply', copy.whichToRemove(open.slice(0, 3).map(named))); return true; }
  const t = open[0];
  const now = state.flow;
  const keep = now?.type === 'undo_confirm' ? now.held : now;
  const n = named(t);
  state.flow = { type: 'undo_confirm', recAt: nowIso(c), at: nowIso(c), ownTxnId: t.id, recSay: `remove the ${formatExact(n.amount)}${n.label ? ` on ${n.label}` : ''} from ${t.date}`, ...(keep ? { held: keep } : {}) };
  await say(c, 'question', copy.removeOwnAsk(n));
  return true;
}

/** Terra fix (20 Nov 2026): texts that ask for an open goal read-back to be shown again. */
const SHOW_AGAIN = /^(?:(?:hm+|um+|erm|uh+|sorry|wait|so|what|wat|huh|eh|pardon|which|again)\s*)+$|^(?:options|the options|what are the options|what were the options|show me again|say again|what do i reply|what do i say|i don'?t understand|i dont get it)$/;

/**
 * Terra fix (20 Nov 2026, T2#10): "actually make it 600", "make it £600 by july", "600 instead", "change it to 600" while a goal waits for
 * its yes: the waiting goal changes and its read-back is worked out again. Nothing starts without the yes. Null for anything else.
 */
const GOAL_EDIT = /^(?:(?:actually|no|nah|ok|okay|wait|sorry|hmm|erm|um|can you|could you|pls|please|let'?s|or)\s+)*(?:(?:make|change|set|put|bump|up|raise|lower|drop)\s+(?:it|that|the target|the goal|the amount|this)(?:\s+(?:up|down))?(?:\s+(?:to|as|at))?\s+|(?:go for|do)\s+)?(?:£\s?)?(\d[\d,]*(?:\.\d{1,2})?k?)?(?:\s+(?:instead|then|please|pls))?(?:\s+(?:by|for|before|until|in)\s+(.+))?$/;
function goalEdit(raw: string, today: IsoDay): { target?: Pence; date?: IsoDay } | null {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  const m = GOAL_EDIT.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  // (an edit word, or "instead"/"actually": "600" alone is no edit, and 1 to 3 are the card's own options)
  if (!/\b(?:make|change|set|put|bump|up|raise|lower|drop|instead|actually|go for|do)\b/.test(t)) return null;
  const target = m[1] ? (parseBareAmount(m[1].replace(/k$/, '000')) ?? undefined) : undefined;
  if (m[1] && (target === undefined || target < 1000)) return null;
  const date = m[2] ? parseTargetDate(`by ${m[2]}`, today) : undefined;
  if (m[2] && !date) return null;
  return { ...(target !== undefined ? { target } : {}), ...(date ? { date } : {}) };
}
async function goalEditTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const flow = c.state.flow;
  if (flow?.type !== 'goal' || (flow.awaiting !== 'confirm' && flow.awaiting !== 'date')) return false;
  const edit = goalEdit(raw, snap.today);
  if (!edit) return false;
  if (edit.target !== undefined) flow.draft.target = edit.target;
  if (edit.date) flow.draft.targetDate = edit.date;
  flow.proposal = undefined;
  flow.reminded = undefined;
  flow.at = nowIso(c);
  await advanceGoal(c, snap);
  return true;
}

/**
 * Terra fix (20 Nov 2026, T2#E1): "wait did u actually save that trip thing", "have you started my bike goal?": answered by code. A goal
 * still waiting for its yes is said to be waiting (and how to start it); a running one is said with what is saved; none: how to start one.
 */
const GOAL_SAVED_ASK = /^(?:so |wait |hang on |hold on |um |erm |sorry )*(?:did|have|has|haven'?t|didn'?t) (?:u|you|ya) (?:actually |even |really |definitely |already )?(?:save|saved|start|started|set up|setup|set|make|made|create|created|add|added|keep|kept)\s+(?:up\s+)?(?:that|the|my|this|a|an)?\s*(.*)$/;
async function goalSavedAskTurn(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  const t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  const m = GOAL_SAVED_ASK.exec(t);
  if (!m) return false;
  const rest = m[1].trim();
  const flow = state.flow?.type === 'goal' ? state.flow : undefined;
  const draftName = flow?.proposal?.name ?? flow?.draft.name;
  const running = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  const named = running.filter((g) => rest.split(' ').some((w) => w.length > 2 && g.name.toLowerCase().split(/\s+/).some((n) => sameWord(n, w))));
  const aboutGoal = /\b(?:goal|trip|thing|pot|saving|savings|holiday|fund|plan)\b/.test(rest) || named.length > 0
    || (!!draftName && rest.split(' ').some((w) => w.length > 2 && draftName.toLowerCase().includes(w)));
  if (!aboutGoal) return false;
  if (flow && draftName && flow.awaiting === 'confirm' && (named.length === 0 || named.every((g) => g.name.toLowerCase() !== draftName.toLowerCase()))) {
    flow.at = nowIso(c);
    flow.reminded = true;
    await say(c, 'question', interruptCopy.goalNotStarted(draftName));
    return true;
  }
  const goal = named[0] ?? (running.length === 1 ? running[0] : undefined);
  if (goal) { await say(c, 'reply', interruptCopy.goalRunning(goal.name, money(goal.saved), money(goal.target))); return true; }
  await say(c, 'reply', interruptCopy.noGoalStartedLine());
  return true;
}

/**
 * Terra fix (20 Nov 2026, T5#8): "what was the question again", "what did you ask", "say that again": the open question is asked again
 * word for word (a flow's own question, or a set-up question, or one skipped in the last half hour, which is opened again so "1" next
 * answers it). Nothing asked: one line.
 */
const REPEAT_ASK = /^(?:sorry |wait |um |erm |hmm |so |ok |okay )*(?:what was|whats|what'?s|what is|wats|wot was) (?:the|that|ur|your) question(?: again)?$|^(?:sorry |wait |um |erm |hmm |so |ok |okay )*(?:where were we|where was i|where did we (?:leave off|get to)|what were we (?:doing|on|talking about)|(?:go )?back to (?:that|it|the (?:earlier|last|other|previous) (?:question|one|thing)|what we were doing))(?: again)?$|^(?:what did (?:you|u) (?:ask|say)(?: me)?(?: again)?|(?:can you )?(?:say|ask) (?:that|it|the question) again|repeat (?:that|the question|it|the last question)(?: please| pls)?|what question|which question|what were you asking(?: me)?|what was i meant to answer)$/;
const SKIPPED_REOPEN_MS = 30 * 60 * 1000;
async function repeatQuestionTurn(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  if (!REPEAT_ASK.test(normaliseText(raw).replace(/[?!.]+$/, '').trim())) return false;
  const flow = state.flow;
  const again = flow ? heldQuestionText(state, flow) ?? lastAskOf(state, flow) : undefined;
  if (flow && again) { state.flow = { ...flow, at: nowIso(c) } as FlowState; c.flowAsked = true; await say(c, 'question', withoutNotCaught(again)); return true; }
  const asked = state.questions.filter((q) => q.status === 'asked' && q.kind !== 'basket').sort((a, b) => ((a.askedAt ?? '') < (b.askedAt ?? '') ? 1 : -1))[0];
  // (Owner test, 21 Nov 2026: "where were we" with a question set aside since the newest set-up question: that one, picked back up.)
  const shelved = !flow ? newestShelved(state, c.now) : undefined;
  if (shelved && !(asked?.askedAt && asked.askedAt > shelved.at)) { const back = takeShelvedAsk(c); if (back) { await say(c, 'question', back); return true; } }
  const skipped = state.questions.filter((q) => q.status === 'skipped' && q.answeredAt && c.now.getTime() - Date.parse(q.answeredAt) <= SKIPPED_REOPEN_MS)
    .sort((a, b) => ((a.answeredAt ?? '') < (b.answeredAt ?? '') ? 1 : -1))[0];
  const q = asked ?? skipped;
  if (!q) { await say(c, 'reply', interruptCopy.NOTHING_ASKED); return true; }
  const open: Question = { ...q, status: 'asked', askedAt: nowIso(c) };
  delete open.answeredAt;
  state.questions = state.questions.map((x) => (x.id === q.id ? open : x));
  await sayLocked(c, 'question', 'question', copy.question(open, 0, 0));
  return true;
}

/**
 * Terra fix (20 Nov 2026, T1#31): "how much was that one" while a split read-back waits: the figure, and the read-back asked again (the
 * split stays open), never "I've let the split question go".
 */
const HOW_MUCH_THAT = /^(?:wait |sorry |so |um |erm )*(?:how much|what) (?:was|is|were|came to) (?:that|it|that one|this|this one|the total|the bill|the receipt|the meal|they)(?: one)?(?: again)?(?: in total| altogether)?$/;
async function splitAmountAskTurn(c: Ctx, raw: string): Promise<boolean> {
  const flow = c.state.flow;
  if (flow?.type !== 'split' || flow.awaiting !== 'confirm') return false;
  const t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  const howMuch = HOW_MUCH_THAT.test(t);
  // Terra round 2 (R7): "wait was the nandos one added twice?" is about the bill being split: answered, and the read-back asked again
  // (never "I've let the split question go"). Only with no other figure named.
  const twice = !howMuch && TWICE_ASK.test(t) && /\b(?:add|added|log|logged|count|counted|in|put|charged|twice)\b/.test(t) && t.split(' ').length <= 14
    && (moneyMentions(t).every((m) => m.pence === flow.draft.totalMinor)) && !/\b(?:goal|bill|direct debit|subscription)\b/.test(t);
  if (!howMuch && !twice) return false;
  const again = heldQuestionText(c.state, flow) ?? lastAskOf(c.state, flow);
  if (!again) return false;
  c.state.flow = { ...flow, at: nowIso(c) };
  c.flowAsked = true;
  const what = flow.draft.label ? ` (${flow.draft.label})` : '';
  // (Terra round 2, R7: the receipt's pence, "£36.30", never rounded to "£36".)
  const total = formatExact(flow.draft.totalMinor);
  const line = howMuch ? `That one was ${total}${what}.` : splitTwiceLine(c.state, flow.draft, total);
  // (Asked straight after one of these answers, the read-back is said once, never with the answer before it again.)
  const parts = withoutNotCaught(again).split(/\n\s*\n/);
  while (parts.length > 1 && /^(?:That one was |No, the |It might be: I can see two payments)/.test(parts[0])) parts.shift();
  await say(c, 'question', `${line}\n\n${parts.join('\n\n')}`);
  return true;
}

/** Terra round 2 (R7): is the bill being split in their spending, and how often? From the payment it is tied to, or the read-back's own rule. */
function splitTwiceLine(state: UserState, draft: SplitDraft, total: string): string {
  const of = draft.label ? ` for ${draft.label}` : '';
  const tied = draft.spendTxnId ?? draft.askTxnId;
  const t = tied ? state.txns.find((x) => x.id === tied) : undefined;
  if (t) {
    const near = (d: IsoDay) => d === t.date || d === addDays(t.date, 1) || d === addDays(t.date, -1);
    const same = state.txns.filter((x) => x.amount === t.amount && near(x.date));
    return same.length > 1 ? splitCopy.splitTwiceMaybe(total, of) : splitCopy.splitInOnce(total, of);
  }
  return draft.logOnYes ? splitCopy.splitNotInYet(total, of) : splitCopy.splitNotIn(total, of);
}

/**
 * Terra fix (20 Nov 2026, T1#27, T3#30): "spent 20" then "on food", "it was for a new tyre", "for petrol": the words name the spend just
 * logged, which had no name. Only straight after it (nothing since: isLastThing), only a spend of their own with no name yet, and only a
 * few words that name a thing. Its name and category change; undo still removes the spend as it was logged.
 */
const LABEL_FOLLOW = /^(?:(?:oh|oops|sorry|and|ah|yeah|yes|it was|that was|it'?s|that'?s|was|twas|which was|mostly|all)\s+)*(?:on|for|at)\s+((?:(?:a|an|the|some|my|new) )*[a-z][a-z' &-]{1,30})$/;
async function labelFollowUpTurn(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  const m = LABEL_FOLLOW.exec(t);
  if (!m || /\d/.test(t) || !isLastThing(c)) return false;
  const words = m[1].trim();
  const label = words.replace(/^(?:(?:a|an|the|some|my)\s+)+/, '').trim();
  if (!label || label.split(' ').length > 4 || /^(?:it|that|this|me|you|them|us|him|her|now|today|real|sure|fun|work|nothing|what|which)$/.test(label)) return false;
  const rec = [...(state.undo ?? [])].reverse().find((r) => !r.undone);
  if (!rec || rec.change.kind !== 'spend') return false;
  const id = rec.change.txn.id;
  const txn = state.txns.find((x) => x.id === id);
  if (!txn || !isOwnEntry(txn) || txn.description !== 'CASH SPEND') return false;
  txn.description = label.toUpperCase();
  txn.category = guessCategory(label);
  rec.change = { ...rec.change, txn: { ...rec.change.txn, description: txn.description, category: txn.category }, shown: words };
  c.stamp = true; // (the spend is still the last thing: "undo" next removes it without asking which)
  await say(c, 'reply', copy.spendNamed({ amount: -txn.amount as Pence, label: words }));
  return true;
}

/**
 * Terra fix (20 Nov 2026, T1#E2, T1#32, T4#E4): "did u add that twice?", "was the nandos one added twice?", "was that 40 quid at
 * sainsburys counted twice?". Answered by code from their own logs (the one named by its amount or words, else the one just logged): in
 * once (with its day), in twice (one can go, yes / no), or theirs and the bank's both (theirs can go, yes / no). Nothing changes without a yes.
 */
const TWICE_ASK = /\b(?:twice|two times|double(?:d)?(?:[- ]?(?:counted|logged|added|charged))?|duplicate[ds]?|in there twice|counted again|added again|logged again)\b/;
/** Words in a refund text that name no shop or thing ("got a refund of 30 from asos": only "asos"). */
const REFUND_FILLER = new Set(['got', 'get', 'had', 'have', 'just', 'a', 'an', 'the', 'my', 'of', 'from', 'for', 'on', 'back', 'refund', 'refunded', 'refunds',
  'me', 'i', 'ive', 'was', 'were', 'quid', 'pounds', 'pound', 'money', 'finally', 'today', 'yesterday', 'it', 'that', 'this', 'and', 'some', 'partial', 'full']);

/**
 * Terra round 2 (R7): a refund that names a spend they logged with Stash ("got a refund of 30 from asos", a £45 ASOS log in the last
 * OWN_LOOKBACK_DAYS): one yes / no to take it off that spend (less than it: its amount goes down; all of it: the spend is removed). The
 * money-in line leads, so they know it is not counted as spending either way. False when no one log fits (the caller says the line alone).
 */
async function refundOfferTurn(c: Ctx, raw: string, refund: Pence): Promise<boolean> {
  const { state } = c;
  const said = normaliseText(raw).replace(/[£$€]?\d[\d,]*(?:\.\d{1,2})?/g, ' ').split(/\s+/).map((w) => w.replace(/[^a-z&]/g, '')).filter((w) => w.length >= 3 && !REFUND_FILLER.has(w));
  if (said.length === 0) return false;
  const today = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  const from = addDays(today, -(OWN_LOOKBACK_DAYS - 1));
  const fits = state.txns.filter((x) => isOwnEntry(x) && x.type === 'cash_manual' && x.amount < 0 && -x.amount >= refund && x.date >= from && x.date <= today
    && !heldBySplit(state, x.id) && said.some((w) => spendWords(c, x).some((tk) => sameWord(tk, w))));
  if (fits.length !== 1) return false;
  const x = fits[0];
  const was = -x.amount as Pence;
  const label = itemLabel(c, x);
  const lead = copy.notASpend('money_in', { amount: refund });
  if (refund === was) {
    const keep = state.flow;
    state.flow = { type: 'undo_confirm', recAt: nowIso(c), at: nowIso(c), ownTxnId: x.id, recSay: `remove the ${formatExact(was)}${label ? ` on ${label}` : ''} from ${x.date}`, ...(keep ? { held: keep } : {}) };
    await say(c, 'question', `${lead} ${copy.refundRemoveAsk({ amount: was, label })}`);
    return true;
  }
  state.flow = { type: 'redo', at: nowIso(c), left: copy.staysAt({ amount: was }), was, item: { kind: 'amount', from: was, txnId: x.id, to: (was - refund) as Pence } };
  await say(c, 'question', `${lead} ${copy.refundTakeOffAsk({ refund, amount: was, label })}`);
  return true;
}

/** Terra round 2 (R6): words in a spend's label that name nothing ("groceries at sainsbury's": the "at"). */
const LINK_WORDS = new Set(['at', 'from', 'the', 'and', 'for', 'with', 'some', 'new']);

async function twiceTurn(c: Ctx, raw: string): Promise<boolean> {
  const { state } = c;
  const t = normaliseText(raw).replace(/[.!?]+$/, '').trim();
  if (!TWICE_ASK.test(t) || !/\b(?:add|added|log|logged|count|counted|in|put|charged|record|recorded|twice)\b/.test(t) || t.split(' ').length > 16) return false;
  if (/\b(?:goal|split|bill|direct debit|subscription|netflix)\b/.test(t)) return false;
  const today = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  const from = addDays(today, -(OWN_LOOKBACK_DAYS - 1));
  const amount = (() => { const m = /(?:^|\s)[£$€]?(\d[\d,]*(?:\.\d{1,2})?)(?:\s?(?:quid|pounds?))?(?=\s|$)/.exec(t); return m ? Math.round(Number(m[1].replace(/,/g, '')) * 100) : undefined; })();
  const stop = new Set(['did', 'u', 'you', 'ya', 'add', 'added', 'that', 'it', 'this', 'twice', 'was', 'the', 'one', 'wait', 'counted', 'count', 'logged', 'log', 'in', 'on', 'at',
    'for', 'quid', 'pounds', 'pound', 'there', 'double', 'get', 'got', 'has', 'have', 'been', 'is', 'my', 'a', 'an', 'again', 'put', 'times', 'two', 'you', 'have', 'hey',
    'and', 'or', 'did', 'stash', 'charged', 'me', 'i', 'think', 'just', 'check', 'can', 'pls', 'please', 'bro', 'mate', 'so', 'by', 'mistake']);
  const said = t.split(' ').map((w) => w.replace(/[^a-z]/g, '')).filter((w) => w && !stop.has(w) && !/^\d/.test(w));
  const own = state.txns.filter((x) => isOwnEntry(x) && x.amount < 0 && x.date >= from && x.date <= today);
  const byWords = (x: Txn) => said.every((w) => spendWords(c, x).some((tk) => sameWord(tk, w)));
  let fits = own.filter((x) => (amount === undefined || -x.amount === amount) && byWords(x));
  // ("that 40 quid at sainsburys" logged as "£40 on groceries": the amount alone, when the words name nothing logged)
  if (fits.length === 0 && amount !== undefined) fits = own.filter((x) => -x.amount === amount);
  if (amount === undefined && said.length === 0) {
    const rec = [...(state.undo ?? [])].reverse().find((r) => !r.undone && (r.change.kind === 'spend' || r.change.kind === 'spends'));
    const last = rec?.change.kind === 'spend' ? rec.change.txn : rec?.change.kind === 'spends' ? rec.change.txns[rec.change.txns.length - 1] : undefined;
    const lastTxn = last ? own.find((x) => x.id === last.id) : undefined;
    if (!lastTxn) return false;
    fits = own.filter((x) => x.amount === lastTxn.amount && x.description === lastTxn.description);
  }
  if (fits.length === 0) {
    // (Terra round 3, S6: "I think I may have been charged twice by Tesco on Tuesday" is about the BANK's payments: those are checked.)
    const bank = bankTwiceReply(raw, state, today);
    if (bank) { c.readOnly = true; await sayLocked(c, 'payments', 'reply', bank); return true; }
    await say(c, 'reply', copy.NOT_LOGGED_TWICE); return true;
  }
  // The newest fit, and its copies: the same amount and name within a day of it.
  const newest = [...fits].sort((a, b) => (a.date === b.date ? state.txns.indexOf(b) - state.txns.indexOf(a) : a.date < b.date ? 1 : -1))[0];
  const near = (d: IsoDay) => d === newest.date || d === addDays(newest.date, 1) || d === addDays(newest.date, -1);
  // (Terra round 2, R6: "spent fourty on groceries" then "spent 40 on groceries at sainsburys" is the same thing said twice: a copy is the
  // same amount near the same day that names the same thing (a shared word) or files under the same kind, not only the same words.)
  const sameThing = (a: Txn, b: Txn): boolean => a.description === b.description
    || spendWords(c, a).some((w) => w.length >= 3 && !LINK_WORDS.has(w) && spendWords(c, b).some((v) => sameWord(v, w)))
    || (!!a.category && a.category !== 'Other' && a.category === b.category);
  const copies = own.filter((x) => x.amount === newest.amount && near(x.date) && sameThing(x, newest));
  const n = { amount: -newest.amount as Pence, label: itemLabel(c, newest), day: newest.date };
  const keep = state.flow?.type === 'undo_confirm' ? state.flow.held : state.flow;
  const ask = (text: string) => {
    state.flow = { type: 'undo_confirm', recAt: nowIso(c), at: nowIso(c), ownTxnId: newest.id, recSay: `remove the ${formatExact(n.amount)}${n.label ? ` on ${n.label}` : ''} from ${newest.date}`, ...(keep ? { held: keep } : {}) };
    return say(c, 'question', text);
  };
  if (copies.length > 1) { await ask(copy.inTwice(n)); return true; }
  // (Terra round 2, R6: a bank payment is the same one only when it names the same shop or thing, or files under the same kind: £40 at a
  // cash machine is no £40 at Sainsbury's.)
  const bankWords = (x: Txn): string[] => `${x.counterparty ?? ''} ${x.description}`.toLowerCase().replace(/'/g, '').split(/[^a-z]+/).filter((w) => w.length >= 3);
  const ownWords = [...spendWords(c, newest), ...said].filter((w) => w.length >= 3 && !LINK_WORDS.has(w));
  const bankTwin = state.txns.find((x) => !isOwnEntry(x) && x.amount === newest.amount && near(x.date)
    && (bankWords(x).some((w) => ownWords.some((v) => sameWord(w, v) || w.startsWith(v) || v.startsWith(w)))
      || (!!x.category && x.category !== 'Other' && x.category === newest.category)));
  if (bankTwin) { await ask(copy.inBankToo({ ...n, bank: sentenceCase(bankTwin.counterparty ?? bankTwin.description) })); return true; }
  await say(c, 'reply', copy.inOnce(n));
  return true;
}

/** Finish build (19 Nov): a clear yes to "Remove the £12 on lunch from Thu 19 Nov?": exactly that log goes, checked again now. */
function removeOwnConfirmed(c: Ctx, txnId: string): string {
  const { state } = c;
  const t = state.txns.find((x) => x.id === txnId);
  if (!t || !isOwnEntry(t) || t.type !== 'cash_manual' || t.amount >= 0 || heldBySplit(state, t.id) || (state.baskets ?? []).some((b) => b.txnId === t.id)) return copy.alreadyGone();
  const reviewed = lastReviewDay(c);
  if (reviewed !== undefined && t.date <= reviewed) return copy.beforeReview();
  const label = itemLabel(c, t);
  state.txns = state.txns.filter((x) => x.id !== t.id);
  if (state.flow?.type === 'same_payment' && state.flow.cashId === t.id) state.flow = undefined;
  // (So "undo" straight after puts it back, exactly as it was.)
  remember(c, { kind: 'spend_removed', txn: { ...t }, ...(label ? { shown: label } : {}) });
  return copy.undoneSpend({ amount: -t.amount as Pence, label, figure: standing(c) });
}

/** Put one change back. Returns the one line to say (and, for a re-opened question with `ask`, its kind). */
function performUndo(c: Ctx, rec: UndoRecord, ask: boolean): { kind: OutboundKind; text: string; /** nothing was changed: the change is still there to undo */ blocked?: true } {
  const { state } = c;
  // "that's wrong": the undone line, then the one question. With an item that can be put right by an amount, the next bare amount does it
  // (a redo flow, stamped now); otherwise the person is asked to say it in full.
  const reply = (undone: string, redo?: { item: Extract<FlowState, { type: 'redo' }>['item']; left: string; was: Pence }) => {
    if (!ask) return { kind: 'reply' as const, text: undone };
    if (!redo) return { kind: 'reply' as const, text: copy.thenTellMe(undone) };
    state.flow = { type: 'redo', at: nowIso(c), ...redo };
    return { kind: 'reply' as const, text: copy.thenAskWhat(undone) };
  };
  const ch = rec.change;
  switch (ch.kind) {
    case 'spend': {
      const here = state.txns.find((t) => t.id === ch.txn.id);
      if (!here) return { kind: 'reply', text: copy.alreadyGone() };
      state.txns = state.txns.filter((t) => t.id !== ch.txn.id);
      // "Is that the £12 Pret from the bank?" was about this log: with it gone there is nothing to answer.
      if (state.flow?.type === 'same_payment' && state.flow.cashId === ch.txn.id) state.flow = undefined;
      // Fix round 5 (M2): the spend as it is now (a correction since may have changed its amount), never the copy made when it was logged.
      const now = here;
      const label = itemLabel(c, now);
      const d = now.description.toLowerCase();
      return reply(copy.undoneSpend({ amount: -now.amount, label, figure: standing(c) }), {
        item: { kind: 'spend', ...(d !== 'cash spend' ? { label: d } : {}), ...(now.category ? { category: now.category } : {}),
          ...(now.date !== toLocalIsoDay(c.now, timeZoneFor(state.profile)) ? { day: now.date } : {}) },
        left: copy.staysRemoved({ what: `the ${formatExact(-now.amount)}${label ? ` on ${label}` : ''}` }), was: -now.amount,
      });
    }
    case 'txn_edit': {
      const here = state.txns.find((t) => t.id === ch.before.id);
      if (!here) return { kind: 'reply', text: copy.alreadyGone() };
      // Only the field this change touched goes back (a newer change to the same payment, reached by "the one before", stays).
      const b = ch.before;
      state.txns = state.txns.map((t) => (t.id !== b.id ? t : ch.what === 'amount' ? { ...t, amount: b.amount } : ch.what === 'day' ? { ...t, date: b.date }
        : ch.what === 'category' ? withCategory(t, b.category) : { ...withCategory(t, b.category), type: b.type }));
      if (state.flow?.type === 'same_payment' && state.flow.cashId === ch.before.id) state.flow = undefined;
      return reply(copy.undoneEdit({ amount: -ch.before.amount, label: itemLabel(c, ch.before), what: ch.what, figure: ch.what === 'category' ? undefined : standing(c) }),
        ch.what === 'amount' ? { item: { kind: 'amount', from: -ch.before.amount }, left: copy.staysAt({ amount: -ch.before.amount }), was: -ch.before.amount } : undefined);
    }
    case 'goal_add': {
      const goal = state.goals.find((g) => g.id === ch.goalId);
      if (!goal) return { kind: 'reply', text: copy.alreadyGone() };
      const back = { ...goal, saved: Math.max(0, goal.saved - ch.amount), status: goal.status === 'done' && ch.wasStatus !== 'done' ? ch.wasStatus : goal.status };
      state.goals = state.goals.map((g) => (g.id === goal.id ? back : g));
      if (back.status !== goal.status) recomputePlan(state, c.now); // a goal that was finished had freed its weekly part: it is taken again
      return reply(copy.undoneGoalAdd({ amount: ch.amount, goal: back }), {
        item: { kind: 'goal_add', goalName: ch.goalName }, left: copy.staysOutOfGoal({ amount: ch.amount, name: ch.goalName }), was: ch.amount,
      });
    }
    case 'goal_new': {
      if (!state.goals.some((g) => g.id === ch.goalId)) return { kind: 'reply', text: copy.alreadyGone() };
      // Money has been put in since: taking the goal away would lose it. The top-up is undone first (one change at a time); nothing changes now.
      if ((state.undo ?? []).some((r) => !r.undone && r.change.kind === 'goal_add' && r.change.goalId === ch.goalId && r.at >= rec.at && r !== rec)) {
        return { kind: 'reply', text: copy.goalHasMoney({ name: ch.goalName }), blocked: true };
      }
      state.goals = state.goals.filter((g) => g.id !== ch.goalId);
      recomputePlan(state, c.now);
      return reply(copy.undoneGoalNew({ name: ch.goalName }));
    }
    case 'goal_cancel': {
      // Hardening C13: the cancelled goal comes back exactly as it was (unless one with its id is somehow there already).
      if (state.goals.some((g) => g.id === ch.goal.id)) return { kind: 'reply', text: copy.alreadyGone() };
      state.goals = [...state.goals, { ...ch.goal }];
      recomputePlan(state, c.now);
      return reply(goalCancelCopy.goalBack(ch.goal.name));
    }
    case 'answer': {
      // The rules and the question go back exactly as they were: the question is open again (asked now, so a "1" can answer it).
      const same = (a: AnswerRule, b: AnswerRule) => JSON.stringify(a) === JSON.stringify(b);
      const kept = state.rules.filter((x) => !ch.added.some((a) => same(a, x)));
      state.rules = [...kept, ...ch.displaced.filter((d) => !kept.some((x) => same(x, d))).map((d) => ({ ...d }))];
      const reopened: Question = { ...ch.question, status: 'asked', askedAt: nowIso(c) }; // (kept as it stood before the answer: no answer on it)
      // (an answered question may no longer be in the list once its answer applies: it is put back, then the engine re-reads everything.)
      state.questions = state.questions.some((x) => x.id === reopened.id) ? state.questions.map((x) => (x.id === reopened.id ? reopened : x)) : [...state.questions, reopened];
      const change = recomputePlan(state, c.now);
      const week = weekChange(change.before, change.after, { prorated: change.snapshot.plan.prorated });
      const undone = copy.undoneAnswer({ label: ch.label, week });
      // "that's wrong": ask the question again, as the one question of this message. A plain undo only says it is open again.
      // Security S4.4 (private mode only): the question names a payment, so it is a link line.
      const askText = privateModeOn(state) ? revealLine(c.deps, state, copy.question(reopened, 0, 0), privateQuestion) : copy.question(reopened, 0, 0);
      if (ask) return { kind: 'question', text: `${undone}\n\n${askText}` };
      return { kind: 'reply', text: `${undone} The question is open again.` };
    }
    // Task 11.1: a split saved by a yes (and the spend that yes logged), "Jay paid", "cancel the dinner split": each put back exactly.
    case 'split_new': {
      if (!undoSplitNew(state, ch)) return { kind: 'reply', text: copy.alreadyGone() };
      const txn = ch.txn && state.txns.find((t) => t.id === ch.txn!.id);
      if (txn) {
        state.txns = state.txns.filter((t) => t.id !== txn.id);
        if (state.flow?.type === 'same_payment' && state.flow.cashId === txn.id) state.flow = undefined;
      }
      const shownLabel = txn ? itemLabel(c, ch.txn!) : undefined;
      return reply(splitCopy.undoneSplitNew({
        label: ch.label || undefined,
        ...(txn ? { spend: { amount: -txn.amount, ...(shownLabel ? { label: shownLabel } : {}), currency: currentCurrency() }, figure: standing(c) } : {}),
      }));
    }
    case 'split_paid': {
      const person = undoSplitPaid(state, ch);
      if (!person) return { kind: 'reply', text: copy.alreadyGone() };
      return reply(splitCopy.undonePaid({ name: person.name, left: splitLeft(person), label: ch.label || undefined, currency: currentCurrency() }));
    }
    case 'split_cancel': {
      if (!undoSplitCancel(state, ch)) return { kind: 'reply', text: copy.alreadyGone() };
      return reply(splitCopy.undoneCancel(ch.label || undefined));
    }
    // Task 12.2: a budget by category saved by a yes: the one before it back (or none), only while it is still the one saved.
    case 'category_plan': {
      const done = undoCategoryPlan(state, ch);
      if (done === 'changed') return { kind: 'reply', text: planCopy.planChangedSince(), blocked: true };
      return reply(planCopy.undonePlan(done === 'restored'));
    }
    // Fix round 3 (item 10): both spends one text logged, together.
    case 'spends': {
      const ids = new Set(ch.txns.map((t) => t.id));
      if (!state.txns.some((t) => ids.has(t.id))) return { kind: 'reply', text: copy.alreadyGone() };
      state.txns = state.txns.filter((t) => !ids.has(t.id));
      return reply(copy.undoneSpends(ch.shown, standing(c)));
    }
    // Task 13.1: the spends one yes added from a bank-app screenshot, all of them, and nothing else.
    case 'screenshot_batch': {
      const line = undoScreenshotBatch(state, ch, c.now);
      return line ? reply(line) : { kind: 'reply', text: copy.alreadyGone() };
    }
    // Run 8 task 17.3: "I owe Jay £20", "paid Jay" or "cancel what I owe Jay": the record exactly as it was (a new one removed).
    case 'owe': {
      const line = undoOwe(state, ch);
      return line ? reply(line) : { kind: 'reply', text: copy.alreadyGone() };
    }
    // Finish build (19 Nov): a log removed by a yes comes back exactly as it was (never twice).
    case 'spend_removed': {
      if (state.txns.some((t) => t.id === ch.txn.id)) return { kind: 'reply', text: copy.alreadyGone() };
      state.txns = [...state.txns, { ...ch.txn }];
      return reply(copy.putBackSpend({ amount: -ch.txn.amount as Pence, label: ch.shown, figure: standing(c) }));
    }
  }
}

// ---- correct ----------------------------------------------------------------

/**
 * The reply to "What should it be?" after "that's wrong" took something back: a bare amount puts it right on the same item (the spend is
 * logged again, the money goes into the goal again, the payment gets that amount); "it was rent" or anything else that is not an answer
 * leaves it as it is, with one line. The flow lapses with the next message, or after OPEN_QUESTION_MS (or a newer question from Stash),
 * and then the person is told too. Returns false when the text is not for this flow and must be routed as usual.
 */
async function redoFlow(c: Ctx, raw: string, cor: Correction | null, rr: Rules, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flow = state.flow as Extract<FlowState, { type: 'redo' }>;
  state.flow = undefined; // used up by this message, whatever it is
  // (Merge M4: "Do you mean the £12 on lunch? Reply yes to make it £15." is read by redoAskTurn, before anything else can take the text.)
  if (cor && (cor.type === 'undo' || cor.type === 'undo_ref' || cor.type === 'wrong')) return false;
  // A lone digit is a menu number, not an amount ("1" is not £1).
  let amount = /^\s*(?:option\s*|#)?\d\s*[.)]?\s*$/.test(raw) ? null : parseBareAmount(raw);
  // "it was £15", "make that £15", "it should be £15 not £12": an amount correction is the answer too, when it is about the amount taken back
  // (a "not £9" that is not the amount taken back is about something else: not an answer).
  if (amount === null && cor?.type === 'amount' && (cor.from === undefined || cor.from === flow.was)) amount = cor.to;
  const answering = amount !== null || cor?.type === 'kind';
  const fresh = recent(flow.at, c.now) && !state.questions.some((q) => q.status === 'asked' && q.askedAt && q.askedAt > flow.at);
  if (!fresh || amount === null) {
    if (answering) { await say(c, 'reply', flow.left); return true; }
    const own = rr.confidence >= RULES_SURE && !['unknown', 'smalltalk', 'answer', 'confirm', 'decline'].includes(rr.intent.type);
    if (own || !fresh) return false;
    await say(c, 'reply', flow.left);
    return true;
  }
  if (amount > threshold('amount_cap')) { await say(c, 'reply', afford.amountTooLarge()); return true; }
  const item = flow.item;
  if (item.kind === 'spend') await logSpend(c, { amount, ...(item.label ? { label: item.label } : {}), ...(item.category ? { category: item.category } : {}), ...(item.day ? { day: item.day } : {}) });
  else if (item.kind === 'goal_add') await addMoneyToGoal(c, item.goalName, amount);
  else {
    // Fix round 5 (H1): the payment whose amount was just put back (the newest change, an undone amount edit), not the "last thing" rule.
    const rec = (state.undo ?? [])[(state.undo ?? []).length - 1];
    const pin = rec?.undone && rec.change.kind === 'txn_edit' && -rec.change.before.amount === item.from ? rec.change.before.id : undefined;
    await fixItem(c, { type: 'amount', to: amount, from: item.from, explicit: true }, snap, pin);
  }
  return true;
}

/** The payment with its category set, or with none (a payment that had none gets none back). */
function withCategory(t: Txn, category: Category | undefined): Txn {
  const { category: _was, ...rest } = t;
  return category ? { ...rest, category } : rest;
}

const PAIR_AMOUNT = /^(?:no,? |nah,? |actually,? |sorry,? )*(?:the |my |that )?£(\d[\d,]*(?:\.\d{1,2})?) (?:was|is|should (?:have )?been|should be|was meant to be) (-?)£(\d[\d,]*(?:\.\d{1,2})?)(?: not £\d[\d,]*(?:\.\d{1,2})?)?$/;
const PAIR_LABEL = /^(?:no,? |nah,? |actually,? |sorry,? )*(?:the |my |that )?([a-z][a-z' ]{1,30}?) (?:was|is|should (?:have )?been|should be|cost) (-?)£(\d[\d,]*(?:\.\d{1,2})?) not £(\d[\d,]*(?:\.\d{1,2})?)$/;
const CHANGE_LABEL = /^(?:please |can you |could you )?(?:change|make|set|update) (?:the |my |that )?([a-z][a-z' ]{1,30}?) (?:to |into )?(-?)£(\d[\d,]*(?:\.\d{1,2})?)$/;
const THE_LABEL_WAS = /^(?:no,? |nah,? |actually,? |sorry,? )*(?:the |my |that )([a-z][a-z' ]{1,30}?) (?:was|should (?:have )?been|should be) (-?)£(\d[\d,]*(?:\.\d{1,2})?)$/;
/** Merge M4 (MR2b N12): see the step 1a-pair. */
async function pairCorrectionTurn(c: Ctx, raw: string, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  let from: Pence | undefined;
  let label: string | undefined;
  let to: Pence | null = null;
  let neg = false;
  let bare = false;
  let order = false;
  let m = PAIR_AMOUNT.exec(t);
  if (m) { from = parseBareAmount(m[1]) ?? undefined; neg = !!m[2]; to = parseBareAmount(m[3]); }
  else if ((m = PAIR_LABEL.exec(t))) { label = m[1]; neg = !!m[2]; to = parseBareAmount(m[3]); from = parseBareAmount(m[4]) ?? undefined; }
  else if ((m = CHANGE_LABEL.exec(t))) { label = m[1]; neg = !!m[2]; to = parseBareAmount(m[3]); order = true; }
  else if ((m = THE_LABEL_WAS.exec(t))) { label = m[1]; neg = !!m[2]; to = parseBareAmount(m[3]); bare = true; }
  else return false;
  if (to === null && /£0+(?:\.0+)?(?: not £\d[\d,.]*)?$/.test(t)) to = 0 as Pence;
  if (to === null || (from === undefined && !label)) return false;
  const said = label ? labelWords(label) : [];
  if (label && said.length === 0) return false;
  const own = state.txns.filter((x) => isOwnEntry(x) && x.amount < 0 && (from === undefined || -x.amount === from)
    && (said.length === 0 || said.every((w) => spendWords(c, x).some((tk) => sameWord(tk, w)))));
  // (A label nobody logged, "the taxi was £15": a spend reported the usual way, routed as before. An amount pair always stays here.)
  if (own.length === 0) {
    // (Open items, 19 Nov, MR2b N12: "make the dinner £20" with no dinner logged is an order to change one, never a spend called "make
    // dinner": one line, nothing done.)
    if (label && from === undefined && order && to !== null && to > 0 && !/^(?:it|that|this|goal|target|budget|week|weekly|limit|plan|rent|bills?|salary|pay|income|wages?|savings|allowance)$/.test(label.trim())
      && !state.goals.some((g) => sameWord(normaliseText(g.name), label ?? ''))) {
      await say(c, 'reply', copy.noSuchLabel({ label, amount: to }));
      return true;
    }
    if (label && from === undefined) return false;
    await say(c, 'reply', from !== undefined ? copy.noSuchPayment({ amount: from }) : copy.whichOne({}));
    return true;
  }
  const open = own.filter((x) => correctable(c, x));
  // (Decision, ahrPolishFix5 "the reviewer's case": a bare "the lunch was £14" with no lunch logged today is today's lunch, reported the usual
  // way: never lost. Only a text that says it is a correction ("not £12", "change the lunch to") stays here for an older one.)
  if (bare && !open.some((x) => x.date === snap.today)) return false;
  const named = (x: Txn) => ({ amount: -x.amount as Pence, label: itemLabel(c, x) });
  if (open.length === 0) { const x = own[own.length - 1]; await say(c, 'reply', copy.onlyLastToday(named(x))); return true; }
  if (neg || to <= 0) { await say(c, 'reply', copy.staysAtNotZero({ amount: -open[open.length - 1].amount as Pence })); return true; }
  if (open.length > 1) { await say(c, 'reply', copy.whichAmount(open.slice(-3).reverse().map(named))); return true; }
  const x = open[0];
  if (-x.amount === to) { await say(c, 'reply', copy.staysAt({ amount: to })); return true; }
  if (to > threshold('amount_cap')) { await say(c, 'reply', afford.amountTooLarge()); return true; }
  // (The last thing logged today: changed. Otherwise the yes / no ask names it, as for "no it was £15".)
  if (lastChangeToday(c, snap).some((y) => y.id === x.id) && isLastThing(c)) return fixItem(c, { type: 'amount', to, from: -x.amount as Pence, explicit: true }, snap, x.id);
  const was = -x.amount as Pence;
  if (x.date !== snap.today) { await say(c, 'reply', copy.onlyLastToday(named(x))); return true; }
  state.flow = { type: 'redo', at: nowIso(c), left: copy.staysAt({ amount: was }), was, item: { kind: 'amount', from: was, txnId: x.id, to } };
  await say(c, 'question', copy.whichOneTo({ amount: was, label: itemLabel(c, x), to }));
  return true;
}

/** Fix round 5 (M1): "the coffee was £6" and exactly one spend of the last thing logged today has that label (whole words). */
/** Terra round 3 (S5): money in from work or a gift gets the line that says how it is counted (copy/moneyIn.ts); anything else, undefined. */
const WORK_PAY = /\b(?:job|jobs|fix|repair|install\w*|gig|shift|work|callout|call out|contract|client|customer|invoice|commission|earned|earnings|made)\b/;
function moneyInLine(raw: string, amount: Pence): string | undefined {
  const t = normaliseText(raw);
  if (/\brefund|\bback\b|\bsold\b|\bsalary|\bwages?\b|\bpension|\bbenefit|\bloan\b|\bbonus|\ballowance|\bpocket money/.test(t)) return undefined;
  if (GIFT_IN.test(t) && !WORK_PAY.test(t)) return moneyInCopy.giftIn(amount, /\b(?:birthday|bday)\b/.test(t));
  if (!WORK_PAY.test(t)) return undefined;
  return CASH_IN_HAND.test(t) ? moneyInCopy.cashPaid(amount) : moneyInCopy.workPaid(amount);
}
/** "does that change anything", "so do i have more now", straight after a money-in line: how it is counted. */
const CHANGE_ASK = /^(?:so\s+|and\s+|but\s+)?(?:(?:does|will|would|did|is)\s+(?:that|it|this)\s+(?:change|affect|count|help|matter|make (?:a|any) difference|go up|add|mean|get added|go on)|(?:do|can|could)\s+i\s+(?:have|get|spend)\s+(?:more|it|that|extra)|(?:what|how)\s+(?:does|will|would)\s+(?:that|it)\s+(?:change|do|affect)|(?:does|will|would)\s+my\s+(?:budget|weekly amount|week|amount|limit|allowance)\s+(?:change|go up)|(?:so\s+)?(?:have|do)\s+i\s+(?:got\s+)?more(?:\s+to\s+spend)?(?:\s+now)?|is\s+(?:that|it)\s+(?:counted|included|added))\b/;
const MONEY_IN_LINE = /^That's money coming in, not spending.*(?:extra on top|lands in your bank)/s;
function moneyInFollowUp(c: Ctx, raw: string): string | undefined {
  const last = lastSent(c.state);
  if (!last || !recent(last.at, c.now) || !MONEY_IN_LINE.test(last.text)) return undefined;
  const t = normaliseText(raw).replace(/[?.!]+$/, '').trim();
  if (!CHANGE_ASK.test(t) || /\d/.test(t)) return undefined;
  const amount = parseMoney(last.text) ?? undefined;
  return moneyInCopy.changesNothing(amount, /lands in your bank/.test(last.text));
}

/**
 * Terra round 3 (S4, S5): "that 70 diesel was for the van job", "the diesel was for work": the spend it names (by its amount, or the newest
 * one still changeable with that thing in its words), said as "the £70 was for work", which the correction code takes out of their
 * spending (undo puts it back). None found: null, read as typed.
 */
function workCostNamed(c: Ctx, said: string, snap: Snapshot): string | null {
  const ref = workCostRef(said);
  if (!ref) return null;
  if (ref.amount) return `the £${ref.amount} was for work`;
  // (Terra round 4, H2: "that was for work tbh" names neither: the one spend the last change logged, today.)
  if (!ref.label) {
    const last = lastChangeToday(c, snap);
    return last.length === 1 ? `the ${formatExact(-last[0].amount as Pence)} was for work` : null;
  }
  const words = labelWords(ref.label ?? '');
  if (!words.length) return null;
  const hit = c.state.txns.map((t, i) => ({ t, i })).filter((x) => x.t.amount < 0 && correctable(c, x.t) && words.every((w) => spendWords(c, x.t).some((tk) => sameWord(tk, w))))
    .sort((a, b) => (a.t.date === b.t.date ? b.i - a.i : a.t.date < b.t.date ? 1 : -1))[0]?.t;
  return hit ? `the ${formatExact(-hit.amount as Pence)} was for work` : null;
}

/**
 * Terra round 3 (S4): "he sent it", "she paid me", "paid him", "how much does he owe me": the person is the one in the newest open split
 * (someone owes them) or the newest open owe (they owe someone), said again with the name ("Flatmate paid me", "paid Boss", "who owes
 * me"), so the split and owe code do the rest (with its undo). Only when that newest record has ONE person still to pay: with several,
 * who "he" is is not certain and the text is read as typed.
 */
function pronounNamed(c: Ctx, said: string): string | null {
  const read = pronounRead(said);
  if (!read) return null;
  if (read.kind === 'owed_list') return splitOn() && (c.state.splits ?? []).some((sp) => !sp.cancelledAt) ? 'who owes me' : null;
  if (read.kind === 'i_paid') {
    if (!oweOn()) return null;
    const open = (c.state.owes ?? []).filter((o) => o.status === 'open').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return open[0] ? `paid ${open[0].name}` : null;
  }
  if (!splitOn()) return null;
  const newest = (c.state.splits ?? []).filter((sp) => !sp.cancelledAt && sp.people.some((p) => p.status === 'open' || p.status === 'claimed'))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
  const owing = newest?.people.filter((p) => p.status === 'open' || p.status === 'claimed') ?? [];
  return owing.length === 1 ? `${owing[0].name} paid me` : null;
}

/** The one person still owing on the newest open split or owe-to-me, or undefined (several, or none). */
function oneOwing(c: Ctx): SplitPerson | undefined {
  const newest = (c.state.splits ?? []).filter((sp) => !sp.cancelledAt && sp.people.some((p) => p.status === 'open' || p.status === 'claimed'))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
  const owing = newest?.people.filter((p) => p.status === 'open' || p.status === 'claimed') ?? [];
  return owing.length === 1 ? owing[0] : undefined;
}

/**
 * Terra round 5 (F1): "he gave me 20 of it back", "she paid back half", "my cousin sent me 20 of it": part of what the one person still
 * owing owes, said again as "Cousin paid me £20" (half: of what is left), so the split code ticks it off (with its undo). Null otherwise.
 */
/**
 * Terra round 6 (G4): an owe said with a repayment plan, as the split code's owed sentence without the plan ("my grandson owes me £120 for
 * bike"); the plan is kept on `c` for the read-back (splitSay). Null when no plan is said, or the rest is no owe.
 */
function plannedOwe(c: Ctx, said: string): string | null {
  const plan = repayPlanOf(said);
  if (!plan) return null;
  const owe = lentWording(plan.rest) ?? (/^(?:my |our |the )?[a-z][a-z'-]* (?:still )?owes me (?:£?\d|a )/.test(plan.rest) ? plan.rest : null);
  if (owe) c.repayPlan = plan;
  return owe;
}

/**
 * Terra round 6 (G4): the split code's message, with a repayment plan said with the owe ("he's paying me back £20 a month") put on its
 * read-back, before the question: how to take each part off. The plan is said once; nothing about it is saved or scheduled.
 */
async function splitSay(c: Ctx, kind: OutboundKind, text: string): Promise<void> {
  const plan = c.repayPlan;
  if (plan && kind === 'question' && / owes you /.test(text)) {
    c.repayPlan = undefined;
    const fig = plan.each.replace(/^£/, '');
    return say(c, kind, splitCopy.beforeQuestion(text, splitCopy.repayPlanLine(plan.each, plan.unit, `${plan.who} paid ${fig} back`)));
  }
  return say(c, kind, text);
}

function partPaidNamed(c: Ctx, said: string): string | null {
  if (!splitOn()) return null;
  const p = oneOwing(c);
  if (!p) return null;
  const read = partPaidRead(said, p.name);
  if (!read) return null;
  const left = p.owedMinor - (p.paidMinor ?? 0);
  const amount = 'half' in read ? Math.round(left / 2) : parseMoney(read.amount);
  if (!amount || amount <= 0) return null;
  // ("Mate", "Friend": the split code reads them as a person only with "my" in front.)
  const who = isFamilyName(p.name) && !familyName(p.name) ? `my ${p.name.toLowerCase()}` : p.name;
  return `${who} paid me ${formatExact(amount as Pence)}`;
}

/**
 * Terra round 5 (F2): "and another 8 lol", "another one", "same again", "x2" straight after a spend was logged (nothing else since): one
 * more of that spend, said as "spent £8 on a cocktail" (the new figure when one is said). Null otherwise.
 */
function sameAgainNamed(c: Ctx, raw: string, said: string, snap: Snapshot): string | null {
  if (/\?/.test(raw)) return null;
  const again = sameAgainRead(said);
  if (!again || !isLastThing(c)) return null;
  const last = lastChangeToday(c, snap);
  const label = last.length === 1 ? itemLabel(c, last[0]) : undefined;
  if (!label) return null;
  return `spent ${again.amount ?? formatExact(-last[0].amount as Pence)} on ${label}${again.yesterday ? ' yesterday' : ''}`;
}

/** Terra round 5 (F2): the person's own spends logged today and still changeable, oldest first, each with the record that logged it. */
function todaysOwnSpends(c: Ctx, snap: Snapshot): { rec: UndoRecord; txn: Txn }[] {
  const out: { rec: UndoRecord; txn: Txn }[] = [];
  const tz = timeZoneFor(c.state.profile);
  for (const rec of c.state.undo ?? []) {
    if (rec.undone || recordLimit(c, rec) !== 'ok' || toLocalIsoDay(new Date(rec.at), tz) !== snap.today) continue;
    const made = rec.change.kind === 'spend' ? [rec.change.txn] : rec.change.kind === 'spends' ? rec.change.txns : [];
    for (const was of made) {
      const txn = c.state.txns.find((t) => t.id === was.id);
      if (txn && txn.amount < 0 && isOwnEntry(txn) && correctable(c, txn) && !out.some((o) => o.txn.id === txn.id)) out.push({ rec, txn });
    }
  }
  return out;
}

/** The spends that share the words of `label` (a plural either way: "cocktails" finds each "a cocktail"). */
function sameThing(c: Ctx, list: { rec: UndoRecord; txn: Txn }[], label: string): { rec: UndoRecord; txn: Txn }[] {
  const words = labelWords(label);
  return words.length ? list.filter((x) => words.every((w) => spendWords(c, x.txn).some((tk) => sameWord(tk, w)))) : [];
}

/**
 * Terra round 5 (F2): "the cocktails were actually 9 each", "they were 9 each", "both were 9": every spend of that thing logged today
 * gets the new amount (each its own undo). Only with two or more of them; one is an ordinary fix, read as before. A split's spend is
 * never changed on its own (as the one-spend fix).
 */
async function eachFixTurn(c: Ctx, said: string, snap: Snapshot): Promise<boolean> {
  const read = eachFixRead(said);
  if (!read) return false;
  const to = parseMoney(read.amount);
  if (!to || to <= 0 || to > threshold('amount_cap')) return false;
  const today = todaysOwnSpends(c, snap);
  const lastLabel = lastChangeToday(c, snap).map((t) => itemLabel(c, t)).find(Boolean);
  const label = read.label ?? lastLabel;
  if (!label) return false;
  const hits = sameThing(c, today, label).map((x) => x.txn);
  if (hits.length < 2 || hits.some((t) => (c.state.splits ?? []).some((sp) => sp.spendTxnId === t.id && !sp.cancelledAt))) return false;
  const from = hits.every((t) => t.amount === hits[0].amount) ? (-hits[0].amount as Pence) : undefined;
  const change = hits.filter((t) => -t.amount !== to);
  if (!change.length) { await say(c, 'reply', copy.alreadyThat({ what: `${formatExact(to)} each` })); return true; }
  for (const txn of change) {
    const after = { ...txn, amount: -to };
    c.state.txns = c.state.txns.map((t) => (t.id === txn.id ? after : t));
    if (c.state.flow?.type === 'same_payment' && c.state.flow.cashId === txn.id) c.state.flow = undefined;
    remember(c, { kind: 'txn_edit', what: 'amount', before: txn, after });
  }
  const shown = read.label ?? (labelWords(label).join(' ').replace(/(?<!s)$/, 's'));
  await say(c, 'reply', copy.changedEach({ count: hits.length, label: shown, ...(from !== undefined ? { from } : {}), to: to as Pence, figure: standing(c) }));
  return true;
}

/**
 * Terra round 5 (F2): "forget the second one", "delete the first cocktail", "the second one didn't happen", "scrap the last one": one of
 * the spends logged today by its place. Counted among the newest spend's thing when it was logged more than once ("dropped 8 on a
 * cocktail", "another one", then "forget the second one" is the second cocktail), else among today's spends. At least two to count
 * among; anything else is read as before.
 */
async function ordinalRemovalTurn(c: Ctx, said: string, snap: Snapshot): Promise<boolean> {
  const read = ordinalRemovalRead(said);
  if (!read) return false;
  let list = todaysOwnSpends(c, snap);
  if (read.label) list = sameThing(c, list, read.label);
  else {
    const newest = list[list.length - 1];
    const same = newest ? sameThing(c, list, itemLabel(c, newest.txn) ?? '') : [];
    if (same.length >= 2) list = same;
  }
  if (list.length < 2) return false;
  const pick = read.nth === 'last' ? list[list.length - 1] : list[read.nth - 1];
  if (!pick) return false;
  await undoOneSpend(c, pick.rec, pick.txn);
  return true;
}

/**
 * Terra round 3 (S5): the everyday spend shapes of brain/spendShapes.ts. "paid the flatmate 25 for the electric" with something open that
 * they owe the flatmate is that owe being paid (the owe code reads it), never a spend.
 */
function everydaySpend(c: Ctx, raw: string): string | null {
  const who = paidPersonWord(raw, normaliseText);
  if (who) {
    const name = (familyName(who) ?? who).toLowerCase();
    if ((c.state.owes ?? []).some((o) => o.status === 'open' && o.name.toLowerCase() === name)) return null;
  }
  return everydaySpendWording(raw, normaliseText);
}
/** Terra round 3 (S4): a new amount for a spend named by its thing, said as a fix ("the butcher was £12.40 not £14.20"). */
function namedSpendFix(raw: string, today: IsoDay): boolean {
  const cor = parseCorrection(raw, today);
  return cor?.type === 'amount' && !!cor.label && !!cor.explicit;
}
function namesLastSpend(c: Ctx, fix: TxnCorrection, snap: Snapshot): boolean {
  if (fix.type !== 'amount' || !fix.label) return false;
  const said = labelWords(fix.label);
  return said.length > 0 && lastChangeToday(c, snap).filter((t) => said.every((w) => spendWords(c, t).some((tk) => sameWord(tk, w)))).length === 1;
}
/** Fix round 5 (H1): the words of a label as said ("the lunch", "my coffee"): lower case, letters only, no "the" / "a" / "my". */
function labelWords(label: string): string[] {
  return label.toLowerCase().replace(/'/g, '').split(/[^a-z]+/).filter((w) => w && !/^(?:an?|the|my|some|of|on|for)$/.test(w));
}
/** The words a spend goes by: the person's own words for it and its description. */
function spendWords(c: Ctx, t: Txn): string[] {
  return `${itemLabel(c, t) ?? ''} ${t.description}`.toLowerCase().replace(/'/g, '').split(/[^a-z]+/).filter(Boolean);
}
/**
 * Fix round 5 (H1): the person's own spends in the LAST change (a spend, two or three logged together, a change to one, or a split's spend;
 * every record the last turn left), as they are now, when that change was made today (the person's day), is still in the undo window and is not undone. Else none.
 */
function lastChangeToday(c: Ctx, snap: Snapshot): Txn[] {
  const list = c.state.undo ?? [];
  const rec = list[list.length - 1];
  if (!rec || rec.undone || recordLimit(c, rec) !== 'ok') return [];
  if (toLocalIsoDay(new Date(rec.at), timeZoneFor(c.state.profile)) !== snap.today) return [];
  // (One turn can leave two records: "£12 lunch and £5 coffee" with the bank's £12 Pret logs the coffee, then the lunch. Both are the last thing.)
  const prev = list[list.length - 2];
  const turn = prev?.withNext && prev.at === rec.at && !prev.undone ? [prev, rec] : [rec];
  const ids = turn.flatMap(({ change: ch }) => (ch.kind === 'spend' ? [ch.txn.id] : ch.kind === 'spends' ? ch.txns.map((t) => t.id) : ch.kind === 'txn_edit' ? [ch.after.id]
    : ch.kind === 'split_new' && ch.txn ? [ch.txn.id] : []));
  return [...new Set(ids)].map((id) => c.state.txns.find((t) => t.id === id)).filter((t): t is Txn => !!t && t.amount < 0 && isOwnEntry(t));
}

/** `line` is said when it is not a correction in this place (`pass`: route it as usual instead); `ask`: it is said even for a bare sentence (it names the likely item). */
type Found = { txn: Txn } | { line: string; pass?: true; ask?: true; /** Merge M3 (MR1b F3): the spend the ask names. */ likely?: Txn };

/** Which payment a correction is about: the one named by its amount (the newest such), else the one Stash just changed. */
function findItem(c: Ctx, fix: TxnCorrection, snap: Snapshot, pin?: string): Found {
  const { state } = c;
  // (The answer to "What should it be?": about the one payment just put back, named by the flow, never found again.)
  if (pin !== undefined) {
    const txn = state.txns.find((t) => t.id === pin);
    return txn ? { txn } : { line: copy.alreadyGone() };
  }
  const ref = fix.type === 'amount' ? fix.from : fix.amount;
  const categoryNow = (t: Txn): Category | undefined => snap.analysis.txns.find((x) => x.id === t.id)?.category ?? t.category;
  const from = fix.type === 'category' ? fix.from : undefined;
  // Fix round 4 (H-5): "the lunch was £14 not £12" names the spend by its label: the newest of the person's own spends still in the undo
  // window with that label (and that amount, when one is said). None: not a correction of anything, routed as usual; outside the window
  // or with an older one only, nothing changes and the person is asked.
  // Fix round 5 (H1, M5): a new amount changes a spend only when that spend is in the LAST change (nothing else logged or changed since)
  // and that change was made TODAY (the person's day). "the lunch was £14" names it by its label, whole words only; "£15 not £12" by its
  // amount. Anything less sure changes nothing: a plain sentence is read as it would be without this reader (a new spend where it reads
  // as one); a sentence that says it is a correction gets one line naming the spend it found, and nothing changes.
  if (fix.type === 'amount') {
    const lastOnes = lastChangeToday(c, snap);
    if (fix.label || fix.from !== undefined) {
      const said = fix.label ? labelWords(fix.label) : [];
      if (fix.label && said.length === 0) return { line: '', pass: true };
      const fits = (t: Txn): boolean => (fix.from === undefined || t.amount === -fix.from)
        && (!fix.label || said.every((w) => spendWords(c, t).some((tk) => sameWord(tk, w))));
      const hits = lastOnes.filter(fits);
      if (hits.length === 1) return { txn: hits[0] };
      if (hits.length > 1) return { line: copy.whichAmount(hits.slice(0, 3).map((t) => ({ amount: -t.amount, label: itemLabel(c, t) }))), ask: true };
      if (fix.label && !fix.explicit) return { line: '', pass: true };
      // (L2: an older one is named as it is, never "I can't find one".)
      const older = state.txns.map((t, i) => ({ t, i })).filter((x) => x.t.amount < 0 && fits(x.t) && (!fix.label || isOwnEntry(x.t)))
        .sort((a, b) => (a.t.date === b.t.date ? b.i - a.i : a.t.date < b.t.date ? 1 : -1))[0]?.t;
      if (older) {
        // Terra round 3 (S4): a spend they logged with Stash, named by its thing, still in the undo window ("I made a mistake earlier, the
        // butcher was £12.40 not £14.20" with other texts since): named by thing AND its old amount, it is certain and changes (undo puts it
        // back); named by thing only, one yes / no ("Do you mean the £14.20 on butcher? Reply yes to make it £12.40"). Never a second spend.
        if (fix.label && fix.explicit && isOwnEntry(older) && correctable(c, older) && older.date === snap.today) {
          const twins = state.txns.filter((t) => t.id !== older.id && t.amount < 0 && fits(t) && isOwnEntry(t) && correctable(c, t));
          if (twins.length === 0) return fix.from !== undefined ? { txn: older } : { line: copy.onlyLastToday({ amount: -older.amount, label: itemLabel(c, older) }), ask: true, likely: older };
        }
        const line = isOwnEntry(older) ? copy.onlyLastToday({ amount: -older.amount, label: itemLabel(c, older) }) : copy.bankIsTheBanks({ amount: -older.amount, what: 'amount' });
        return { line, ask: true };
      }
      return fix.label ? { line: '', pass: true } : { line: copy.noSuchPayment({ amount: fix.from as Pence }) };
    }
  }
  if (ref !== undefined) {
    // Newest first: by day, then the later one in the list. FAIL-SAFE: a payment from the reviewed past or older than the window is not
    // touched, even when it is the only one with that amount.
    const same = state.txns.map((t, i) => ({ t, i })).filter((x) => x.t.amount === -ref)
      .sort((a, b) => (a.t.date === b.t.date ? b.i - a.i : a.t.date < b.t.date ? 1 : -1));
    const ok = same.filter((x) => correctable(c, x.t));
    // "the £12 was for food, not transport": only a payment that IS in the category it is said not to be can be the one. None: nothing is
    // changed and the person is asked; several: the newest.
    const named = from ? ok.filter((x) => categoryNow(x.t) === from) : ok;
    if (named.length) return { txn: named[0].t };
    if (ok.length && from) return { line: copy.noneInCategory({ amount: ref, category: from }) };
    const reviewed = lastReviewDay(c);
    if (same.length && reviewed !== undefined && same[0].t.date <= reviewed) return { line: copy.beforeReview() };
    // "the £650 is rent" with no £650 payment at all is a statement or an answer, not a correction of anything: it is routed as it always was.
    // (Only "the £12 should be £15" says it is a correction, so only that gets "I can't find one".)
    return same.length === 0 && fix.type !== 'amount' ? { line: '', pass: true } : { line: copy.noSuchPayment({ amount: ref }) };
  }
  const list = state.undo ?? [];
  const newest = list[list.length - 1];
  if (!newest || recordLimit(c, newest) === 'old') return { line: copy.nothingToChange() };
  if (recordLimit(c, newest) === 'review') return { line: copy.beforeReview() };
  const ch = newest.change;
  // The likely one, named when "that" is not certain.
  const likely = (): Found => {
    const own = [...state.txns].reverse().find((t) => isOwnEntry(t) && correctable(c, t) && t.type === 'cash_manual');
    // (Merge M4, MR2b N10: the last change was no spend, so a yes could not be about it: the plain "which one" line, no yes / no ask.)
    // (Open items, 19 Nov, MR2b N14 e: a new amount for a split's spend says how a split is changed; any other new amount gets an amount
    // example, never "the £48 was food".)
    const split = own && fix.type === 'amount' ? (state.splits ?? []).find((sp) => sp.spendTxnId === own.id && !sp.cancelledAt) : undefined;
    if (own && split) return { line: splitCopy.splitSpendFixed({ amount: -own.amount as Pence, label: split.label, names: split.people.map((p) => p.name), currency: split.currency }) };
    return { line: copy.whichOne(own ? { amount: -own.amount, label: itemLabel(c, own), ...(fix.type === 'amount' ? { to: fix.to } : {}) } : {}), ask: true };
  };
  if (!newest.undone && (ch.kind === 'spend' || ch.kind === 'txn_edit')) {
    const id = ch.kind === 'spend' ? ch.txn.id : ch.after.id;
    const txn = state.txns.find((t) => t.id === id);
    if (!txn) return { line: copy.alreadyGone() };
    // Fix round 5 (H1): a new amount for the last thing only when it was logged today; yesterday's stays as it is.
    if (fix.type === 'amount' && !lastChangeToday(c, snap).some((t) => t.id === txn.id)) {
      return { line: copy.onlyLastToday({ amount: -txn.amount, label: itemLabel(c, txn) }) };
    }
    // FAIL-SAFE: "make that £15" / "that was rent" is about the last thing that happened. With anything since, which one is not certain.
    if (!isLastThing(c) || (from && categoryNow(txn) !== from)) return { line: copy.whichOne({ amount: -txn.amount, label: itemLabel(c, txn) }), ask: true, likely: txn };
    return { txn };
  }
  // The last thing was not one payment (an answer, a goal, or it was undone): which one "that" is is not certain. Name the likely one.
  return likely();
}

const KIND_CATEGORY: Partial<Record<CorrectionKind, Category>> = { rent: 'Housing', bill: 'Bills', savings: 'Savings' };

/** Applies one correction to one payment. Returns false to let the text be routed as usual (a bare sentence with nothing to change). */
async function fixItem(c: Ctx, fix: TxnCorrection, snap: Snapshot, pin?: string): Promise<boolean> {
  const { state } = c;
  // "make that savings" would take it out of spending without saying so: it is the same as "that was a transfer to my savings".
  if (fix.type === 'category' && fix.to === 'Savings') fix = { type: 'kind', kind: 'savings', ...(fix.amount !== undefined ? { amount: fix.amount } : {}), explicit: fix.explicit };
  const found = findItem(c, fix, snap, pin);
  if ('line' in found) {
    // (Open items, 19 Nov, MR2b N12: "the holiday was £15" just after "add £20 to holiday": that was money into a goal, not a spend. Never
    // a £15 "holiday" spend: one line says how to change it.)
    if (fix.type === 'amount' && fix.label && !pin) {
      const into = [...(state.undo ?? [])].reverse().find((r) => !r.undone && r.change.kind === 'goal_add' && recent(r.at, c.now, OPEN_QUESTION_MS)
        && sameWord(normaliseText(r.change.goalName), normaliseText(fix.label ?? '').replace(/^(?:the|my)\s+/, '')));
      if (into && into.change.kind === 'goal_add') { await say(c, 'reply', copy.goalAddNotSpend({ amount: into.change.amount, name: into.change.goalName })); return true; }
    }
    if (found.pass || (!fix.explicit && !found.ask)) return false;
    // Merge M3 (MR1b F3): a new amount for the spend Stash thinks is meant: asked as a yes / no ("Reply yes to make it £15"), whose yes
    // (or "the £12 was £15", "change the lunch to £15") changes that one spend, once. Never a second spend, never a summed amount.
    const likely = found.ask && fix.type === 'amount' && found.likely && isOwnEntry(found.likely) && -found.likely.amount !== fix.to ? found.likely : undefined;
    if (likely && fix.type === 'amount') {
      const was = -likely.amount as Pence;
      state.flow = { type: 'redo', at: nowIso(c), left: copy.staysAt({ amount: was }), was, item: { kind: 'amount', from: was, txnId: likely.id, to: fix.to } };
      await say(c, 'question', copy.whichOneTo({ amount: was, label: itemLabel(c, likely), to: fix.to }));
      return true;
    }
    await say(c, 'reply', found.line);
    return true;
  }
  const txn = found.txn;
  const amount = -txn.amount;
  const label = itemLabel(c, txn);
  const put = async (after: Txn, what: 'amount' | 'category' | 'kind' | 'day'): Promise<void> => {
    state.txns = state.txns.map((t) => (t.id === txn.id ? after : t));
    // "Is that the £12 Pret from the bank?" was about the old figure or day: it is not asked about this one any more.
    if (what === 'amount' || what === 'day') if (state.flow?.type === 'same_payment' && state.flow.cashId === txn.id) state.flow = undefined;
    remember(c, { kind: 'txn_edit', what, before: txn, after });
  };
  const revert = (): void => { state.txns = state.txns.map((t) => (t.id === txn.id ? txn : t)); if (state.undo) state.undo.pop(); };

  switch (fix.type) {
    case 'amount': {
      if (!isOwnEntry(txn)) { await say(c, 'reply', copy.bankIsTheBanks({ amount, what: 'amount' })); return true; }
      // Fix round 4 (M-3): the spend of a split someone still owes on: never changed on its own (the split would still say the old
      // shares). Nothing changes; one line says how.
      const split = (state.splits ?? []).find((sp) => sp.spendTxnId === txn.id && !sp.cancelledAt);
      if (split) { await say(c, 'reply', splitCopy.splitSpendFixed({ amount, label: split.label, names: split.people.map((p) => p.name), currency: split.currency })); return true; }
      if (fix.to > threshold('amount_cap')) { await say(c, 'reply', afford.amountTooLarge()); return true; }
      if (fix.to === amount) { await say(c, 'reply', copy.alreadyThat({ what: formatExact(amount) })); return true; }
      await put({ ...txn, amount: -fix.to }, 'amount');
      await say(c, 'reply', copy.changedAmount({ label, from: amount, to: fix.to, figure: standing(c) }));
      return true;
    }
    case 'category': {
      const now = snap.analysis.txns.find((t) => t.id === txn.id)?.category ?? txn.category ?? 'Other';
      if (now === fix.to) { await say(c, 'reply', copy.alreadyThat({ what: `under ${fix.to}` })); return true; }
      await put({ ...txn, category: fix.to }, 'category');
      // An answer the person gave before about this payee can outrank a category set on one payment: then it did not change, and it says so.
      if (refresh(state, c.now).analysis.txns.find((t) => t.id === txn.id)?.category !== fix.to) {
        revert();
        await say(c, 'reply', copy.cantChangeThatOne({ amount }));
        return true;
      }
      await say(c, 'reply', copy.changedCategory({ amount, label, from: now, to: fix.to }));
      return true;
    }
    case 'kind': {
      const seen = snap.analysis.txns.find((t) => t.id === txn.id) ?? txn;
      if (!isDiscretionarySpend(seen, obligationTxnIds(snap.analysis))) {
        // Not counted as spending already: either the person's own earlier answer / this kind of change, or a bill Stash already sets aside.
        // (Re-typing a detected bill would take it out of the week's set-aside and make the week look bigger: never done.)
        await say(c, 'reply', seen.type === 'transfer_own' || seen.category === 'Savings' || seen.amount >= 0 ? copy.alreadyNotSpending({ amount }) : copy.alreadyABill({ amount }));
        return true;
      }
      const category = KIND_CATEGORY[fix.kind] ?? txn.category;
      await put({ ...txn, type: 'transfer_own', ...(category ? { category } : {}) }, 'kind');
      const after = refresh(state, c.now);
      const still = after.analysis.txns.find((t) => t.id === txn.id);
      if (still && isDiscretionarySpend(still, obligationTxnIds(after.analysis))) {
        revert();
        await say(c, 'reply', copy.cantChangeThatOne({ amount }));
        return true;
      }
      await say(c, 'reply', copy.takenOutOfSpending({ amount, label, kind: fix.kind, figure: copy.todayLine(after.day) }));
      return true;
    }
    case 'day': {
      if (!isOwnEntry(txn)) { await say(c, 'reply', copy.bankIsTheBanks({ amount, what: 'day' })); return true; }
      const reviewed = lastReviewDay(c);
      if (fix.day < snap.plan.countFrom || (reviewed !== undefined && fix.day <= reviewed) || fix.day > snap.today) {
        await say(c, 'reply', copy.dayNotAllowed());
        return true;
      }
      const word = fix.word === 'today' || fix.word === 'yesterday' ? fix.word : fix.word.replace(/^./, (ch) => ch.toUpperCase());
      if (fix.day === txn.date) { await say(c, 'reply', copy.alreadyThat({ what: fix.word === 'today' || fix.word === 'yesterday' ? fix.word : `on ${word}` })); return true; }
      await put({ ...txn, date: fix.day }, 'day');
      await say(c, 'reply', copy.changedDay({ amount, label, word, figure: standing(c) }));
      return true;
    }
  }
}
