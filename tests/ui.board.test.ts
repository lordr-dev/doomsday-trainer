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
