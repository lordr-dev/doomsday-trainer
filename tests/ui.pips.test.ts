// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { rulesText, spoken } from '../src/ui/pips';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;
const ORACLE = "Thassa's Oracle";
const $ = (sel: string) => one(root, sel);
const $$ = (sel: string) => all(root, sel);
const button = (text: string) => buttonIn(root, text);
const tapTile = (zone: string, name: string) => {
  const t = $$(`[data-zone="${zone}"] .tile`).find((x) => x.dataset.name === name);
  if (!t) throw new Error(`no ${name} in ${zone}`);
  t.click();
};
const move = (label: string) => buttonIn($('.moves'), label).click();
const confirm = () => buttonIn($('.choice'), 'Confirm').click();

function lock(id: string, pile: string[]) {
  boot(root, store);
  button('All drills').click();
  ($(`[data-scenario="${id}"] .open`) as HTMLButtonElement).click();
  button('Resolve Doomsday').click();
  for (const name of pile) ($(`.pool button[data-name="${name}"]:not([disabled])`) as HTMLButtonElement).click();
  button('Lock in pile').click();
}

beforeEach(() => ({ root, store } = freshDom()));

test('move buttons show mana symbols, not {U} codes', () => {
  lock('s04', ['Consider', 'Daze', ORACLE, 'Force of Will', 'Brainstorm']);
  tapTile('hand', 'Ponder');
  const cast = buttonIn($('.moves'), 'Cast ({U})');
  expect(cast.dataset.label).toBe('Cast ({U})');
  expect(cast.textContent).not.toContain('{');
  expect(all(cast, '.pip.pip-u')).toHaveLength(1);
  expect(cast.getAttribute('aria-label')).toBe('Cast (blue)');
  expect($('.moves').textContent).not.toMatch(/[{}]/);
});

test('costs read out in words for screen readers', () => {
  expect(spoken('Cast ({1}{U})')).toBe('Cast (1 generic, blue)');
  expect(spoken('Cast ({U/P})')).toBe('Cast (blue or 2 life)');
  expect(spoken('Cycle ({2})')).toBe('Cycle (2 generic)');
  expect(spoken('Pay {1}')).toBe('Pay (1 generic)');
  expect(spoken('Cycle (2 life)')).toBe('Cycle (2 life)');
});

test('the banner and the pay sheet show {1} as a symbol', () => {
  lock('s07', ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Ponder']);
  button('Pass the turn').click();
  button('Start my turn').click();
  tapTile('hand', 'Consider');
  move('Cast ({U})');
  button('Resolve').click();
  confirm();
  tapTile('hand', 'Street Wraith');
  move('Cycle (2 life)');
  button('Resolve').click();
  tapTile('hand', ORACLE);
  move('Cast ({U}{U})');
  button('Resolve').click();
  expect($('.banner').textContent).not.toContain('{');
  expect(all($('.banner'), '.pip')).toHaveLength(1);
  const pay = buttonIn($('.choice'), 'Pay {1}');
  expect(pay.textContent).not.toContain('{');
  expect(pay.getAttribute('aria-label')).toBe('Pay (1 generic)');
});

test('a choice sheet does not repeat the banner: it names the card instead', () => {
  lock('s04', ['Consider', 'Daze', ORACLE, 'Force of Will', 'Brainstorm']);
  tapTile('hand', 'Ponder');
  move('Cast ({U})');
  button('Resolve').click();
  expect($('.banner').textContent).toContain('Put the top 3 back in any order');
  expect($('.choice').textContent).not.toContain('Put the top 3 back');
  expect($('.choice h2').textContent).toBe('Ponder');
  expect($('.choice').getAttribute('aria-label')).toContain('Put the top 3 back');
});

test('while a choice is open, the table makes room to scroll the hand above the sheet', () => {
  lock('s04', ['Consider', 'Daze', ORACLE, 'Force of Will', 'Brainstorm']);
  expect($('.drill').classList.contains('has-choice')).toBe(false);
  tapTile('hand', 'Ponder');
  move('Cast ({U})');
  button('Resolve').click();
  expect($('.drill').classList.contains('has-choice')).toBe(true);
});

const render = (text: string) => {
  const p = document.createElement('p');
  p.append(...rulesText(text));
  return p;
};

test('rules text keeps the brackets around its mana codes', () => {
  const p = render('Underground Sea ({T}: Add {U} or {B}.)');
  expect(p.textContent).toBe('Underground Sea (T: Add U or B.)');
  expect([...p.querySelectorAll('.pips')].map((s) => s.getAttribute('aria-label'))).toEqual(['tap', 'blue', 'black']);
});

test('rules text says X, Phyrexian and generic mana in words', () => {
  const p = render('Pay {X}. {U/P} costs {2}.');
  expect([...p.querySelectorAll('.pips')].map((s) => s.getAttribute('aria-label'))).toEqual(['X', 'blue or 2 life', '2 generic']);
});
