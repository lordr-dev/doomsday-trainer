// Plays every listed answer of every drill in the built page at 390x844 and 360x640, by tapping: node e2e/answers.mjs
// - Each answer's play steps (the same ones tests/engine.lines.test.ts replays in the engine)
//   end with the banner "You won.".
// - The dead-end warning never shows along an answer: after lock-in the background search
//   gets time to finish, and every step's banner is checked.
// - At every step, and with each card picked up, the board passes e2e/boardCheck.mjs (fits the phone,
//   buttons big enough, stack and rules text readable, choices in view), and no card name breaks.
// Answers are read from src/scenarios/starter.ts through Vite, so a new answer is played too.
// Fails on any console error.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { boardProblems } from './boardCheck.mjs';
import { brokenNames } from './nameCheck.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const file = resolve(root, 'dist', 'index.html');
if (!existsSync(file)) { console.error('answers: run `npm run build` first'); process.exit(1); }

const { createServer } = await import('vite');
const vite = await createServer({ root, configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true, hmr: false, ws: false } });
const { STARTER_SCENARIOS } = await vite.ssrLoadModule('/src/scenarios/starter.ts');
await vite.close();

const NO_LINE = "You can't win from here: no line of play wins. Undo to try another way.";
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const browser = await chromium.launch();
let page;
/** Problems on the board as it is now, once any card movement has settled. Each one is reported once per answer. */
let seen = new Set();
async function look(at) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => document.getAnimations().length === 0, null, { timeout: 3000 }).catch(() => {});
  const found = [...await page.evaluate(boardProblems), ...(await page.evaluate(brokenNames)).map((n) => `name: ${n}`)];
  for (const f of found) if (!seen.has(f)) { seen.add(f); problems.push(at(f)); }
}

const banner = async () => (await page.locator('.banner-text').textContent())?.trim();
// A label with mana codes is drawn as symbols: match its plain label too.
const button = (name, scope = page) => scope.locator(`button[data-label="${name}"]`).or(scope.getByRole('button', { name, exact: true })).first();
const bar = (name) => button(name, page.locator('.bar')).click({ timeout: 4000 });
const tile = (zone, name) => page.locator(`[data-zone="${zone}"] .tile[data-name="${name}"]`).first();
const moveButton = (text) => page.locator('.moves button').filter({ hasText: text }).first();
const askAnswer = (text) => page.locator('.ask-options button').filter({ hasText: text }).first();

async function choose(arg, here) {
  const choice = page.locator('.choice');
  if (arg === 'yes') return button('Pay {1}', choice).click();
  if (arg === 'no') return button("Don't pay", choice).click();
  if (arg === 'all') for (const b of await choice.locator('.options button').all()) await b.click();
  else if (arg !== 'none') for (const nm of arg.split('|')) await choice.locator('.options button:not(.on)').filter({ hasText: nm }).first().click();
  await look(here);
  await button('Confirm', choice).click();
}

/** One play step, as tests/lines.ts reads them. */
async function step(s, here) {
  const [verb, ...rest] = s.split(' ');
  let arg = rest.join(' ');
  const opts = {};
  arg = arg.replace(/ (\w+)=(\S.*?)(?= \w+=|$)/g, (_m, k, v) => { opts[k] = v; return ''; });
  switch (verb) {
    case 'pile':
      await bar('Resolve Doomsday');
      await look(here);
      for (const nm of arg.split('|')) await page.locator(`.pool button[data-name="${nm}"]:not([disabled])`).first().click();
      return button('Lock in pile').click();
    case 'passTurn': return bar('Pass the turn');
    case 'startTurn': return bar('Start my turn');
    case 'resolve': return bar('Resolve');
    case 'choose': return choose(arg, here);
    case 'sac': case 'crack': {
      const color = arg.slice(-1);
      await tile('battlefield', arg.slice(0, -2)).click();
      await look(here);
      await moveButton(verb === 'sac' ? 'Sacrifice for mana' : 'Crack for 3 mana').click();
      return askAnswer(new RegExp(`^${color}$`)).click();
    }
    case 'cycle':
      await tile('hand', arg).click();
      await look(here);
      await moveButton(/^Cycle/).click();
      if (opts.sac) await askAnswer(opts.sac).click();
      return;
    case 'cast': {
      const alt = arg.endsWith(' alt');
      await tile('hand', alt ? arg.slice(0, -4) : arg).click();
      await look(here);
      if (!alt) return page.locator('.moves button.primary').first().click();
      await moveButton('return an Island').click();
      return page.locator('.ask-options button').first().click();
    }
    default: throw new Error(`unknown step "${s}"`);
  }
}

let played = 0;
// SIZES=360x640 plays at that size alone.
const SIZES = process.env.SIZES ? process.env.SIZES.split(',').map((s) => s.split('x').map(Number)) : [[390, 844], [360, 640]];
try {
  for (const [width, height] of SIZES) {
    page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.route('https://cards.scryfall.io/**', (r) => r.abort());
    // FONT="DejaVu Sans" plays in that font, as on a machine without Inter.
    if (process.env.FONT) await page.addInitScript((f) => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: `:root { --font: "${f}" !important; }` }))), process.env.FONT);
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    for (const t of STARTER_SCENARIOS) {
      for (const [i, ref] of t.references.entries()) {
        const at = (msg) => `${width}x${height} ${t.id} answer ${i + 1}: ${msg}`;
        seen = new Set();
        await page.goto(pathToFileURL(file).href);
        await button('All drills').click();
        await page.locator(`[data-scenario="${t.id}"] .open`).click();
        await look((msg) => at(`at the start: ${msg}`));
        for (const [k, s] of (ref.play ?? []).entries()) {
          const here = (msg) => at(`at "${s}": ${msg}`);
          try { await step(s, here); } catch (e) { problems.push(at(`stuck at "${s}": ${e.message.split('\n')[0]}`)); break; }
          if (k === 0) await page.waitForTimeout(1500); // the background search after lock-in
          await look((msg) => at(`after "${s}": ${msg}`));
          const b = await banner();
          check(b !== NO_LINE, at(`dead-end warning after "${s}"`));
        }
        check(await banner() === 'You won.', at(`ends with "${await banner()}"`));
        played++;
      }
    }
    await page.close();
  }
} catch (e) {
  problems.push(`crashed: ${e.message.split('\n').slice(0, 3).join(' / ')}`);
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`answers: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`answers: ok (${played / SIZES.length} answers won at ${SIZES.map((s) => s.join('x')).join(' and ')}, board checked at every step)`);
