// Every built-in card as a table tile, for e2e/names.mjs: one untapped and one tapped of each on the
// battlefield, and one in a hand of eight.
import '../../src/ui/styles.css';
import { CARD_DATA } from '../../src/cards/data';
import { fitNames } from '../../src/ui/fitNames';
import { tile } from '../../src/ui/tile';

// ?font=… draws the tiles in that font (before fitNames measures them).
const font = new URLSearchParams(location.search).get('font');
if (font) document.documentElement.style.setProperty('--font', `"${font}"`);
const zone = document.getElementById('tiles')!;
const names = [...new Set(CARD_DATA.map((c) => c.name))];
const hand = document.getElementById('hand')!;
names.forEach((name, i) => {
  for (const tapped of [false, true]) zone.append(tile({ id: `${i}${tapped ? 't' : ''}`, name, tapped }, { extra: [], onTap: () => {} }));
  hand.append(tile({ id: `${i}h`, name, tapped: false }, { extra: [], onTap: () => {} }));
});
fitNames(document.body);
document.body.dataset.ready = 'true';
