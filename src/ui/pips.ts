import { h } from './dom';

/** A run of mana codes, with or without the brackets around it: "({1}{U})", "{1}". */
const RUN = /\(?((?:\{[^}]+\})+)\)?/g;
const COLOR: Record<string, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };

const symbols = (run: string) => [...run.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);

function word(sym: string): string {
  if (/^\d+$/.test(sym)) return `${sym} generic`;
  if (sym === 'T') return 'tap';
  if (sym.endsWith('/P')) return `${COLOR[sym[0]!] ?? sym[0]} or 2 life`;
  return COLOR[sym] ?? sym;
}

/** The text with each run of mana codes said in words: "Cast ({1}{U})" → "Cast (1 generic, blue)". */
export const spoken = (text: string) => text.replace(RUN, (_, run: string) => `(${symbols(run).map(word).join(', ')})`);

export const hasManaCodes = (text: string) => /\{[^}]+\}/.test(text);

/** The text with each run of mana codes drawn as small round symbols; brackets right around a run go. */
export function withPips(text: string, run: RegExp = RUN): (string | HTMLElement)[] {
  const out: (string | HTMLElement)[] = [];
  let at = 0;
  for (const m of text.matchAll(run)) {
    if (m.index! > at) out.push(text.slice(at, m.index));
    const syms = symbols(m[1]!);
    out.push(h('span', { class: 'pips', role: 'img', 'aria-label': syms.map(word).join(', ') },
      syms.map((s) => h('span', { class: `pip pip-${s.toLowerCase().replace(/[^a-z0-9]/g, '')}`, 'aria-hidden': 'true' }, s.replace('/P', 'ᵖ')))));
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** A card's rules text with its mana codes drawn as symbols. Its brackets stay: "({T}: Add {U}.)". */
export const rulesText = (text: string) => withPips(text, /((?:\{[^}]+\})+)/g);

/**
 * A button whose label may hold mana codes: drawn with symbols, read out in
 * words, and still findable by its plain label in `data-label`.
 */
export function labelButton(label: string, props: Record<string, unknown> = {}): HTMLElement {
  return h('button', { ...props, 'data-label': label, 'aria-label': hasManaCodes(label) ? spoken(label) : undefined }, withPips(label));
}
