// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { NO_LINE } from '../src/engine/coach';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { forgetReach } from '../src/ui/reachWatch';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;

const ORACLE = "Thassa's Oracle";
const $ = (sel: string) => one(root, sel);
const button = (text: string) => buttonIn(root, text);
const banner = () => $('.banner-text').textContent ?? '';
const tapTile = (zone: string, name: string) => {
  const t = all(root, `[data-zone="${zone}"] .tile`).find((x) => x.dataset.name === name);
  if (!t) throw new Error(`no ${name} in ${zone}`);
  t.click();
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function lock(id: string, pile: string[]) {
  boot(root, store);
  button('All drills').click();
  ($(`[data-scenario="${id}"] .open`) as HTMLButtonElement).click();
  button('Resolve Doomsday').click();
  for (const name of pile) ($(`.pool button[data-name="${name}"]:not([disabled])`) as HTMLButtonElement).click();
  button('Lock in pile').click();
}
const S04_DEAD = ['Force of Will', 'Daze', ORACLE, 'Brainstorm', 'Consider'];

/** s06, played wrong: crack the Diamond while Consider is still in hand. */
function s06DeadEnd() {
  lock('s06', ["Lion's Eye Diamond", 'Daze', ORACLE, 'Force of Will', 'Brainstorm']);
  tapTile('hand', 'Street Wraith');
  buttonIn($('.moves'), 'Cycle (2 life)').click();
  button('Resolve').click();
  tapTile('hand', "Lion's Eye Diamond");
  ($('.moves button.primary') as HTMLButtonElement).click();
  button('Resolve').click();
  tapTile('battlefield', "Lion's Eye Diamond");
  buttonIn($('.moves'), 'Crack for 3 mana').click();
  buttonIn($('.ask-options'), 'U').click();
}

beforeEach(() => {
  forgetReach();
  ({ root, store } = freshDom());
});

test('warns right after locking in a pile that cannot win', async () => {
  lock('s04', S04_DEAD);
  await vi.waitFor(() => expect(banner()).toBe(NO_LINE), { timeout: 3000 });
});

test('warns as soon as a move leaves no win (s06)', async () => {
  s06DeadEnd();
  await vi.waitFor(() => expect(banner()).toBe(NO_LINE), { timeout: 3000 });
});

test('Undo clears the warning', async () => {
  s06DeadEnd();
  await vi.waitFor(() => expect(banner()).toBe(NO_LINE), { timeout: 3000 });
  button('Undo').click();
  await pause(200);
  expect(banner()).not.toBe(NO_LINE);
});

test('a winnable drill never shows it', async () => {
  lock('s01', ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm']);
  await pause(200);
  expect(banner()).not.toBe(NO_LINE);
});

test('the Check screen heading says so', async () => {
  lock('s04', S04_DEAD);
  await vi.waitFor(() => expect(banner()).toBe(NO_LINE), { timeout: 3000 });
  buttonIn($('.bar'), 'Check').click();
  expect($('.check h2').textContent).toBe("You can't win from here");
});

test('the More menu stays open when the search finishes', async () => {
  lock('s04', S04_DEAD);
  $('.more-menu > summary').click();
  expect($('.more-menu').hasAttribute('open')).toBe(true);
  await vi.waitFor(() => expect(banner()).toBe(NO_LINE), { timeout: 3000 });
  expect($('.more-menu').hasAttribute('open')).toBe(true);
});

test('a winnable drill is not redrawn when its search finishes', async () => {
  lock('s01', ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm']);
  const before = $('.banner');
  await pause(200);
  expect($('.banner')).toBe(before);
});
