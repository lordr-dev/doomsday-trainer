import { describe, expect, test } from 'vitest';
import { pileRequirement } from '../src/actions';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate, validateTemplate } from '../src/scenarios/build';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';

const deck = parseDecklist(DEFAULT_LIST_TEXT);
// Answers the default list lacks a card for (none today); they are hidden, as for any list without the card.
const HIDDEN_WITH_DEFAULT_LIST: Record<string, string[][]> = {};

test('15 scenarios with unique ids s01…s15', () => {
  expect(STARTER_SCENARIOS.map((s) => s.id)).toEqual(Array.from({ length: 15 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`));
});

test('no drill starts on the opponent\'s turn: Doomsday is a sorcery', () => {
  expect(STARTER_SCENARIOS.filter((s) => s.step !== 'main').map((s) => s.id)).toEqual([]);
  expect(STARTER_SCENARIOS.filter((s) => s.tags.includes('end step')).map((s) => s.id)).toEqual([]);
});

test('the six pass-the-turn drills let you pass, the rest are won this turn', () => {
  expect(STARTER_SCENARIOS.filter((s) => s.passTurn).map((s) => s.id)).toEqual(['s01', 's07', 's08', 's09', 's10', 's12']);
  expect(STARTER_SCENARIOS.filter((s) => s.tags.includes('pass the turn')).map((s) => s.id)).toEqual(['s01', 's07', 's08', 's09', 's10', 's12']);
});

describe.each(STARTER_SCENARIOS.map((s) => [s.id, s] as const))('%s', (_id, s) => {
  test('passes validateTemplate', () => {
    const r = validateTemplate(JSON.parse(JSON.stringify(s)));
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  test('builds ok against the default list, hiding only the answers it lacks cards for', () => {
    const r = buildFromTemplate(s, deck);
    if (!r.ok) throw new Error(`missing ${r.missing.join(', ')}`);
    const hidden = HIDDEN_WITH_DEFAULT_LIST[s.id] ?? [];
    expect(r.hidden.map((h) => h.missing)).toEqual(hidden);
    expect(r.references).toHaveLength(s.references.length - hidden.length);
  });

  test('each reference pile length equals pileRequirement after Doomsday', () => {
    const r = buildFromTemplate(s, deck);
    if (!r.ok) throw new Error('expected ok');
    for (const ref of s.references) expect(ref.pile).toHaveLength(pileRequirement(r.state));
  });

  test('has a reference with a line and a why', () => {
    expect(s.references.length).toBeGreaterThan(0);
    for (const ref of s.references) {
      expect(ref.why.trim()).not.toBe('');
      expect(ref.line.length).toBeGreaterThan(2);
    }
  });

  test('Doomsday is on the stack', () => {
    expect(s.stack).toContain('Doomsday');
  });
});

test("s10's note counts Dark Ritual and Doomsday as this turn's spells, since Doomsday is cast in your main phase", () => {
  const s10 = STARTER_SCENARIOS.find((s) => s.id === 's10')!;
  expect(s10.notes).toEqual(['Dark Ritual and Doomsday were spells one and two this turn. Passing the turn starts the count again.']);
});

test('s08 and s12 also list the cantrip piles that win', () => {
  const piles = (id: string) => STARTER_SCENARIOS.find((s) => s.id === id)!.references.map((r) => r.pile);
  expect(piles('s08')).toContainEqual(['Consider', 'Street Wraith', "Thassa's Oracle", 'Brainstorm', 'Ponder']);
  expect(piles('s12')).toContainEqual(['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm']);
  // s08 no longer claims cycling is the only way.
  expect(STARTER_SCENARIOS.find((s) => s.id === 's08')!.references[0]!.why).not.toMatch(/cycling only/);
});

test('s12 does not claim one perfect pile: other piles win too', () => {
  expect(STARTER_SCENARIOS.find((s) => s.id === 's12')!.title).toBe('They have removal');
});
