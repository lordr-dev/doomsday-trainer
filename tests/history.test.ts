import { expect, test } from 'vitest';
import { applyAction, initHistory, resetHistory, undo } from '../src/history';
import { names, stateWith } from './helpers';

test('undo restores previous', () => {
  const h = initHistory(stateWith({ library: ['A', 'B'] }));
  const h1 = applyAction(h, { type: 'draw' });
  expect(names(undo(h1).present.zones.hand)).toEqual([]);
});

test('undo after lockPile restores zones and life', () => {
  const s = stateWith({ library: ['A', 'B', 'C', 'D', 'E', 'F'], graveyard: ['G'], stack: ['Doomsday'] }, { life: 18 });
  const h = applyAction(initHistory(s), { type: 'lockPile', pile: s.zones.library.slice(1, 6).map((c) => c.id) });
  expect(h.present.life).toBe(9);
  const back = undo(h).present;
  expect(back).toEqual(s);
});

test('reset returns initial', () => {
  const s = stateWith({ library: ['A', 'B'] });
  const h = applyAction(applyAction(initHistory(s), { type: 'draw' }), { type: 'draw' });
  const r = resetHistory(h);
  expect(r.present).toEqual(s);
  expect(r.past).toEqual([]);
});

test('undo on empty past is a no-op', () => {
  const h = initHistory(stateWith({}));
  expect(undo(h)).toBe(h);
});

test('history keeps each move beside its state: undo drops it, reset clears them', async () => {
  const { buildFromTemplate } = await import('../src/scenarios/build');
  const { parseDecklist } = await import('../src/decklist');
  const { DEFAULT_LIST_TEXT } = await import('../src/defaultList');
  const { STARTER_SCENARIOS } = await import('../src/scenarios/starter');
  const { applyAction, initHistory, resetHistory, undo } = await import('../src/history');
  const r = buildFromTemplate(STARTER_SCENARIOS[0]!, parseDecklist(DEFAULT_LIST_TEXT));
  if (!r.ok) throw new Error('no build');
  let h = initHistory(r.state);
  expect(h.actions).toEqual([]);
  h = applyAction(h, { type: 'counter', field: 'life', delta: -1 });
  h = applyAction(h, { type: 'counter', field: 'storm', delta: 1 });
  expect(h.actions.map((a) => a.type)).toEqual(['counter', 'counter']);
  expect(h.actions).toHaveLength(h.past.length);
  h = undo(h);
  expect(h.actions).toEqual([{ type: 'counter', field: 'life', delta: -1 }]);
  expect(resetHistory(h).actions).toEqual([]);
});
