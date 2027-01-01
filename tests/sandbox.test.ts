import { expect, test } from 'vitest';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate } from '../src/scenarios/build';
import { blankSetup, cardsLeft, hasDoomsday, setupFromTemplate, templateFromSetup } from '../src/scenarios/sandbox';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';

const deck = parseDecklist(DEFAULT_LIST_TEXT);

test('the blank start: Doomsday paid for with three lands, one open, 20 life, storm 1, free to pass', () => {
  const s = blankSetup(deck);
  expect(s.battlefield).toEqual([
    { name: 'Underground Sea', tapped: true }, { name: 'Underground Sea', tapped: true },
    { name: 'Underground Sea', tapped: true }, { name: 'Underground Sea', tapped: false },
  ]);
  expect([s.life, s.storm, s.passTurn, s.hand, s.graveyard, s.interaction]).toEqual([20, 1, true, [], [], []]);
  expect(Object.values(s.mana).every((n) => n === 0)).toBe(true);
});

test('with no land that makes blue or black, the blank start takes fetch lands next, then any land', () => {
  const s = blankSetup(parseDecklist('4 Doomsday\n2 Polluted Delta\n20 Plains\n34 Brainstorm'));
  expect(s.battlefield.map((c) => c.name)).toEqual(['Polluted Delta', 'Polluted Delta', 'Plains', 'Plains']);
});

test('cards left: the list minus the setup and the Doomsday on the stack', () => {
  const s = { ...blankSetup(deck), hand: ["Thassa's Oracle"] };
  const left = cardsLeft(s, deck);
  expect(left.get("Thassa's Oracle")).toBe(1);
  expect(left.get('Doomsday')).toBe(3);
  expect(left.get('Underground Sea')).toBeUndefined();
});

test('a setup deals from the list: an Oracle in hand leaves one for the pile', () => {
  const s = { ...blankSetup(deck), hand: ["Thassa's Oracle"] };
  const r = buildFromTemplate(templateFromSetup(s), deck, 7);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  const pool = [...r.state.zones.library, ...r.state.zones.graveyard].filter((c) => c.name === "Thassa's Oracle");
  expect(pool).toHaveLength(1);
  expect(r.state.zones.stack.map((c) => c.name)).toEqual(['Doomsday']);
  expect(r.references).toEqual([]);
  expect(r.state.canPass).toBe(true);
  expect(r.state.oppHand).toEqual([]);
});

test('an opponent holding something reaches the game', () => {
  const r = buildFromTemplate(templateFromSetup({ ...blankSetup(deck), interaction: ['daze', 'force'] }), deck, 1);
  expect(r.ok && r.state.oppHand).toEqual(['daze', 'force']);
});

test('a drill spot copies over', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's07')!;
  const s = setupFromTemplate(t);
  expect(s.hand).toEqual(t.hand);
  expect(s.battlefield).toEqual(t.battlefield.map((c) => ({ name: c.name, tapped: c.tapped ?? false })));
  expect([s.life, s.storm, s.passTurn, s.interaction]).toEqual([t.life, t.storm, true, ['daze']]);
});

test('a list needs Doomsday for the sandbox', () => {
  expect(hasDoomsday(deck)).toBe(true);
  expect(hasDoomsday(parseDecklist('4 Brainstorm\n56 Island'))).toBe(false);
});
