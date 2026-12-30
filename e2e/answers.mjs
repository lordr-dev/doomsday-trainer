// Plays every listed answer of every drill in the built page at 390x844, by tapping: node e2e/answers.mjs
// - Each answer's play steps (the same ones tests/engine.lines.test.ts replays in the engine)
//   end with the banner "You won.".
// - The dead-end warning never shows along an answer: after lock-in the background search
//   gets time to finish, and every step's banner is checked.
// Answers are read from src/scenarios/starter.ts through Vite, so a new answer is played too.
// Fails on any console error.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await page.route('https://cards.scryfall.io/**', (r) => r.abort());
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));

const banner = async () => (await page.locator('.banner-text').textContent())?.trim();
// A label with mana codes is drawn as symbols: match its plain label too.
const button = (name, scope = page) => scope.locator(`button[data-label="${name}"]`).or(scope.getByRole('button', { name, exact: true })).first();
const bar = (name) => button(name, page.locator('.bar')).click({ timeout: 4000 });
const tile = (zone, name) => page.locator(`[data-zone="${zone}"] .tile[data-name="${name}"]`).first();
const moveButton = (text) => page.locator('.moves button').filter({ hasText: text }).first();
const askAnswer = (text) => page.locator('.ask-options button').filter({ hasText: text }).first();

async function choose(arg) {
  const choice = page.locator('.choice');
  if (arg === 'yes') return button('Pay {1}', choice).click();
  if (arg === 'no') return button("Don't pay", choice).click();
  if (arg === 'all') for (const b of await choice.locator('.options button').all()) await b.click();
  else if (arg !== 'none') for (const nm of arg.split('|')) await choice.locator('.options button:not(.on)').filter({ hasText: nm }).first().click();
  await button('Confirm', choice).click();
}

/** One play step, as tests/lines.ts reads them. */
async function step(s) {
  const [verb, ...rest] = s.split(' ');
  let arg = rest.join(' ');
  const opts = {};
  arg = arg.replace(/ (\w+)=(\S.*?)(?= \w+=|$)/g, (_m, k, v) => { opts[k] = v; return ''; });
  switch (verb) {
    case 'pile':
      await bar('Resolve Doomsday');
      for (const nm of arg.split('|')) await page.locator(`.pool button[data-name="${nm}"]:not([disabled])`).first().click();
      return button('Lock in pile').click();
    case 'passTurn': return bar('Pass the turn');
    case 'startTurn': return bar('Start my turn');
    case 'resolve': return bar('Resolve');
    case 'choose': return choose(arg);
    case 'sac': case 'crack': {
      const color = arg.slice(-1);
      await tile('battlefield', arg.slice(0, -2)).click();
      await moveButton(verb === 'sac' ? 'Sacrifice for mana' : 'Crack for 3 mana').click();
      return askAnswer(new RegExp(`^${color}$`)).click();
    }
    case 'cycle':
      await tile('hand', arg).click();
      await moveButton(/^Cycle/).click();
      if (opts.sac) await askAnswer(opts.sac).click();
      return;
    case 'cast': {
      const alt = arg.endsWith(' alt');
      await tile('hand', alt ? arg.slice(0, -4) : arg).click();
      if (!alt) return page.locator('.moves button.primary').first().click();
      await moveButton('return an Island').click();
      return page.locator('.ask-options button').first().click();
    }
    default: throw new Error(`unknown step "${s}"`);
  }
}

let played = 0;
try {
  for (const t of STARTER_SCENARIOS) {
    for (const [i, ref] of t.references.entries()) {
      const at = (msg) => `${t.id} answer ${i + 1}: ${msg}`;
      await page.goto(pathToFileURL(file).href);
      await button('All drills').click();
      await page.locator(`[data-scenario="${t.id}"] .open`).click();
      for (const [k, s] of (ref.play ?? []).entries()) {
        try { await step(s); } catch (e) { problems.push(at(`stuck at "${s}": ${e.message.split('\n')[0]}`)); break; }
        if (k === 0) await page.waitForTimeout(1500); // the background search after lock-in
        const b = await banner();
        check(b !== NO_LINE, at(`dead-end warning after "${s}"`));
      }
      check(await banner() === 'You won.', at(`ends with "${await banner()}"`));
      played++;
    }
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
console.log(`answers: ok (${played} answers won at 390x844)`);
