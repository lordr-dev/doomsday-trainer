import { pileRequirement } from '../actions';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import { isLand } from '../engine/play';
import { INTERACTIONS } from '../interactions';
import { MANA_COLORS, type CardInstance, type GameState } from '../state';
import { h } from './dom';
import { fitNames } from './fitNames';
import { tile } from './tile';

/** The pool's groups, by the job a card does in a pile. The first match wins, so a free counterspell is protection, not a draw. */
const JOBS: { name: string; has: (d: CardDef) => boolean }[] = [
  { name: 'Lands', has: isLand },
  { name: 'Wins', has: (d) => d.tags.includes('wincon') },
  { name: 'Draw and cycle', has: (d) => d.tags.includes('cantrip') },
  { name: 'Mana', has: (d) => d.tags.includes('mana') },
  { name: 'Protection', has: (d) => d.tags.includes('protection') || d.tags.includes('interaction') },
];
const OTHER = 'Everything else';
/** The order the groups are shown in: lands last, since they're picked least. */
const SHOWN = ['Wins', 'Draw and cycle', 'Mana', 'Protection', OTHER, 'Lands'];

export function jobOf(name: string, extra: readonly CardDef[] = []): string {
  const def = findCard(name, extra);
  return (def && JOBS.find((j) => j.has(def))?.name) ?? OTHER;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** When you'd see the card in slot `i` (0 is the top): a drill that lets you pass gives you the next draw step for free. */
export function whenDrawn(i: number, canPass: boolean): string {
  if (!canPass) return `${plural(i + 1, 'draw')} away`;
  return i === 0 ? 'Your next draw step' : plural(i, 'extra draw');
}

/** "Ponder, Lotus Petal ×2" */
function tally(cards: readonly { name: string }[]): string {
  const n = new Map<string, number>();
  for (const c of cards) n.set(c.name, (n.get(c.name) ?? 0) + 1);
  return [...n].map(([name, k]) => (k > 1 ? `${name} ×${k}` : name)).join(', ');
}

/** What the table shows, in words: the builder covers the table while you choose. */
export function spotFacts(s: GameState, extra: readonly CardDef[] = []): [string, string][] {
  const lands = s.zones.battlefield.filter((c) => isLand(findCard(c.name, extra)));
  const others = s.zones.battlefield.filter((c) => !lands.includes(c));
  const mana = MANA_COLORS.filter((c) => s.mana[c] > 0).map((c) => c.repeat(s.mana[c])).join('');
  const facts: [string, string][] = [
    // Doomsday takes half your life, rounded up.
    ['Life after Doomsday', String(Math.floor(s.life / 2))],
    ['Lands', lands.length ? `${lands.length} (${lands.filter((c) => !c.tapped).length} untapped)` : 'None'],
    ['Hand', s.zones.hand.length ? tally(s.zones.hand) : 'Empty'],
  ];
  if (others.length) facts.push(['Also in play', tally(others)]);
  if (mana) facts.push(['Mana floating', mana]);
  facts.push(['Storm', String(s.storm)]);
  facts.push(['Opponent', s.oppHand.length ? s.oppHand.map((i) => INTERACTIONS[i].label).join(', ') : INTERACTIONS.none.label]);
  return facts;
}

/** The same, short enough to sit under a card space. */
export function whenShort(i: number, canPass: boolean): string {
  if (!canPass) return plural(i + 1, 'draw');
  return i === 0 ? 'Draw step' : `+${plural(i, 'draw')}`;
}

/** The pool's tabs: a short name for each job. */
const TAB: Record<string, string> = { 'Draw and cycle': 'Draw', [OTHER]: 'Other' };
const tabName = (job: string) => TAB[job] ?? job;
const ORDINAL = ['card 1', 'card 2', 'card 3', 'card 4', 'card 5'];
/** The short label is for the eye; the card's own label says it in full. */
const withHidden = (el: HTMLElement) => { el.setAttribute('aria-hidden', 'true'); return el; };

export interface PileBuilderOpts {
  onBack?: () => void;
  /** Say when each card would be drawn. That makes a drill easier, so it can be turned off. */
  hints?: boolean;
  setHints?: (on: boolean) => void;
  /** Which of the pool's tabs is open ('All' or a job), kept by the caller across re-renders. */
  tab?: string;
  setTab?: (tab: string) => void;
}

/**
 * Doomsday's choice: pick `pileRequirement` cards from library + graveyard, top first.
 * The pile is a row of card spaces in draw order, above the cards you can pick. Tap a card in the pile
 * to pick it up: it can then be drawn earlier or later, or taken out.
 * `picked` holds instance ids and is mutated in place, so the caller keeps the draft across re-renders.
 */
export function renderPileBuilder(host: HTMLElement, s: GameState, onLock: (ids: string[]) => void, picked: string[] = [], extra: readonly CardDef[] = [], opts: PileBuilderOpts = {}): void {
  let hints = opts.hints ?? true;
  let tab = opts.tab ?? 'All';
  /** The id of the card picked up from the pile, if any. */
  let lifted: string | undefined;
  const need = pileRequirement(s);
  const pool: CardInstance[] = [...s.zones.library, ...s.zones.graveyard];
  const byId = new Map(pool.map((c) => [c.id, c]));
  const fromGraveyard = new Set(s.zones.graveyard.map((c) => c.id));
  // Drop anything that left the pool (e.g. after an undo).
  for (let i = picked.length - 1; i >= 0; i--) if (!byId.has(picked[i]!)) picked.splice(i, 1);

  const draw = () => {
    // Every change redraws the builder: put the keyboard back where it was.
    const focused = host.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const chosen = new Set(picked);
    const groups = new Map<string, CardInstance[]>();
    for (const c of pool) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
    const names = [...groups.keys()].sort((a, b) => a.localeCompare(b));
    const full = picked.length >= need;
    if (lifted && !picked.includes(lifted)) lifted = undefined;

    const poolCard = (name: string) => {
      const left = groups.get(name)!.filter((c) => !chosen.has(c.id));
      const inGy = left.filter((c) => fromGraveyard.has(c.id)).length;
      const card = tile({ id: `pool ${name}`, name, tapped: false }, {
        extra,
        onTap: () => {
          // Library copies first; graveyard copies only once those run out.
          const next = left.find((c) => !fromGraveyard.has(c.id)) ?? left[0];
          if (next) { picked.push(next.id); draw(); }
        },
      }) as HTMLButtonElement;
      card.classList.add('pick');
      card.dataset.key = `add ${name}`;
      card.disabled = left.length === 0 || full;
      card.setAttribute('aria-label', `${name}, ${left.length} left${inGy ? `, ${inGy} in graveyard` : ''}`);
      card.querySelector('.tile-name')?.classList.add('pick-name');
      card.append(h('span', { class: 'count', 'aria-hidden': 'true' }, `×${left.length}`));
      if (inGy) card.querySelector('.tile-name')?.before(h('span', { class: 'gy', 'aria-hidden': 'true' }, `${inGy} in graveyard`));
      return h('li', {}, card);
    };
    const jobs = SHOWN.filter((job) => names.some((n) => jobOf(n, extra) === job));
    if (tab !== 'All' && !jobs.includes(tab)) tab = 'All';
    const setTab = (t: string) => { tab = t; opts.setTab?.(t); draw(); };
    const tabs = h('div', { class: 'pool-tabs', role: 'group', 'aria-label': 'Show cards' },
      ['All', ...jobs].map((job) => h('button', { 'aria-pressed': String(tab === job), 'data-key': `tab ${job}`, onclick: () => setTab(job) }, tabName(job))));
    const poolGroups = (tab === 'All' ? jobs : [tab]).map((job) =>
      h('div', { class: 'pool-group' }, tab === 'All' ? h('h4', {}, job) : null,
        h('ul', { class: 'pool' }, names.filter((n) => jobOf(n, extra) === job).map(poolCard))));

    const move = (i: number, j: number) => { [picked[i], picked[j]] = [picked[j]!, picked[i]!]; draw(); };
    const slots = Array.from({ length: need }, (_, i) => {
      const id = picked[i];
      const when = hints ? h('span', { class: 'slot-when' }, whenShort(i, !!s.canPass)) : null;
      if (id === undefined) {
        const next = i === picked.length;
        return h('li', { class: next ? 'open next' : 'open' },
          h('span', { class: 'slot-space', 'aria-hidden': 'true' }, String(i + 1)),
          h('span', { class: 'sr-only' }, `${ORDINAL[i]}: empty${hints ? `, ${whenDrawn(i, !!s.canPass)}` : ''}`),
          when ? withHidden(when) : null);
      }
      const card = tile(byId.get(id)!, { extra, lifted: lifted === id, onTap: () => { lifted = lifted === id ? undefined : id; draw(); } });
      card.classList.add('slot-card');
      card.dataset.key = `slot ${id}`;
      card.querySelector('.tile-name')?.classList.add('slot-name');
      card.setAttribute('aria-label', `${ORDINAL[i]}: ${byId.get(id)!.name}${hints ? `, ${whenDrawn(i, !!s.canPass)}` : ''}`);
      return h('li', { class: lifted === id ? 'lifted' : '' }, card, when ? withHidden(when) : null);
    });
    const at = lifted ? picked.indexOf(lifted) : -1;
    const tools = at >= 0
      ? h('div', { class: 'slot-tools' },
        h('span', { class: 'tools-name' }, `${byId.get(lifted!)!.name}, ${ORDINAL[at]}`),
        h('button', { 'data-key': 'earlier', disabled: at === 0, onclick: () => move(at, at - 1) }, 'Draw earlier'),
        h('button', { 'data-key': 'later', disabled: at === picked.length - 1, onclick: () => move(at, at + 1) }, 'Draw later'),
        h('button', { 'data-key': 'out', onclick: () => { picked.splice(at, 1); lifted = undefined; draw(); } }, 'Take out'))
      : h('p', { class: 'hint slot-help' }, full ? 'Tap a card in the pile to move it or take it out.' : 'Top card first. Tap a card below to add it.');

    // Once the pile is full every pool card is disabled, so on a phone the pool gives way to one line.
    // On a wide screen the pool sits beside the pile, in nobody's way: it stays, dimmed.
    const wide = !!window.matchMedia?.('(min-width: 900px)').matches;
    const facts = spotFacts(s, extra);
    host.replaceChildren(
      h('div', { class: 'pile-columns' },
        h('div', { class: 'pile-head' },
          opts.onBack ? h('button', { class: 'back', 'aria-label': 'Back to drills', onclick: opts.onBack }, '←') : null,
          h('div', {},
            h('h2', {}, hints ? 'What do you draw, and when?' : 'Build your pile'),
            hints ? h('p', { class: 'hint pile-why' }, s.canPass
              ? 'You can pass the turn, so card 1 is your next draw step. Every card under it takes a draw spell or a cycler.'
              : 'No free draw this turn: every card takes a draw spell or a cycler to reach.') : null)),
        h('dl', { class: 'facts' }, facts.map(([k, v]) =>
          h('div', { class: k === 'Opponent' && s.oppHand.length ? 'opp' : null }, h('dt', {}, k), h('dd', {}, v)))),
        h('div', { class: 'pile-col' },
          h('div', { class: 'pile-title' },
            h('h3', {}, `Pile ${picked.length}/${need}, top card first`),
            h('button', { class: 'hints-btn', 'data-key': 'hints', onclick: () => { hints = !hints; opts.setHints?.(hints); draw(); } }, hints ? 'Hide draw hints' : 'Show draw hints')),
          h('ol', { class: 'pile-slots', style: `--slots: ${need}` }, slots),
          tools),
        h('div', { class: 'pool-col' },
          need < 5 ? h('p', { class: 'hint' }, `Only ${need} card${need === 1 ? '' : 's'} left to choose from: they all go in the pile.`) : null,
          full ? h('p', { class: 'hint pool-full' }, `All ${need} picked. Tap a card in the pile to swap it.`) : null,
          full && !wide ? null : h('div', { class: 'pool-groups' }, jobs.length > 1 ? tabs : null, poolGroups)),
      ),
      h('div', { class: 'row lock-row' },
        full ? null : h('span', { class: 'to-go' }, `${need - picked.length} to go`),
        h('button', { class: 'primary big', disabled: picked.length !== need, onclick: () => onLock([...picked]) }, 'Lock in pile')),
    );
    fitNames(host);
    if (focused) [...host.querySelectorAll<HTMLElement>('[data-key]')].find((el) => el.dataset.key === focused)?.focus({ preventScroll: true });
  };

  host.classList.add('pile-builder');
  host.dataset.need = String(need);
  draw();
}
