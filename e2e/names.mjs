// Name check: node e2e/names.mjs [screenshot dir]
// Builds e2e/tiles (a tile for every built-in card, made by the app's own tile code and styles),
// opens it in Chromium and fails if any word of a card name is split across lines or sticks out of its tile.
// At 390x844, 360x844 and 360x640 (a smaller hand), in the system font and in DejaVu Sans, a wide fallback font.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { brokenNames } from './nameCheck.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'tiles-'));
await build({ root: join(here, 'tiles'), base: './', logLevel: 'error', configFile: false, plugins: [viteSingleFile()], build: { outDir: out, emptyOutDir: true } });
const shots = process.argv[2] ?? join(here, '..', 'e2e-shots');
mkdirSync(shots, { recursive: true });

const problems = [];
const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 844], [360, 640]]) {
    for (const font of ['', 'DejaVu Sans']) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      const url = pathToFileURL(join(out, 'index.html'));
      if (font) url.searchParams.set('font', font);
      await page.goto(url.href);
      await page.waitForSelector('body[data-ready="true"]');
      const bad = await page.evaluate(brokenNames);
      const where = `${width}x${height}${font ? ` ${font}` : ''}`;
      problems.push(...bad.map((b) => `${where} ${b}`));
      await page.screenshot({ path: join(shots, `names-${where.replace(/\W+/g, '-')}.png`), fullPage: true });
      await page.close();
    }
  }
} finally {
  await browser.close();
  if (!process.env.KEEP_TILES) rmSync(out, { recursive: true, force: true });
}
if (problems.length) {
  console.error(`names: FAIL (${problems.length})\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('names: ok');
