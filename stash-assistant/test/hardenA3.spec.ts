// Hardening A3 (LLM-2): the model cannot say yes, no or pick an option for the person, and a missing confidence cannot act.
import { describe, expect, it } from 'vitest';
import { verifyLlm } from '../src/brain/router';
import { parseClassification } from '../src/brain/prompt';
import { yesNoOf } from '../src/brain/rules';
import type { IntentResult, Question } from '../src/types';

const today = '2026-11-10';
const q = { id: 'q1', options: [{ key: '1', label: 'Wages', effect: {} }, { key: '2', label: 'Someone paying me back', effect: {} }] } as unknown as Question;
const llm = (intent: object, confidence = 0.7): IntentResult => ({ intent: intent as IntentResult['intent'], confidence, source: 'llm' });

describe('A3: verifyLlm', () => {
  it("takes the model's yes or no only when the text says it", () => {
    expect(verifyLlm(llm({ type: 'confirm' }), 'hmm my brother sends me that sometimes lol', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'confirm' }), 'well sort of, depends on the month', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'decline' }), 'whatever you think', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'confirm' }), 'yes but not that one', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'confirm' }), 'yeah go on then', today, q)?.intent).toEqual({ type: 'confirm' });
    expect(verifyLlm(llm({ type: 'decline' }), 'nah not now mate', today, q)?.intent).toEqual({ type: 'decline' });
    // A no read as a yes is refused.
    expect(verifyLlm(llm({ type: 'confirm' }), 'nah not now mate', today, q)).toBeNull();
  });

  it('takes an option only when the waiting question lists it and the text names it', () => {
    expect(verifyLlm(llm({ type: 'answer', optionKey: '1' }), 'my wages', today, q)?.intent).toMatchObject({ type: 'answer', optionKey: '1' });
    expect(verifyLlm(llm({ type: 'answer', optionKey: '2' }), 'option 2 please', today, q)?.intent).toMatchObject({ optionKey: '2' });
    expect(verifyLlm(llm({ type: 'answer', optionKey: '1' }), 'hmm not sure really', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'answer', optionKey: '4' }), '4', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'answer', optionKey: '1' }), 'wages', today, undefined)).toBeNull();
  });

  it('drops free text the person did not type', () => {
    expect(verifyLlm(llm({ type: 'answer', freeText: 'it is my salary' }), 'from work', today, q)).toBeNull();
    expect(verifyLlm(llm({ type: 'answer', optionKey: '1', freeText: 'salary' }), 'wages', today, q)?.intent).toEqual({ type: 'answer', optionKey: '1' });
    expect(verifyLlm(llm({ type: 'answer', freeText: 'my mum paying me back' }), "it's my mum paying me back", today, q)?.intent)
      .toEqual({ type: 'answer', freeText: 'my mum paying me back' });
  });

  it('yesNoOf reads only plain yes and no', () => {
    expect(yesNoOf('yes')).toBe('confirm');
    expect(yesNoOf('Yeah sure, go for it')).toBe('confirm');
    expect(yesNoOf('nope')).toBe('decline');
    expect(yesNoOf('maybe')).toBeNull();
    expect(yesNoOf('ok but only half')).toBeNull();
  });
});

describe('A3: a missing confidence', () => {
  it('is 0 for an intent that acts, 0.7 for one that only answers', () => {
    expect(parseClassification('{"intent":{"type":"confirm"}}')?.confidence).toBe(0);
    expect(parseClassification('{"type":"log_spend","amount":500}')?.confidence).toBe(0);
    expect(parseClassification('{"intent":{"type":"pause"}}')?.confidence).toBe(0);
    expect(parseClassification('{"intent":{"type":"spend_today"}}')?.confidence).toBe(0.7);
    expect(parseClassification('{"type":"help"}')?.confidence).toBe(0.7);
    expect(parseClassification('{"intent":{"type":"confirm"},"confidence":0.9}')?.confidence).toBe(0.9);
  });
});
