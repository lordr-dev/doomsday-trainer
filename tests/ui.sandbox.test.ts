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

  test('What happened is a play-by-play of the whole game', () => {
    startBlank();
    win();
    button('Result').click();
    const lines = $$('.sandbox-result .log li').map((e) => e.textContent);
    const at = (line: string) => {
      const i = lines.indexOf(line);
      if (i < 0) throw new Error(`no "${line}" in:\n${lines.join('\n')}`);
      return i;
    };
    const order = [
      'Doomsday resolves.',
      `Lock in the pile: ${PILE.join(', ')}. Life 20 → 10.`,
      'You pass the turn. The opponent does nothing but hold their interaction.',
      'Your turn: you untap and draw Consider.',
      'Cast Consider.',
      'Cycle Street Wraith. Life 10 → 8.',
      `Cast ${ORACLE}.`,
      'You won.',
    ].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect($('.sandbox-result details.log').hasAttribute('open')).toBe(true);
  });

  test('paying for Daze reads as a move', () => {
    const app = boot(root, store);
    app.startSandbox({ ...blankSetup(app.deck), interaction: ['daze'] });
    button('Resolve Doomsday').click();
    PILE.forEach(addToPile);
    button('Lock in pile').click();
    button('Pass the turn').click();
    button('Start my turn').click();
    tapTile('hand', 'Consider'); move('Cast ({U})'); button('Resolve').click();
    buttonIn($('.choice'), 'Confirm').click();
    tapTile('hand', 'Street Wraith'); move('Cycle (2 life)'); button('Resolve').click();
    tapTile('hand', ORACLE); move('Cast ({U}{U})');
    button('Resolve').click();
    buttonIn($('.choice'), 'Pay 1').click();
    button('Resolve').click(); button('Resolve').click();
    expect(banner()).toBe('You won.');
    button('Result').click();
    const lines = $$('.sandbox-result .log li').map((e) => e.textContent);
    expect(lines).toContain(`Opponent casts Daze on ${ORACLE}.`);
    expect(lines).toContain(`Pay {1} for ${ORACLE}.`);
  });

  test('the result has one way back to the table, in the header', () => {
    startBlank();
    win();
    button('Result').click();
    expect($$('.sandbox-result button').map((b) => b.textContent)).not.toContain('← Back to the table');
    buttonIn($('.screen-top'), '← Back to the table').click();
    expect($$('.sandbox-result')).toHaveLength(0);
    expect(banner()).toBe('You won.');
  });

  test('undoing the lock-in keeps the pile in the builder', () => {
    startBlank();
    button('Resolve Doomsday').click();
    PILE.forEach(addToPile);
    button('Lock in pile').click();
    ($('.bar .undo') as HTMLButtonElement).click();
    expect(slotNames()).toEqual(PILE);
    expect(button('Lock in pile').disabled).toBe(false);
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

const openSandbox = () => { boot(root, store); ($('.sandbox-card button') as HTMLButtonElement).click(); };
const left = () => $('.sb-left').textContent ?? '';
const chips = (zone: string) => $$(`.sb-zone[data-zone="${zone}"] .sb-card`).map((e) => e.dataset.name);
const addSheet = () => one(document.body, '.sheet');
function add(zone: string, name: string) {
  buttonIn($(`.sb-zone[data-zone="${zone}"]`), 'Add').click();
  (addSheet().querySelector(`button[data-name="${name}"]`) as HTMLButtonElement).click();
  buttonIn(addSheet(), '✕').click();
}

describe('the setup screen', () => {
  test('Home opens it, on the blank start', () => {
    openSandbox();
    expect(location.hash).toBe('#sandbox');
    expect($('h1').textContent).toBe('Sandbox');
    expect(($('#sandbox-from') as HTMLSelectElement).value).toBe('');
    expect($$('#sandbox-from option').map((o) => o.textContent)).toContain('They have Daze');
    expect(chips('battlefield')).toEqual(['Underground Sea', 'Underground Sea', 'Underground Sea', 'Underground Sea']);
    expect($$('.sb-zone[data-zone="battlefield"] .sb-card[aria-pressed="true"]')).toHaveLength(3);
    expect(left()).toBe('55 cards left for the pile');
  });

  test('cards come out of the list: the second Oracle is the last', () => {
    openSandbox();
    add('hand', ORACLE);
    expect(chips('hand')).toEqual([ORACLE]);
    expect(left()).toBe('54 cards left for the pile');
    buttonIn($('.sb-zone[data-zone="hand"]'), 'Add').click();
    (addSheet().querySelector(`button[data-name="${ORACLE}"]`) as HTMLButtonElement).click();
    expect(addSheet().querySelector(`button[data-name="${ORACLE}"]`)).toBeNull();
    buttonIn(addSheet(), '✕').click();
    expect(chips('hand')).toEqual([ORACLE, ORACLE]);
    expect(left()).toBe('53 cards left for the pile');
    ($(`.sb-zone[data-zone="hand"] button[aria-label="Take ${ORACLE} out of your hand"]`) as HTMLButtonElement).click();
    expect(chips('hand')).toEqual([ORACLE]);
  });

  test('cards in the graveyard still count toward the pile: Doomsday can take them', () => {
    openSandbox();
    add('graveyard', 'Dark Ritual');
    expect(left()).toBe('55 cards left for the pile');
    add('hand', 'Ponder');
    expect(left()).toBe('54 cards left for the pile');
  });

  test('tapping a land on the battlefield taps or untaps it', () => {
    openSandbox();
    const last = () => $$('.sb-zone[data-zone="battlefield"] .sb-card')[3]!;
    expect(last().getAttribute('aria-pressed')).toBe('false');
    last().click();
    expect(last().getAttribute('aria-pressed')).toBe('true');
  });

  test('starting from a drill copies its spot, and the opponent reaches the board', () => {
    openSandbox();
    const from = $('#sandbox-from') as HTMLSelectElement;
    from.value = 's07';
    from.dispatchEvent(new Event('change'));
    expect(chips('battlefield')).toEqual(['Underground Sea', 'Underground Sea', 'Underground Sea', 'Island']);
    expect($$('.sb-opp .chip[aria-pressed="true"]').map((c) => c.textContent)).toEqual(['Daze']);
    buttonIn($('.sb-opp'), 'Force of Will').click();
    button('Start').click();
    expect(location.hash).toBe('#drill');
    expect($('.opp').textContent).toContain('Daze');
    expect($('.opp').textContent).toContain('Force of Will');
    expect($('.counter[data-field="life"] .value').textContent).toBe('18');
  });

  test('life, storm and floating mana', () => {
    openSandbox();
    ($('button[aria-label="Life minus one"]') as HTMLButtonElement).click();
    ($('button[aria-label="Storm plus one"]') as HTMLButtonElement).click();
    ($('button[aria-label="Add B mana"]') as HTMLButtonElement).click();
    ($('button[aria-label="Add B mana"]') as HTMLButtonElement).click();
    button('Start').click();
    expect($('.counter[data-field="life"] .value').textContent).toBe('19');
    expect($('.counter[data-field="storm"] .value').textContent).toBe('2');
    expect($('[data-field="mana-B"]').textContent).toBe('B 2');
  });

  test("a list without Doomsday can't start", () => {
    const app = boot(root, store);
    store.saveList({ id: 'nodd', name: 'No DD', text: '4 Brainstorm\n56 Island', customCards: [] });
    app.setActiveList('nodd');
    app.go('sandbox');
    expect(button('Start').disabled).toBe(true);
    expect($('.sb-error').textContent).toBe('Your list has no Doomsday, so there is nothing to test.');
  });

  test('fresh each time from Home, but kept on the way back from its game', () => {
    openSandbox();
    add('hand', 'Ponder');
    button('Start').click();
    ($('.board-head .back') as HTMLButtonElement).click();
    expect(chips('hand')).toEqual(['Ponder']);
    ($('.screen-top .home-btn') as HTMLButtonElement).click();
    expect(location.hash).toBe('#home');
    ($('.sandbox-card button') as HTMLButtonElement).click();
    expect(chips('hand')).toEqual([]);
  });

  test('New sandbox after a game starts blank', () => {
    startBlank();
    win();
    button('Result').click();
    button('New sandbox').click();
    expect(location.hash).toBe('#sandbox');
    expect(chips('hand')).toEqual([]);
  });
});
