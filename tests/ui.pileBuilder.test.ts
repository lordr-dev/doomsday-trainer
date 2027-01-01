// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import { jobOf, renderPileBuilder, spotFacts, whenDrawn, whenShort } from '../src/ui/pileBuilder';
import { all, buttonIn, one } from './dom';
import { stateWith } from './helpers';

let host: HTMLElement;
let locked: string[] | undefined;
const FIVE = ['Brainstorm', 'Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Ponder', 'Daze'];

function build(library: string[], opp?: 'daze') {
  const s = stateWith({ library, stack: ['Doomsday'] });
  if (opp) s.oppHand = [opp];
  renderPileBuilder(host, s, (ids) => { locked = ids; }, []);
}
/** Tap the card in pile slot `i` (0 is the top) to pick it up. */
const lift = (i: number) => (one(all(host, '.pile-slots li')[i]!, 'button.slot-card') as HTMLButtonElement).click();
const names = () => all(host, '.pile-slots .slot-name').map((e) => e.textContent);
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
  expect(one(host, '.pool-full').textContent).toBe('All 5 picked. Tap a card in the pile to swap it.');
  expect(lockBtn().disabled).toBe(false);
  lockBtn().click();
  expect(locked).toHaveLength(5);
});

test('removing a card brings the pool back', () => {
  build(FIVE);
  FIVE.slice(0, 5).forEach(add);
  lift(2);
  buttonIn(host, 'Take out').click();
  expect(all(host, '.pool button').length).toBeGreaterThan(0);
  expect(all(host, '.pool-full')).toHaveLength(0);
  expect(lockBtn().disabled).toBe(true);
});

test('a small pool keeps its hint, and collapses once every card is in', () => {
  build(['Brainstorm', 'Consider', "Thassa's Oracle"]);
  expect(host.textContent).toContain('Only 3 cards left to choose from: they all go in the pile.');
  ['Brainstorm', 'Consider', "Thassa's Oracle"].forEach(add);
  expect(one(host, '.pool-full').textContent).toBe('All 3 picked. Tap a card in the pile to swap it.');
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
  lift(0);
  const later = buttonIn(host, 'Draw later');
  later.focus();
  later.click();
  expect((document.activeElement as HTMLElement).textContent).toBe('Draw later');
  expect(names()).toEqual(['Consider', 'Brainstorm', 'Street Wraith']);
});

test('the pile is a row of five card spaces; tapping a card picks it up, and it moves with its tools', () => {
  build(FIVE);
  ['Brainstorm', 'Consider'].forEach(add);
  expect(all(host, '.pile-slots li')).toHaveLength(5);
  expect(all(host, '.pile-slots button.slot-card')).toHaveLength(2);
  expect(all(host, '.slot-tools')).toHaveLength(0);
  lift(1);
  expect(all(host, '.pile-slots li')[1]!.classList.contains('lifted')).toBe(true);
  expect(one(host, '.slot-tools').textContent).toContain('Consider, card 2');
  expect(buttonIn(host, 'Draw later').disabled).toBe(true);
  buttonIn(host, 'Draw earlier').click();
  expect(names()).toEqual(['Consider', 'Brainstorm']);
  // The card stays picked up where it went.
  expect(all(host, '.pile-slots li')[0]!.classList.contains('lifted')).toBe(true);
  expect(buttonIn(host, 'Draw earlier').disabled).toBe(true);
  // Tapping it again puts it down.
  lift(0);
  expect(all(host, '.slot-tools')).toHaveLength(0);
});

test('taking a card out puts it back in the pool', () => {
  build(FIVE);
  ['Brainstorm', 'Consider'].forEach(add);
  lift(0);
  buttonIn(host, 'Take out').click();
  expect(names()).toEqual(['Consider']);
  expect(all(host, '.slot-tools')).toHaveLength(0);
  expect((one(host, '.pool button[data-name="Brainstorm"]') as HTMLButtonElement).disabled).toBe(false);
});

test('the pool has a tab per job, and a tab shows only its cards', () => {
  build(FIVE);
  expect(all(host, '.pool-tabs button').map((b) => b.textContent)).toEqual(['All', 'Wins', 'Draw', 'Protection']);
  expect(all(host, '.pool button')).toHaveLength(7);
  buttonIn(host, 'Draw').click();
  expect(all(host, '.pool button').map((b) => b.dataset.name)).toEqual(['Brainstorm', 'Consider', 'Ponder', 'Street Wraith']);
  expect(buttonIn(host, 'Draw').getAttribute('aria-pressed')).toBe('true');
  // Picking a card keeps the tab.
  add('Ponder');
  expect(all(host, '.pool button')).toHaveLength(4);
});

test('a pool card shows how many copies are left', () => {
  build(['Brainstorm', 'Brainstorm', 'Consider', 'Street Wraith', "Thassa's Oracle"]);
  expect(one(host, '.pool button[data-name="Brainstorm"] .count').textContent).toBe('×2');
  add('Brainstorm');
  expect(one(host, '.pool button[data-name="Brainstorm"] .count').textContent).toBe('×1');
});

test('the lock row says how many cards are still to pick', () => {
  build(FIVE);
  expect(one(host, '.to-go').textContent).toBe('5 to go');
  ['Brainstorm', 'Consider'].forEach(add);
  expect(one(host, '.to-go').textContent).toBe('3 to go');
  ['Street Wraith', "Thassa's Oracle", 'Ponder'].forEach(add);
  expect(all(host, '.to-go')).toHaveLength(0);
});

test("the facts are chips, and the opponent's is marked when they hold something", () => {
  build(FIVE, 'daze');
  const opp = all(host, '.facts > div').find((d) => d.textContent?.startsWith('Opponent'))!;
  expect(opp.classList.contains('opp')).toBe(true);
  expect(opp.textContent).toBe('OpponentDaze');
});

test('short draw labels sit under each space', () => {
  expect([0, 1, 2].map((i) => whenShort(i, true))).toEqual(['Draw step', '+1 draw', '+2 draws']);
  expect([0, 1].map((i) => whenShort(i, false))).toEqual(['1 draw', '2 draws']);
});
