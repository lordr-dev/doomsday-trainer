import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { mainMoves } from '../src/engine/coach';
import { castCheck } from '../src/engine/play';
import { canStillWin } from '../src/engine/reach';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import type { GameState } from '../src/state';
import { stateWith } from './helpers';
import { deckFor, playLine } from './lines';

const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
const NO_SPELL = 'Daze needs a spell on the stack to target.';

test('Daze cannot be cast with nothing on the stack', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Island'] });
  expect(castCheck(s, id(s, 'hand', 'Daze'), 'alt').problems).toContain(NO_SPELL);
  expect(() => reduce(s, { type: 'cast', id: id(s, 'hand', 'Daze'), mode: 'alt', returnId: id(s, 'battlefield', 'Island') })).toThrow(NO_SPELL);
  expect(mainMoves(s, id(s, 'hand', 'Daze')).map((m) => m.label)).not.toContain('Cast free (return an Island)');
});

test('a trigger or an ability is not a spell: Daze still has no target', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Island'] });
  s.zones.stack.push({ id: 'c1', name: 'Street Wraith: cycling', tapped: false, kind: 'trigger' });
  expect(castCheck(s, id(s, 'hand', 'Daze'), 'alt').problems).toContain(NO_SPELL);
});

test('Force of Will needs a spell too; an opponent spell counts', () => {
  const s = stateWith({ hand: ['Force of Will', 'Brainstorm'], battlefield: ['Island'] });
  expect(castCheck(s, id(s, 'hand', 'Force of Will'), 'alt').problems).toContain('Force of Will needs a spell on the stack to target.');
  s.zones.stack.push({ id: 'o1', name: 'Swords to Plowshares', tapped: false, kind: 'opponent' });
  expect(castCheck(s, id(s, 'hand', 'Force of Will'), 'alt').ok).toBe(true);
});

test('the coach aims a counterspell at the topmost spell, under a trigger', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Island'] });
  s.zones.stack.push({ id: 'o1', name: 'Swords to Plowshares', tapped: false, kind: 'opponent' });
  s.zones.stack.push({ id: 'c1', name: 'Street Wraith: cycling', tapped: false, kind: 'trigger' });
  const free = mainMoves(s, id(s, 'hand', 'Daze')).find((m) => m.label.startsWith('Cast free'))!;
  expect(free.action).toEqual(expect.objectContaining({ targetId: 'o1' }));
});

test('a cast aimed at a trigger is refused', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Island'] });
  s.zones.stack.push({ id: 'o1', name: 'Swords to Plowshares', tapped: false, kind: 'opponent' });
  s.zones.stack.push({ id: 'c1', name: 'Street Wraith: cycling', tapped: false, kind: 'trigger' });
  expect(() => reduce(s, { type: 'cast', id: id(s, 'hand', 'Daze'), mode: 'alt', returnId: id(s, 'battlefield', 'Island'), targetId: 'c1' })).toThrow("Daze can't target Street Wraith: cycling.");
});

test('s05: the pile that only won by casting Daze at nothing is now a dead end', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's05')!;
  const pile = ["Thassa's Oracle", 'Street Wraith', 'Daze', 'Force of Will', 'Brainstorm'];
  expect(canStillWin(playLine(t, [`pile ${pile.join('|')}`], deckFor(t, pile)))).toBe('none');
});

test('with nothing to target, the target is the only reason given', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Island'] });
  expect(castCheck(s, id(s, 'hand', 'Daze')).problems).toEqual([NO_SPELL]);
  expect(castCheck(s, id(s, 'hand', 'Daze'), 'alt').problems).toEqual([NO_SPELL]);
});
