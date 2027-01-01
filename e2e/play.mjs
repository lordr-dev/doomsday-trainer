// Plays through the built page at 390 and 360 px: node e2e/play.mjs
// - s13 won through "Cast (sacrifice 2 Lotus Petals)", never "Cast anyway": Check says "You won".
// - s15 played wrong (Flow State takes the Oracle): the banner says you can't win, and Check is the main button.
// - The More panel opens fully inside the screen, with and without a button in the bar's middle.
// - A win after "Add mana" is headed "Won, but not by the rules".
// - The pile builder at 390x844, 360x844 and 360x640: Lock in is in view at 0/5 and 5/5,
//   the last chip can be reached above it, and the full pile hides the pool.
// - The drill list at 390x844 and 360x640: each drill is one line, with its ⋯ on that line.
// - The board at 390x844 and 360x640: the page never scrolls, and the goal and the bar stay in view,
//   with a crowded table too (which scrolls inside itself, life and storm still in view);
//   every cost in the fanned hand shows, with 2 cards and with 7; a picked-up card and its moves fit;
//   a choice's cards and Confirm fit, with the goal and the opponent still in view.
// - The sandbox at 390x844 and 360x640, in the system font and DejaVu Sans: the setup screen doesn't
//   scroll sideways and its buttons are 44px and on screen; a pile from the blank start wins, the board
//   checked at the start, after lock-in and at the end; Play again fills the builder with that pile.
// Fails on any console error.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { boardProblems } from './boardCheck.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(here, '..', 'dist', 'index.html');
if (!existsSync(file)) { console.error('play: run `npm run build` first'); process.exit(1); }

