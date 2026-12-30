import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { contrast, hex, lowestTint, readTheme, tintOver, worstContrast, type RGB } from '../scripts/contrast.ts';

const px = (...cs: RGB[]) => Uint8Array.from(cs.flat());

test('contrast: black on white is 21, a colour on itself is 1', () => {
  expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
  expect(contrast(hex('#5b3fb0'), hex('#5b3fb0'))).toBeCloseTo(1, 5);
  expect(contrast(hex('#777777'), hex('#ffffff'))).toBeCloseTo(4.48, 2);
});

test('tintOver: white at 50% over black is mid grey', () => {
  const [r, g, b] = tintOver([0, 0, 0], [255, 255, 255], 0.5);
  for (const c of [r, g, b]) expect(c).toBeCloseTo(127.5, 1);
  expect(tintOver([10, 20, 30], [200, 100, 0], 1)).toEqual([200, 100, 0]);
});

test('worstContrast finds the worst pixel under the tint', () => {
  const white: RGB = [255, 255, 255];
  const dark: RGB = [20, 20, 20];
  // Dark text: the darkest pixel is the worst.
  const darkText = worstContrast(px([255, 255, 255], [0, 0, 0]), white, 0.5, dark);
  expect(darkText).toBeCloseTo(contrast(dark, tintOver([0, 0, 0], white, 0.5)), 5);
  // One bad pixel among good ones still decides it.
  expect(worstContrast(px([255, 255, 255], [255, 255, 255], [0, 0, 0]), white, 0.9, dark)).toBeLessThan(worstContrast(px([255, 255, 255]), white, 0.9, dark));
});

test('the white highlight lowers contrast for light text, and is counted', () => {
  const felt = hex('#1f2b36');
  const light = hex('#e9eef2');
  const pixels = px([40, 40, 40]);
  expect(worstContrast(pixels, felt, 0.8, light, 0.07)).toBeLessThan(worstContrast(pixels, felt, 0.8, light));
});

test('lowestTint: the smallest whole percent at which every text colour passes 4.5', () => {
  const pixels = px([255, 255, 255], [0, 0, 0]);
  const tint = hex('#f6f4ef');
  const texts = [hex('#1d1d21'), hex('#5d5b57')];
  const p = lowestTint(pixels, tint, texts)!;
  expect(p).toBeGreaterThan(60);
  for (const t of texts) expect(worstContrast(pixels, tint, p / 100, t)).toBeGreaterThanOrEqual(4.5);
  expect(Math.min(...texts.map((t) => worstContrast(pixels, tint, (p - 1) / 100, t)))).toBeLessThan(4.5);
  // Never below the floor, and undefined when even a full tint fails.
  expect(lowestTint(px([250, 250, 250]), tint, texts)).toBe(60);
  expect(lowestTint(pixels, tint, [hex('#f0f0f0')])).toBeUndefined();
});

test('readTheme reads the colours and tints from styles.css', () => {
  const theme = readTheme(readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8'));
  expect(theme.page.bg).toEqual(hex('#15161a'));
  expect(theme.page.texts).toEqual({ ink: hex('#ecebe6'), muted: hex('#b7b5ae'), accent: hex('#f2b84b') });
  expect(theme.mat.felt).toEqual(hex('#1d2129'));
  expect(theme.mat.texts).toEqual({ 'felt-ink': hex('#ecebe6'), 'felt-muted': hex('#b7b5ae'), 'felt-gold': hex('#f2b84b') });
  expect(theme.mat.highlight).toBeCloseTo(0.07, 5);
  expect(theme.tints.page).toBeGreaterThanOrEqual(0.6);
  expect(theme.tints.mat).toBeGreaterThanOrEqual(0.6);
});

test('text on cards, panels and buttons reaches AA', () => {
  const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
  const c = (name: string) => hex(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`).exec(css)![1]!);
  for (const on of ['panel', 'card', 'accent-soft'])
    for (const text of ['ink', 'muted', 'accent', 'good', 'warn', 'bad']) expect(contrast(c(text), c(on)), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
  for (const fill of ['accent', 'good', 'bad']) expect(contrast(c('accent-ink'), c(fill)), `accent-ink on ${fill}`).toBeGreaterThanOrEqual(4.5);
});
