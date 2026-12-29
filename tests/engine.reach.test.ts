import { describe, expect, test } from 'vitest';
import { reduce, type Action } from '../src/actions';
import { canStillWin, createSearch, legalActions, shuffledByChoice } from '../src/engine/reach';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import type { ScenarioTemplate } from '../src/scenarios/types';
import { stateWith } from './helpers';
import { deckFor, playLine } from './lines';

const byId = (id: string) => STARTER_SCENARIOS.find((t) => t.id === id)!;
const afterLock = (t: ScenarioTemplate, pile: string[]) => playLine(t, [`pile ${pile.join('|')}`], deckFor(t, pile));
const S04_DEAD = ['Force of Will', 'Daze', "Thassa's Oracle", 'Brainstorm', 'Consider'];

describe('every starter drill', () => {
  for (const t of STARTER_SCENARIOS) {
    t.references.forEach((ref, ri) => {
      test(`${t.id} answer ${ri + 1}: can still win right after lock-in`, () => {
        expect(canStillWin(afterLock(t, ref.pile))).toBe('win');
      });
      test(`${t.id} answer ${ri + 1}: never a false "can't win" along the line`, () => {
        const play = ref.play ?? [];
        expect(play.length).toBeGreaterThan(0);
        for (let n = 1; n <= play.length; n++) {
          const s = playLine(t, play.slice(0, n), deckFor(t, ref.pile));
          if (s.pending || s.outcome) continue;
          expect(canStillWin(s), `after step ${n}: ${play[n - 1]}`).toBe('win');
        }
      });
    });
  }
});

test("s06: cracking the Diamond with Consider in hand leaves no win", () => {
  const t = byId('s06');
  const ref = t.references[0]!;
  const s = playLine(t, [ref.play![0]!, 'cycle Street Wraith', 'resolve', "cast Lion's Eye Diamond", 'resolve', "crack Lion's Eye Diamond U"], deckFor(t, ref.pile));
  expect(canStillWin(s)).toBe('none');
});

test("s04: a pile with nothing to dig with can't win, right after lock-in", () => {
  expect(canStillWin(afterLock(byId('s04'), S04_DEAD))).toBe('none');
});

test('a tiny budget gives unknown', () => {
  const t = byId('s13');
  expect(canStillWin(afterLock(t, t.references[0]!.pile), [], 3)).toBe('unknown');
});

test('the search pauses and resumes', () => {
  const t = byId('s13');
  const search = createSearch(afterLock(t, t.references[0]!.pile));
  let paused = 0;
  let r = search.run(0);
  while (r === undefined) { paused++; r = search.run(0); }
  expect(paused).toBeGreaterThan(0);
  expect(r).toBe('win');
});

describe('shuffledByChoice', () => {
  test("true for choosing to shuffle at Ponder", () => {
    const s = stateWith({ hand: ['Ponder'], battlefield: ['Island'], library: ['A', 'B', 'C', 'D'] }, { pileLocked: true });
    const cast = reduce(s, { type: 'cast', id: s.zones.hand[0]!.id });
    const choosing = reduce(cast, { type: 'resolveTop' });
    expect(choosing.pending?.options).toContain('shuffle');
    const a: Action = { type: 'choose', picks: ['shuffle'] };
    expect(shuffledByChoice(choosing, a, reduce(choosing, a))).toBe(true);
  });
  test("false for the opponent's Surgical Extraction", () => {
    const t = byId('s11');
    const s = afterLock(t, t.references[0]!.pile);
    expect(s.zones.stack.at(-1)?.kind).toBe('opponent');
    const a: Action = { type: 'resolveTop' };
    const after = reduce(s, a);
    expect(after.seed).not.toBe(s.seed);
    expect(shuffledByChoice(s, a, after)).toBe(false);
  });
  test('false when the library has one distinct card, so order cannot matter', () => {
    const s = stateWith({ hand: ['Ponder'], battlefield: ['Island'], library: ['A', 'A', 'A', 'A'] }, { pileLocked: true });
    const choosing = reduce(reduce(s, { type: 'cast', id: s.zones.hand[0]!.id }), { type: 'resolveTop' });
    const a: Action = { type: 'choose', picks: ['shuffle'] };
    expect(shuffledByChoice(choosing, a, reduce(choosing, a))).toBe(false);
  });
});

test('legalActions never includes Cast anyway', () => {
  const t = byId('s04');
  const s = afterLock(t, S04_DEAD);
  expect(legalActions(s).length).toBeGreaterThan(0);
  expect(legalActions(s).some((a) => 'force' in a && a.force)).toBe(false);
});
