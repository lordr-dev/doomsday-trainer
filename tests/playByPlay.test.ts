import { expect, test } from 'vitest';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { applyAction, initHistory, undo, type History } from '../src/history';
import { playByPlay } from '../src/playByPlay';
import { buildFromTemplate } from '../src/scenarios/build';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';

function s01(): History {
  const r = buildFromTemplate(STARTER_SCENARIOS.find((t) => t.id === 's01')!, parseDecklist(DEFAULT_LIST_TEXT));
  if (!r.ok) throw new Error('no build');
  return initHistory(r.state);
}

test('the hand tools each get a line', () => {
  let h = s01();
  const ritual = h.present.zones.graveyard[0]!;
  const sea = h.present.zones.battlefield.find((c) => !c.tapped)!;
  h = applyAction(h, { type: 'counter', field: 'life', delta: -1 });
  h = applyAction(h, { type: 'counter', field: 'storm', delta: 1 });
  h = applyAction(h, { type: 'mana', color: 'B', delta: 1 });
  h = applyAction(h, { type: 'emptyMana' });
  h = applyAction(h, { type: 'move', id: ritual.id, to: 'hand' });
  h = applyAction(h, { type: 'tap', id: sea.id, tapped: true });
  h = applyAction(h, { type: 'draw' });
  const lines = playByPlay(h);
  expect(lines.slice(0, 6)).toEqual([
    'Life 20 → 19.', 'Storm 2 → 3.', 'Add B mana.', 'Empty the mana pool.', 'Move Dark Ritual to your hand.', 'Tap Underground Sea.',
  ]);
  expect(lines[6]).toMatch(/^Draw .+\.$/);
});

test('an undone move leaves the play-by-play', () => {
  let h = s01();
  h = applyAction(h, { type: 'counter', field: 'life', delta: -1 });
  h = applyAction(h, { type: 'counter', field: 'life', delta: -1 });
  h = undo(h);
  expect(playByPlay(h)).toEqual(['Life 20 → 19.']);
});

test('nothing happened yet: no lines', () => {
  expect(playByPlay(s01())).toEqual([]);
});
