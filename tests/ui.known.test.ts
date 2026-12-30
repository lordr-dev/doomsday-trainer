// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;
const ORACLE = "Thassa's Oracle";
const $ = (sel: string) => one(root, sel);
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

beforeEach(() => ({ root, store } = freshDom()));

test('the pile box shows the devotion the banner uses, with the Oracle in hand and on the stack', () => {
  lock('s07', ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Ponder']);
  button('Pass the turn').click();
  button('Start my turn').click();
  tapTile('hand', 'Consider');
  move('Cast ({U})');
  button('Resolve').click();
  buttonIn($('.choice'), 'Confirm').click();
  tapTile('hand', 'Street Wraith');
  move('Cycle (2 life)');
  button('Resolve').click();
  expect($('.deck .devotion').textContent).toBe('devotion 2');
  tapTile('hand', ORACLE);
  move('Cast ({U}{U})');
  expect($('.deck .devotion').textContent).toBe('devotion 2');
});
