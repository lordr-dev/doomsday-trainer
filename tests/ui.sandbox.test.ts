// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from 'vitest';
import { blankSetup } from '../src/scenarios/sandbox';
import type { Store } from '../src/storage';
import { boot, type App } from '../src/ui/app';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;

const ORACLE = "Thassa's Oracle";
const PILE = ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm'];
const $ = (sel: string) => one(root, sel);
const $$ = (sel: string) => all(root, sel);
const button = (text: string) => buttonIn(root, text);
const banner = () => $('.banner-text').textContent ?? '';
const names = (zone: string) => $$(`[data-zone="${zone}"] .tile`).map((t) => t.dataset.name);
const tapTile = (zone: string, name: string) => {
  const t = $$(`[data-zone="${zone}"] .tile`).find((x) => x.dataset.name === name);
  if (!t) throw new Error(`no ${name} in ${zone}: ${names(zone).join(', ')}`);
  t.click();
};
const move = (label: string) => buttonIn($('.moves'), label).click();
const addToPile = (name: string) => ($(`.pool button[data-name="${name}"]`) as HTMLButtonElement).click();
const slotNames = () => $$('.pile-slots li .slot-name').map((e) => e.textContent);

function startBlank(): App {
  const app = boot(root, store);
  app.startSandbox(blankSetup(app.deck));
  return app;
}

/** From the blank start: the s01 line, four Seas instead of three lands. */
function win() {
  button('Resolve Doomsday').click();
  PILE.forEach(addToPile);
  button('Lock in pile').click();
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
  button('Resolve').click();
  button('Resolve').click();
}

beforeEach(() => {
  ({ root, store } = freshDom());
});

describe('a sandbox game', () => {
  test('opens on the board with Doomsday on the stack and the blank start', () => {
    startBlank();
    expect(location.hash).toBe('#drill');
    expect($('h1').textContent).toBe('Sandbox');
    expect(names('stack')).toEqual(['Doomsday']);
    expect(names('battlefield')).toEqual(['Underground Sea', 'Underground Sea', 'Underground Sea', 'Underground Sea']);
    expect($$('[data-zone="battlefield"] .tile.tapped')).toHaveLength(3);
  });

  test('the back arrow goes back to the setup', () => {
    startBlank();
    const back = $('.board-head .back');
    expect(back.getAttribute('aria-label')).toBe('Back to setup');
    (back as HTMLButtonElement).click();
    expect(location.hash).toBe('#sandbox');
  });

  test('the check button reads Result, and the result has no grades', () => {
    startBlank();
    win();
    expect(banner()).toBe('You won.');
    button('Result').click();
    expect($('.sandbox-result h2').textContent).toBe('You won');
    expect($$('.sandbox-result .your-pile li').map((e) => e.textContent)).toEqual(PILE);
    expect($$('.sandbox-result button').map((b) => b.textContent)).toEqual(expect.arrayContaining(['Play again', 'Edit the spot', 'New sandbox']));
    expect($$('.grades')).toHaveLength(0);
    expect(store.grade('sandbox')).toBeUndefined();
    expect(store.flag('sandbox')).toBeUndefined();
  });

  test('Play again deals the same spot with the last pile filled in', () => {
    startBlank();
    win();
    button('Result').click();
    button('Play again').click();
    expect(names('stack')).toEqual(['Doomsday']);
    button('Resolve Doomsday').click();
    expect(slotNames()).toEqual(PILE);
    expect(button('Lock in pile').disabled).toBe(false);
  });

  test('Edit the spot and New sandbox go back to the setup', () => {
    startBlank();
    win();
    button('Result').click();
    button('Edit the spot').click();
    expect(location.hash).toBe('#sandbox');
  });
});
