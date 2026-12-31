// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;
const ORACLE = "Thassa's Oracle";
const S07_PILE = ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Ponder'];
const $ = (sel: string) => one(root, sel);
const has = (sel: string) => root.querySelector(sel) !== null;
const button = (text: string) => buttonIn(root, text);
const tapTile = (zone: string, name: string) => {
  const t = all(root, `[data-zone="${zone}"] .tile`).find((x) => x.dataset.name === name);
  if (!t) throw new Error(`no ${name} in ${zone}`);
  t.click();
};
const move = (label: string) => buttonIn($('.moves'), label).click();

function lock(id: string, pile: string[]) {
  boot(root, store);
  button('All drills').click();
  ($(`[data-scenario="${id}"] .open`) as HTMLButtonElement).click();
  button('Resolve Doomsday').click();
  for (const name of pile) ($(`.pool button[data-name="${name}"]:not([disabled])`) as HTMLButtonElement).click();
  button('Lock in pile').click();
}

/** s07 up to the Oracle on the stack, with their Daze on top of it. */
function s07ToDaze() {
  lock('s07', S07_PILE);
  button('Pass the turn').click();
  button('Start my turn').click();
  tapTile('hand', 'Consider');
  move('Cast ({U})');
  button('Resolve').click();
  buttonIn($('.choice'), 'Confirm').click();
  tapTile('hand', 'Street Wraith');
  move('Cycle (2 life)');
  button('Resolve').click();
  tapTile('hand', ORACLE);
  move('Cast ({U}{U})');
}

beforeEach(() => ({ root, store } = freshDom()));

test('the goal panel shows the library and the devotion once the pile is locked', () => {
  lock('s07', S07_PILE);
  expect($('.goal [data-stat="library"]').textContent).toBe('5');
  expect($('.goal [data-stat="devotion"]').textContent).toBe('2');
  expect($('.goal .banner-text').textContent).toMatch(/pass the turn/i);
});

test('the header names the step', () => {
  lock('s07', S07_PILE);
  expect($('.board-head').textContent).toContain('Your turn · main phase');
  button('Pass the turn').click();
  expect($('.board-head').textContent).toContain('Their turn · end step');
});

test('More opens from the header', () => {
  lock('s07', S07_PILE);
  expect(has('.board-head .more-menu')).toBe(true);
  expect(has('.bar .more-menu')).toBe(false);
});

test("their spell on top turns the goal red", () => {
  s07ToDaze();
  expect($('.goal').classList.contains('opp-event')).toBe(true);
});

test("the stack's top item is marked", () => {
  s07ToDaze();
  expect(all(root, '.stack-zone .tile.top').map((t) => t.dataset.name)).toEqual(['Daze']);
});

test('the hand says how many cards it holds, for the fan', () => {
  lock('s07', S07_PILE);
  expect($('.hand').style.getPropertyValue('--n')).toBe(String(all(root, '.hand .tile').length));
});

/** s07 on your turn, with Consider picked up. */
function pickUpConsider() {
  lock('s07', S07_PILE);
  button('Pass the turn').click();
  button('Start my turn').click();
  tapTile('hand', 'Consider');
}

test('picking up a card shows it big, with its text and its main move', () => {
  pickUpConsider();
  expect($('.moves .big-card h2').textContent).toBe('Consider');
  expect($('.moves .big-card .card-text').textContent).toContain('Surveil 1.');
  expect($('.moves .move-bar button.primary').dataset.label).toBe('Cast ({U})');
});

test('Put it back closes it', () => {
  pickUpConsider();
  buttonIn($('.moves .move-bar'), 'Put it back').click();
  expect(has('.moves')).toBe(false);
  expect($('.table').hasAttribute('inert')).toBe(false);
});

test('the table, the hand and the bar are inert under a picked-up card', () => {
  pickUpConsider();
  for (const sel of ['.opp', '.table', '.hand', '.bar']) expect($(sel).hasAttribute('inert')).toBe(true);
  expect($('.goal').closest('[inert]')).toBeNull();
});

/** s13 with Ponder resolving: put the top three back in any order, or shuffle. */
function ponderChoice() {
  lock('s13', ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']);
  tapTile('hand', 'Ponder');
  move('Cast ({U})');
  button('Resolve').click();
}

test("Ponder's options are cards, and Shuffle instead is a button", () => {
  ponderChoice();
  const opts = all(root, '.choice .options [data-opt]');
  expect(opts.filter((o) => o.classList.contains('tile')).map((o) => o.dataset.label)).toEqual(['Street Wraith', 'Lotus Petal', ORACLE]);
  expect(opts.find((o) => o.dataset.opt === 'shuffle')?.textContent).toBe('Shuffle instead');
});

test('tapping cards numbers them, and tapping again takes the number back', () => {
  ponderChoice();
  const card = (name: string) => all(root, '.choice .options .tile').find((t) => t.dataset.label === name)!;
  card(ORACLE).click();
  card('Street Wraith').click();
  expect(card(ORACLE).querySelector('.order-num')?.textContent).toBe('1');
  expect(card('Street Wraith').querySelector('.order-num')?.textContent).toBe('2');
  card(ORACLE).click();
  expect(card(ORACLE).querySelector('.order-num')).toBeNull();
  expect(card('Street Wraith').querySelector('.order-num')?.textContent).toBe('1');
});

test('a card choice covers the table and the hand, but not the goal or the opponent, and brings Undo', () => {
  ponderChoice();
  expect(has('.choice.choice-over')).toBe(true);
  for (const sel of ['.table', '.hand']) expect($(sel).hasAttribute('inert')).toBe(true);
  expect(all(root, 'button[aria-label="Undo"]').map((b) => b.closest('.choice') !== null)).toEqual([true]);
  for (const sel of ['.goal', '.opp']) expect($(sel).closest('[inert]')).toBeNull();
});

test("Pay or not takes the bar's place, and the hand stays usable", () => {
  s07ToDaze();
  button('Resolve').click();
  expect(has('.choice.choice-bar')).toBe(true);
  expect($('.hand').closest('[inert]')).toBeNull();
  expect(buttonIn($('.choice-bar'), 'Pay {1}')).toBeTruthy();
});

test("the picked-up card's rules text draws its mana codes as symbols", () => {
  lock('s08', ['Street Wraith', 'Edge of Autumn', ORACLE, 'Brainstorm', 'Ponder']);
  tapTile('hand', 'Daze');
  const text = $('.moves .big-card .card-text');
  expect(text.textContent).not.toContain('{1}');
  expect(one(text, '.pips').getAttribute('aria-label')).toBe('1 generic');
});
