// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import { jobOf, renderPileBuilder, spotFacts, whenDrawn } from '../src/ui/pileBuilder';
import { all, buttonIn, one } from './dom';
import { stateWith } from './helpers';

let host: HTMLElement;
let locked: string[] | undefined;
const FIVE = ['Brainstorm', 'Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Ponder', 'Daze'];

function build(library: string[]) {
  const s = stateWith({ library, stack: ['Doomsday'] });
  renderPileBuilder(host, s, (ids) => { locked = ids; }, []);
}
const add = (name: string) => (one(host, `.pool button[data-name="${name}"]`) as HTMLButtonElement).click();
const lockBtn = () => buttonIn(host, 'Lock in pile');

beforeEach(() => {
  document.body.innerHTML = '<section class="sheet-inline choice"><div id="h"></div></section>';
  host = document.getElementById('h')!;
  locked = undefined;
});

test('the builder opens on one question and five slots, without the old five-card hint', () => {
  build(FIVE);
  expect(all(host, 'h2').map((e) => e.textContent)).toEqual(['What do you draw, and when?']);
  expect(all(host, '.pile-slots li')).toHaveLength(5);
  expect(all(host, '.pile-slots li.next')).toHaveLength(1);
  expect(host.textContent).not.toContain('Card 1 is the top');
  expect(host.textContent).not.toContain('Pick five cards');
  // The builder covers the banner, so the list says which end is the top.
  expect(one(host, 'h3').textContent).toBe('Pile 0/5, top card first');
});

test('Lock in sits in its own row, which CSS pins', () => {
  build(FIVE);
  expect(lockBtn().closest('.lock-row')).not.toBeNull();
  expect(lockBtn().disabled).toBe(true);
});

test('at 5/5 the pool collapses to the swap line; Lock in is ready', () => {
  build(FIVE);
  FIVE.slice(0, 5).forEach(add);
  expect(all(host, '.pool')).toHaveLength(0);
  expect(one(host, '.pool-full').textContent).toBe('All 5 picked. Tap ✕ on a card to swap it.');
  expect(lockBtn().disabled).toBe(false);
  lockBtn().click();
  expect(locked).toHaveLength(5);
});

test('removing a card brings the pool back', () => {
  build(FIVE);
  FIVE.slice(0, 5).forEach(add);
  (all(host, '.pile-slots li')[2]!.querySelector('button[aria-label="Remove"]') as HTMLButtonElement).click();
  expect(all(host, '.pool button').length).toBeGreaterThan(0);
  expect(all(host, '.pool-full')).toHaveLength(0);
  expect(lockBtn().disabled).toBe(true);
});

test('a small pool keeps its hint, and collapses once every card is in', () => {
  build(['Brainstorm', 'Consider', "Thassa's Oracle"]);
  expect(host.textContent).toContain('Only 3 cards left to choose from: they all go in the pile.');
  ['Brainstorm', 'Consider', "Thassa's Oracle"].forEach(add);
  expect(one(host, '.pool-full').textContent).toBe('All 3 picked. Tap ✕ on a card to swap it.');
});

test('each card is grouped by its job: free counterspells are protection, Petal and LED are mana', () => {
  expect(['Force of Will', 'Daze', 'Thoughtseize', 'Duress'].map((n) => jobOf(n))).toEqual(Array(4).fill('Protection'));
  expect(['Lotus Petal', "Lion's Eye Diamond", 'Dark Ritual'].map((n) => jobOf(n))).toEqual(Array(3).fill('Mana'));
  expect(['Street Wraith', 'Edge of Autumn', 'Consider'].map((n) => jobOf(n))).toEqual(Array(3).fill('Draw and cycle'));
  expect(['Underground Sea', 'Cavern of Souls', 'Polluted Delta'].map((n) => jobOf(n))).toEqual(Array(3).fill('Lands'));
  expect(jobOf("Thassa's Oracle")).toBe('Wins');
  expect(jobOf('Personal Tutor')).toBe('Everything else');
  expect(jobOf('Not a real card')).toBe('Everything else');
});

test('draw labels: passing the turn gives card 1 for free, otherwise every card costs a draw', () => {
  expect([0, 1, 2].map((i) => whenDrawn(i, true))).toEqual(['Your next draw step', '1 extra draw', '2 extra draws']);
  expect([0, 1, 4].map((i) => whenDrawn(i, false))).toEqual(['1 draw away', '2 draws away', '5 draws away']);
});

test('the facts say what the covered table shows', () => {
  const s = stateWith({ library: FIVE, stack: ['Doomsday'], hand: ['Ponder', 'Lotus Petal', 'Lotus Petal'], battlefield: ['Underground Sea', 'Lotus Petal'] });
  s.life = 17;
  s.mana.U = 2;
  const facts = Object.fromEntries(spotFacts(s));
  expect(facts['Life after Doomsday']).toBe('8');
  expect(facts.Hand).toBe('Ponder, Lotus Petal ×2');
  expect(facts.Lands).toBe('1 (1 untapped)');
  expect(facts['Also in play']).toBe('Lotus Petal');
  expect(facts['Mana floating']).toBe('UU');
});

test('moving a card keeps the keyboard on the same button', () => {
  build(FIVE);
  FIVE.slice(0, 3).forEach(add);
  const down = all(host, '.pile-slots li')[0]!.querySelector('button[aria-label="Move down"]') as HTMLButtonElement;
  const key = down.dataset.key;
  down.focus();
  down.click();
  expect((document.activeElement as HTMLElement).dataset.key).toBe(key);
  expect(all(host, '.slot-name').map((e) => e.textContent)).toEqual(['Consider', 'Brainstorm', 'Street Wraith']);
});