const ORACLE = "Thassa's Oracle";
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const browser = await chromium.launch();
let last;
try {
  for (const width of [390, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
    last = page;
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`${width}: console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`${width}: page error: ${e.message}`));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    const at = (msg) => `${width}px: ${msg}`;

    // A label with mana codes is drawn as symbols and read out in words: match its plain label too.
    const button = (name, scope = page) => scope.locator(`button[data-label="${name}"]`).or(scope.getByRole('button', { name, exact: true })).first();
    const bar = (name) => button(name, page.locator('.bar')).click();
    const banner = () => page.locator('.banner-text').textContent();
    const tile = (name, zone = 'hand') => page.locator(`[data-zone="${zone}"] .tile[data-name="${name}"]`).first();
    const move = (name) => button(name, page.locator('.moves')).click();
    const option = (name) => button(name, page.locator('.choice')).click();
    const confirm = () => option('Confirm');
    const start = async (id, pile) => {
      await page.goto(pathToFileURL(file).href);
      await button('All drills').click();
      await page.locator(`[data-scenario="${id}"] .open`).click();
      await bar('Resolve Doomsday');
      for (const nm of pile) await page.locator(`.pool button[data-name="${nm}"]`).click();
      await button('Lock in pile').click();
    };
    const heading = () => page.locator('.check h2').textContent();
    const moreInside = async (where) => {
      await page.locator('.more-menu > summary').click();
      const box = await page.locator('.more-body').boundingBox();
      check(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0, at(`${where}: More panel off screen ${JSON.stringify(box)}`));
      await page.locator('.more-menu > summary').click();
    };

    // s13, the right way.
    await start('s13', ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']);
    check(await page.locator('.bar .check-btn').count() === 1, at('no outlined Check after lock-in'));
    await moreInside('s13 after lock-in (Check in the middle)');
    await tile('Ponder').click(); await move('Cast ({U})'); await bar('Resolve');
    for (const nm of ['Street Wraith', 'Lotus Petal', ORACLE]) await option(nm);
    await confirm();
    await tile('Street Wraith').click(); await move('Cycle (2 life)'); await bar('Resolve');
    await tile('Lotus Petal').click(); await move('Cast ({0})'); await bar('Resolve');
    await tile('Flow State').click(); await move('Cast ({1}{U})'); await bar('Resolve');
    await option(ORACLE); await confirm();
    await option('Force of Will'); await option('Brainstorm'); await confirm();
    await tile(ORACLE).click();
    check(await page.locator('.moves button.primary').textContent() === 'Cast (sacrifice 2 Lotus Petals)', at('s13: the Oracle has no Petal cast'));
    check(await button('Cast anyway', page.locator('.moves')).count() === 0, at('s13: Cast anyway is a main move'));
    await move('Cast (sacrifice 2 Lotus Petals)');
    await bar('Resolve'); await bar('Resolve');
    check(await banner() === 'You won.', at(`s13: banner "${await banner()}"`));
    await bar('Check');
    check(await heading() === 'You won', at(`s13: heading "${await heading()}"`));

    // s15, played wrong.
    await start('s15', [ORACLE, 'Street Wraith', 'Edge of Autumn', 'Street Wraith', 'Street Wraith']);
    await tile('Flow State').click(); await move('Cast ({1}{U})'); await bar('Resolve');
    await option(ORACLE); await confirm();
    await option('Edge of Autumn'); await option('Street Wraith'); await confirm();
    await tile(ORACLE).click(); await move('Cast (sacrifice Lotus Petal)');
    for (let i = 0; i < 3; i++) await bar('Resolve');
    check((await banner()).startsWith("You can't win from here"), at(`s15: banner "${await banner()}"`));
    check(await page.locator('.bar .coach-btn.primary').textContent() === 'Check', at('s15: Check is not the main button'));
    await moreInside('s15 lost (amber Check in the middle)');
    await bar('Check');
    check(await heading() === "You can't win from here", at(`s15: heading "${await heading()}"`));

    // s01 with Add mana: a win that skipped the rules.
    await start('s01', ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm']);
    check((await banner()).startsWith('Keep playing, or pass the turn.'), at(`s01: banner "${await banner()}"`));
    await bar('Pass the turn');
    check((await banner()) === 'Start your turn: untap, then draw.', at(`s01 after passing: banner "${await banner()}"`));
    await bar('Start my turn');
    await moreInside('s01 main phase');
    await page.locator('.more-menu > summary').click();
    await page.locator('[aria-label="Add U mana"]').click();
    if (await page.locator('.more-menu[open]').count()) await page.locator('.more-menu > summary').click();
    await tile('Consider').click(); await move('Cast ({U})'); await bar('Resolve'); await confirm();
    await tile('Street Wraith').click(); await move('Cycle (2 life)'); await bar('Resolve');
    await tile(ORACLE).click(); await move('Cast ({U}{U})'); await bar('Resolve'); await bar('Resolve');
    await bar('Check');
    check(await heading() === 'Won, but not by the rules', at(`s01: heading "${await heading()}"`));
    check((await page.locator('.check .overrides li').allTextContents()).join('|') === 'Added U mana.', at('s01: overrides list'));
    await page.close();
  }

  // The pile builder: Lock in stays in view, and the full pile hides the pool.
  for (const [width, height] of [[390, 844], [360, 844], [360, 640]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    last = page;
    page.on('pageerror', (e) => problems.push(`${width}x${height}: page error: ${e.message}`));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    const at = (msg) => `${width}x${height}: ${msg}`;
    const lock = page.getByRole('button', { name: 'Lock in pile', exact: true });
    const inView = async () => {
      const b = await lock.boundingBox();
      return Boolean(b && b.y >= 0 && b.y + b.height <= height);
    };
    await page.goto(pathToFileURL(file).href);
    await page.getByRole('button', { name: 'All drills', exact: true }).click();
    await page.locator('[data-scenario="s13"] .open').click();
    await page.locator('.bar').getByRole('button', { name: 'Resolve Doomsday', exact: true }).click();
    check(await inView(), at('Lock in out of view at 0/5'));

    // The last chip can still be reached above the pinned row, and tapped.
    await page.locator('.sheet-inline').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const chip = page.locator('.pool button').last();
    const [cb, rb] = [await chip.boundingBox(), await page.locator('.lock-row').boundingBox()];
    check(cb && rb && cb.y + cb.height <= rb.y + 1, at(`last chip hidden under the Lock in row ${JSON.stringify({ cb, rb })}`));
    await chip.click({ trial: true });
    await page.locator('.sheet-inline').evaluate((el) => { el.scrollTop = 0; });

    for (const nm of ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']) await page.locator(`.pool button[data-name="${nm}"]`).click();
    await page.locator('.sheet-inline').evaluate((el) => { el.scrollTop = 0; });
    check(await page.locator('.pool button').count() === 0, at('pool chips still shown at 5/5'));
    check(await inView(), at('Lock in out of view at 5/5'));

    // A card in the pile picks up: its tools fit on the screen, and they move and take it out.
    await page.locator('.pile-slots li').nth(1).locator('button.slot-card').click();
    for (const name of ['Draw earlier', 'Draw later', 'Take out']) {
      const b = await page.getByRole('button', { name, exact: true }).boundingBox();
      check(b && b.x >= 0 && b.x + b.width <= width + 1 && b.height >= 43.5, at(`"${name}" cut off or small: ${JSON.stringify(b)}`));
    }
    await page.getByRole('button', { name: 'Draw later', exact: true }).click();
    const order = await page.locator('.pile-slots .slot-name').allTextContents();
    check(order.slice(0, 3).join('|') === `Street Wraith|${ORACLE}|Lotus Petal`, at(`Draw later gave ${order.join('|')}`));
    await page.getByRole('button', { name: 'Take out', exact: true }).click();
    check(await page.locator('.pile-slots .slot-card').count() === 4, at('Take out left 5 cards in the pile'));
    check(await page.locator('.pool button[data-name="Lotus Petal"]:not([disabled])').count() === 1, at('Lotus Petal not back in the pool'));
    check(!(await inView()) || await lock.isDisabled(), at('Lock in ready at 4/5'));
    await page.close();
  }

  // The board: the page never scrolls, and the goal, the hand and the bar are always in view.
  for (const [width, height] of [[390, 844], [360, 640]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    last = page;
    page.on('pageerror', (e) => problems.push(`${width}x${height}: page error: ${e.message}`));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    const at = (msg) => `${width}x${height} board: ${msg}`;
    const inside = async (sel) => {
      const b = await page.locator(sel).first().boundingBox();
      return b && b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1;
    };
    const fits = async (when) => {
      const sh = await page.evaluate(() => document.documentElement.scrollHeight);
      check(sh <= height + 1, at(`${when}: the page scrolls (${sh}px)`));
      for (const sel of ['.goal', '.bar']) check(await inside(sel), at(`${when}: ${sel} not in view`));
    };
    const settle = async () => {
      // Cards slide to their new places: the slide starts a frame after the tap.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.waitForFunction(() => document.getAnimations().length === 0);
    };
    await page.goto(pathToFileURL(file).href);
    await page.getByRole('button', { name: 'All drills', exact: true }).click();
    await page.locator('[data-scenario="s13"] .open').click();
    await fits('before Doomsday');
    await page.locator('.bar').getByRole('button', { name: 'Resolve Doomsday', exact: true }).click();
    for (const nm of ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']) await page.locator(`.pool button[data-name="${nm}"]`).click();
    await page.getByRole('button', { name: 'Lock in pile', exact: true }).click();
    await settle();
    await fits('after lock-in');
    check(await inside('.hand'), at('after lock-in: the hand not in view'));

    // A picked-up card shows big, with its main move in the bar; all of it fits.
    await page.locator('[data-zone="hand"] .tile[data-name="Ponder"]').click();
    await settle();
    const sh = await page.evaluate(() => document.documentElement.scrollHeight);
    check(sh <= height + 1, at(`Ponder picked up: the page scrolls (${sh}px)`));
    for (const sel of ['.goal', '.big-card', '.move-bar button.primary', '.move-bar']) check(await inside(sel), at(`Ponder picked up: ${sel} not in view`));
    check(await page.locator('.move-bar button.primary').getAttribute('data-label') === 'Cast ({U})', at('Ponder picked up: the main move is not Cast ({U})'));
    await page.locator('.move-bar').getByRole('button', { name: 'Put it back', exact: true }).click();

    // A choice keeps the goal and the opponent in view, and all of its cards and Confirm fit.
    await page.locator('[data-zone="hand"] .tile[data-name="Ponder"]').click();
    await page.locator('.move-bar button.primary').click();
    await page.locator('.bar').getByRole('button', { name: 'Resolve', exact: true }).click();
    await settle();
    const sh2 = await page.evaluate(() => document.documentElement.scrollHeight);
    check(sh2 <= height + 1, at(`Ponder's choice: the page scrolls (${sh2}px)`));
    check(await page.locator('.choice .options .tile').count() === 3, at("Ponder's choice: not three cards"));
    for (const sel of ['.goal', '.opp', '.choice .options .tile:nth-child(1)', '.choice .options .tile:nth-child(3)', '.choice .options [data-opt="shuffle"]']) {
      check(await inside(sel), at(`Ponder's choice: ${sel} not in view`));
    }
    check(await inside('.choice button.primary'), at("Ponder's choice: Confirm not in view"));
    for (let k = 0; k < 2; k++) await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await settle();

    // A crowded table scrolls inside itself; your life and storm stay in view.
    for (const nm of ['Ponder', 'Flow State']) {
      await page.locator(`[data-zone="hand"] .tile[data-name="${nm}"]`).click();
      await page.locator('.moves').getByRole('button', { name: 'More moves…', exact: true }).click();
      await page.locator('.moves').getByRole('button', { name: 'To battlefield', exact: true }).click();
    }
    await settle();
    await fits('with 7 permanents');
    check(await inside('.stats'), at('with 7 permanents: life and storm not in view'));

    // Every cost in a fanned hand shows: nothing covers it.
    const costsShow = async (when) => {
      const hidden = await page.evaluate(() => [...document.querySelectorAll('.hand .tile')].flatMap((t) => {
        const c = t.querySelector('.cost');
        if (!c) return [];
        const r = c.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return top && t.contains(top) ? [] : [t.dataset.name];
      }));
      check(hidden.length === 0, at(`${when}: costs covered on ${hidden.join(', ')}`));
    };
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await settle();
    await costsShow('s13');
    // Seven cards: five more moved to hand from the library by hand, before Doomsday.
    await page.locator('.board-head .back').click();
    await page.locator('[data-scenario="s13"] .open').click();
    for (const nm of ['Brainstorm', 'Consider', 'Daze', 'Force of Will', 'Street Wraith']) {
      await page.locator('.deck').click();
      await page.getByRole('button', { name: new RegExp(`^${nm} ×`) }).click();
      const toHand = page.locator('.moves').getByRole('button', { name: 'To hand', exact: true });
      if (!(await toHand.count())) await page.locator('.moves').getByRole('button', { name: 'More moves…', exact: true }).click();
      await toHand.click();
    }
    await settle();
    const n = await page.locator('.hand .tile').count();
    check(n === 7, at(`${n} cards in hand, not 7`));
    await fits('with 7 cards in hand');
    await costsShow('7 cards');
    await page.close();
  }

  // The drill list: each drill's ⋯ sits on the drill's own line.
  for (const [width, height] of [[390, 844], [360, 640]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    last = page;
    page.on('pageerror', (e) => problems.push(`${width}x${height}: page error: ${e.message}`));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    const at = (msg) => `${width}x${height} drill list: ${msg}`;
    await page.goto(pathToFileURL(file).href);
    await page.getByRole('button', { name: 'All drills', exact: true }).click();
    const rows = await page.locator('.scenario-row').evaluateAll((lis) => lis.map((li) => {
      const open = li.querySelector('.open').getBoundingClientRect();
      const more = li.querySelector('.row-more').getBoundingClientRect();
      return { id: li.dataset.scenario, onLine: more.top >= open.top - 1 && more.bottom <= open.bottom + 1, inside: more.right <= innerWidth };
    }));
    check(rows.length >= 15, at(`only ${rows.length} rows`));
    for (const r of rows) check(r.onLine && r.inside, at(`${r.id}: ⋯ not on the drill's line ${JSON.stringify(r)}`));
    // It still opens, and its buttons work.
    await page.locator('[data-scenario="s01"] .row-more').click();
    check(await page.locator('[data-scenario="s01"] .copy-json').isVisible(), at('Copy as JSON hidden after ⋯'));
    await page.close();
  }
  // The sandbox: set up, play a pile to a win, play it again.
  for (const [width, height, font] of [[390, 844, ''], [360, 640, ''], [390, 844, 'DejaVu Sans'], [360, 640, 'DejaVu Sans']]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    last = page;
    const at = (msg) => `${width}x${height}${font ? ` ${font}` : ''} sandbox: ${msg}`;
    page.on('console', (m) => { if (m.type() === 'error') problems.push(at(`console error: ${m.text()}`)); });
    page.on('pageerror', (e) => problems.push(at(`page error: ${e.message}`)));
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    if (font) await page.addInitScript((f) => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: `:root { --font: "${f}" !important; } * { font-family: "${f}" !important; }` }))), font);
    const button = (name, scope = page) => scope.locator(`button[data-label="${name}"]`).or(scope.getByRole('button', { name, exact: true })).first();
    const bar = (name) => button(name, page.locator('.bar')).click();
    const tile = (name, zone = 'hand') => page.locator(`[data-zone="${zone}"] .tile[data-name="${name}"]`).first();
    const move = (name) => button(name, page.locator('.moves')).click();
    const board = async (where) => {
      for (const p of await page.evaluate(boardProblems)) problems.push(at(`${where}: ${p}`));
    };
    const setupFits = async (where) => {
      const r = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const bad = [...document.querySelectorAll('main.sandbox button, main.sandbox select')].filter((e) => e.offsetParent).map((e) => {
          const b = e.getBoundingClientRect();
          return { t: (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30), h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right) };
        }).filter((x) => x.h < 43.5 || x.l < 0 || x.r > vw);
        return { over: document.documentElement.scrollWidth - vw, bad };
      });
      check(r.over <= 0, at(`${where}: the page scrolls sideways by ${r.over}px`));
      for (const b of r.bad) problems.push(at(`${where}: button "${b.t}" is ${b.h}px tall or off the side (${b.l}..${b.r})`));
    };
    const PILE = ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm'];

    await page.goto(pathToFileURL(file).href);
    await page.locator('.sandbox-card button').click();
    await setupFits('blank start');
    // A card in hand, then back out: the setup screen with chips in every zone.
    await page.locator('.sb-zone[data-zone="graveyard"] button[data-label="Add"]').click();
    await page.locator('.sheet button[data-name="Dark Ritual"]').click();
    await page.locator('.sheet button[aria-label="Close"]').click();
    await setupFits('with a graveyard card');
    await button('Start').click();
    await board('start');
    await bar('Resolve Doomsday');
    for (const nm of PILE) await page.locator(`.pool button[data-name="${nm}"]`).click();
    await button('Lock in pile').click();
    await board('after lock-in');
    await bar('Pass the turn');
    await bar('Start my turn');
    await tile('Consider').click(); await move('Cast ({U})'); await bar('Resolve');
    await button('Confirm', page.locator('.choice')).click();
    await tile('Street Wraith').click(); await move('Cycle (2 life)'); await bar('Resolve');
    await tile(ORACLE).click(); await move('Cast ({U}{U})'); await bar('Resolve'); await bar('Resolve');
    check(await page.locator('.banner-text').textContent() === 'You won.', at('no win'));
    await board('won');
    await bar('Result');
    check(await page.locator('.sandbox-result h2').textContent() === 'You won', at('Result is not "You won"'));
    await button('Play again').click();
    await bar('Resolve Doomsday');
    const slots = await page.locator('.pile-slots .slot-name').allTextContents();
    check(slots.join('|') === PILE.join('|'), at(`Play again's pile is ${slots.join('|')}`));
    check(await button('Lock in pile').isEnabled(), at('Play again: Lock in is disabled'));
    await page.locator('.board-head .back').click();
    check(await page.locator('.sb-zone[data-zone="graveyard"] .sb-card').count() === 1, at('Back to setup lost the setup'));
    await page.close();
  }
} catch (e) {
  problems.push(`crashed: ${e.message.split('\n').slice(0, 3).join(' / ')}`);
  if (process.env.PLAY_SHOT && last) await last.screenshot({ path: process.env.PLAY_SHOT }).catch(() => {});
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`play: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('play: ok (390, 360; builder at 390x844, 360x844, 360x640; board at 390x844, 360x640; drill list; sandbox at 390x844 and 360x640, system font and DejaVu Sans)');
