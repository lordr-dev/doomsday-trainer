import { expect, test } from 'vitest';
import { triggerDevotion } from '../src/engine/coach';
import { stateWith } from './helpers';

const ORACLE = "Thassa's Oracle";
const trigger = { id: 'o:enters', name: `${ORACLE} trigger`, tapped: false, kind: 'trigger' as const, source: 'o', script: '' };

test('an Oracle still to enter adds its UU, from the hand or the stack', () => {
  expect(triggerDevotion(stateWith({ hand: [ORACLE] }))).toBe(2);
  expect(triggerDevotion(stateWith({ stack: [ORACLE] }))).toBe(2);
});

test('with its trigger waiting, the Oracle on the battlefield is counted once', () => {
  const s = stateWith({ battlefield: [ORACLE] });
  s.zones.stack.push(trigger);
  expect(triggerDevotion(s)).toBe(2);
});

test('an Oracle already on the battlefield counts with the next one', () => {
  expect(triggerDevotion(stateWith({ battlefield: [ORACLE], hand: [ORACLE] }))).toBe(4);
});

test('with removal waiting, the next Oracle will be gone when the trigger resolves', () => {
  expect(triggerDevotion(stateWith({ hand: [ORACLE] }, { oppHand: ['removal'] }))).toBe(0);
});
