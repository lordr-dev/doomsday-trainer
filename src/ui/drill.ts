import { canPassTurn, type Action } from '../actions';
import { artFor } from '../cards/art';
import { findCard } from '../cards/index';
import type { ManaColor } from '../cards/types';
import { anywayMoves, coach, mainMoves, triggerDevotion, type CoachButton, type Move } from '../engine/coach';
import { landColors } from '../engine/cost';
import { hasSubtype, isBlue, isLand } from '../engine/play';
import { applyAction, resetHistory, undo, type History } from '../history';
import { INTERACTIONS } from '../interactions';
import { findInstance, MANA_COLORS, type CardInstance, type GameState, type InteractionId, type Zone } from '../state';
import type { App, DrillSession } from './app';
import { manaCost, openCardSheet, typeLine } from './cardSheet';
import { checkView } from './checkView';
import { h, openSheet } from './dom';
import { renderPileBuilder } from './pileBuilder';
import { ARROW, BACK, MORE, UNDO, icon } from './icons';
import { labelButton, rulesText, withPips } from './pips';
import { knownReach, watchReach } from './reachWatch';
import { tile } from './tile';

const ORACLE = "Thassa's Oracle";
const ZONE_MOVES: { label: string; to: Zone; at?: 'top' | 'bottom' }[] = [
  { label: 'To hand', to: 'hand' },
  { label: 'To battlefield', to: 'battlefield' },
  { label: 'To stack', to: 'stack' },
  { label: 'To graveyard', to: 'graveyard' },
  { label: 'To exile', to: 'exile' },
  { label: 'Top of library', to: 'library', at: 'top' },
  { label: 'Bottom of library', to: 'library', at: 'bottom' },
];

// Screen state that lives as long as one drill session.
interface DrillUi {
  session?: DrillSession;
  /** The card lifted off the table, whose moves are showing. */
  lifted?: string;
  /** Index of a move in the lifted card's list that is asking for its colour, land or card. */
  asking?: number;
  moreMoves: boolean;
  /** The pending choice's picks so far, in tap order. */
  picks: string[];
  pilePicked: string[];
  /** The pile builder's open tab, kept while you build. */
  pileTab?: string;
  checking: boolean;
  flagging: boolean;
  error?: string;
}
let ui: DrillUi = fresh();
function fresh(session?: DrillSession): DrillUi {
  return { session, moreMoves: false, picks: [], pilePicked: [], checking: false, flagging: false };
}

export function renderDrill(root: HTMLElement, app: App): void {
  const d = app.drill!;
  if (ui.session !== d) ui = fresh(d);
  const s = d.history.present;
  const extra = app.extra;
  const rerender = () => app.render();

  /** Apply actions through the history; an engine refusal shows as an error. */
  const act = (...actions: Action[]) => {
    try {
      for (const a of actions) d.history = applyAction(d.history, a, extra);
      ui.error = undefined;
    } catch (e) {
      ui.error = e instanceof Error ? e.message : String(e);
    }
    ui.lifted = undefined;
    ui.asking = undefined;
    ui.moreMoves = false;
    ui.picks = [];
    rerender();
  };
  /** The one way a card's move is played: tap sheet today, a drag later. */
  const playMove = (move: Move) => act(move.action);
  const lift = (id: string) => {
    if (s.pending || s.outcome) return;
    ui.lifted = ui.lifted === id ? undefined : id;
    ui.asking = undefined;
    ui.moreMoves = false;
    rerender();
  };
  const tileFor = (c: CardInstance) => tile(c, { extra, lifted: ui.lifted === c.id, onTap: () => lift(c.id) });

  // Is a win still possible from here? Searched in the background; the screen redraws
  // only if not, keeping any open menus open, since nobody tapped anything.
  watchReach(s, extra, () => {
    const open = [...root.querySelectorAll('details[open]')].map((el) => el.className);
    rerender();
    for (const c of open) root.querySelector(`details.${c.split(' ')[0]}`)?.setAttribute('open', '');
  });

  if (ui.checking) {
    root.append(header(app, d), h('main', { class: 'drill' }, checkView(app, d, ui, rerender, () => { ui.checking = false; rerender(); })));
    return;
  }

  const banner = coach(s, extra, knownReach(s));
  const coachButton = (b: CoachButton) => h('button', {
    class: 'primary coach-btn',
    onclick: () => {
      if (b.kind === 'check') { ui.checking = true; rerender(); }
      else if (b.kind === 'startTurn') act({ type: 'startTurn' });
      else if (b.kind === 'passTurn') act({ type: 'passTurn' });
      else act({ type: 'resolveTop' });
    },
  }, withPips(b.kind === 'check' ? checkLabel(d) : b.label));

  const oracleSeen = [...s.zones.hand, ...s.zones.stack, ...s.zones.battlefield].some((c) => c.name === ORACLE);
  const lib = s.zones.library;
  const piles = (z: 'graveyard' | 'exile', label: string) => h('button', {
    class: 'pile-btn', 'data-zone': z,
    onclick: () => zoneSheet(label, s.zones[z], tileFor),
  }, `${label} ${s.zones[z].length}`);

  const choosing = !!s.pending && s.pending.kind !== 'pile';
  const undoButton = () => h('button', {
    class: 'undo icon-btn', 'aria-label': 'Undo', 'data-label': 'Undo', disabled: d.history.past.length === 0,
    onclick: () => {
      const undone = d.history.actions?.[d.history.actions.length - 1];
      d.history = undo(d.history);
      const relock = undone?.type === 'choose' && d.history.present.pending?.kind === 'pile' && !ui.pilePicked.length ? undone.picks : undefined;
      ui = { ...fresh(d), pilePicked: relock ? [...relock] : ui.pilePicked, pileTab: ui.pileTab };
      rerender();
    },
  }, icon(UNDO));
  const top = s.zones.stack[s.zones.stack.length - 1];
  const overlay = s.pending?.kind === 'pile' ? 'has-pile' : s.pending ? 'has-choice' : '';
  const stat = (key: string, value: number, label: string) => h('div', { class: 'stat' },
    h('span', { class: 'stat-value', 'data-stat': key }, String(value)), h('span', { class: 'stat-label' }, label));

  root.append(
    h('main', { class: `drill board${overlay ? ` ${overlay}` : ''}` },
      boardHead(app, d, s, moreMenu(s, d, act, () => { d.history = resetHistory(d.history); ui = fresh(d); rerender(); }, () => { ui.checking = true; rerender(); })),
      h('section', { class: `goal banner${top?.kind === 'opponent' ? ' opp-event' : ''}`, role: 'status' },
        s.pileLocked && !s.outcome ? h('div', { class: 'goal-stats', 'aria-hidden': 'true' },
          stat('library', lib.length, 'Library'), icon(ARROW), stat('devotion', triggerDevotion(s, extra), 'Devotion')) : null,
        h('div', { class: 'goal-text' },
          h('p', { class: 'banner-text' }, withPips(banner.text)),
          ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null)),
      oppArea(s, justLogged(d.history)),
      h('section', { class: 'table' },
        h('div', { class: 'table-scroll' },
          h('section', { class: 'zone stack-zone', 'data-zone': 'stack', style: `--n: ${s.zones.stack.length}` },
            // Top first, drawn in front of the rest.
            s.zones.stack.length ? [...s.zones.stack].reverse().map((c, i) => withClass(tileFor(c), i === 0 ? 'top' : '')) : h('p', { class: 'empty' }, 'Stack is empty')),
          h('div', { class: 'table-row' },
            h('section', { class: 'zone', 'data-zone': 'battlefield' }, s.zones.battlefield.map(tileFor)),
            h('div', { class: 'deck-col' },
              h('button', {
                class: 'deck', 'data-zone': 'library', 'aria-label': `Library, ${lib.length} cards`,
                onclick: () => (s.pileLocked ? zoneSheet('Your pile, top first', lib, tileFor) : searchLibrary(s, (c) => lift(c.id))),
              },
              h('span', { class: 'deck-count' }, String(lib.length)),
              h('span', { class: 'deck-label' }, s.pileLocked ? 'pile' : 'library')),
              piles('graveyard', 'Graveyard'), piles('exile', 'Exile')))),
        // Outside the scrolling part: your life and storm stay in view however full the table gets.
        h('div', { class: 'stats' },
          h('span', { class: 'counter', 'data-field': 'life' }, 'Life ', h('span', { class: 'value' }, String(s.life))),
          h('span', { class: 'counter', 'data-field': 'storm' }, 'Storm ', h('span', { class: 'value' }, String(s.storm))),
          MANA_COLORS.filter((c) => s.mana[c] > 0).map((c) => h('span', { class: `pool-chip pip-${c.toLowerCase()}`, 'data-field': `mana-${c}` }, `${c} ${s.mana[c]}`)))),
      h('section', { class: `zone hand${s.zones.hand.length >= 6 ? ' tight' : ''}`, 'data-zone': 'hand', style: `--n: ${s.zones.hand.length}` },
        s.zones.hand.length ? s.zones.hand.map((c, i) => withVar(tileFor(c), '--i', i)) : h('p', { class: 'empty' }, 'Hand empty')),
      // A choice brings its own Undo and main button in the bar's place.
      choosing ? null : h('div', { class: 'bar' },
        undoButton(),
        banner.button ? coachButton(banner.button)
          : s.pileLocked && !s.pending ? h('button', { class: 'coach-btn check-btn', onclick: () => { ui.checking = true; rerender(); } }, checkLabel(d))
          : null,
      ),
      s.pending ? choiceSheet(s, app, act, undoButton()) : null,
      ui.lifted && !s.pending ? movesSheet(s, ui.lifted, app, act, playMove, rerender) : null,
    ),
  );
  // An overlay covers part of the board: keep the keyboard and screen readers off what's under it.
  const covered = s.pending?.kind === 'pile' ? '.goal, .opp, .table, .hand'
    : s.pending?.kind === 'yesno' ? ''
    : s.pending ? '.table, .hand'
    : root.querySelector('.moves') ? '.opp, .table, .hand, .bar' : '';
  if (covered) for (const el of root.querySelectorAll(covered)) el.setAttribute('inert', '');
}

function withClass(el: HTMLElement, cls: string): HTMLElement {
  if (cls) el.classList.add(cls);
  return el;
}

function withVar(el: HTMLElement, name: string, value: number): HTMLElement {
  el.style.setProperty(name, String(value));
  return el;
}

/** Whose turn and which step, as the header's second line. */
export function stepLabel(s: GameState): string {
  return s.step === 'oppEnd' ? 'Their turn · end step' : 'Your turn · main phase';
}

function boardHead(app: App, d: DrillSession, s: GameState, more: HTMLElement): HTMLElement {
  return h('header', { class: 'board-head' },
    d.kind === 'sandbox'
      ? h('button', { class: 'icon-btn back', 'aria-label': 'Back to setup', onclick: () => app.go('sandbox') }, icon(BACK))
      : h('button', { class: 'icon-btn back', 'aria-label': 'Back to drills', onclick: () => app.go('drills') }, icon(BACK)),
    h('div', { class: 'board-title' }, h('h1', {}, d.title), h('p', { class: 'step' }, stepLabel(s))),
    more);
}

const checkLabel = (d: DrillSession) => (d.kind === 'sandbox' ? 'Result' : 'Check');

function header(app: App, d: DrillSession): HTMLElement {
  return h('header', { class: 'top screen-top' },
    d.kind === 'sandbox'
      ? h('button', { class: 'back small', onclick: () => { ui.checking = false; app.render(); } }, '← Back to the table')
      : h('button', { class: 'back small', onclick: () => app.go('drills') }, '← Drills'),
    h('h1', {}, d.title));
}

/** The log line the last action wrote, if it wrote one. Older lines stay under More. */
function justLogged(hist: History): string | undefined {
  const s = hist.present;
  const before = hist.past[hist.past.length - 1]?.log.length ?? 0;
  return s.log.length > before ? s.log[s.log.length - 1] : undefined;
}

function oppArea(s: GameState, last: string | undefined): HTMLElement {
  const chips = s.oppHand.length
    ? s.oppHand.map((i) => h('span', { class: 'opp-chip', title: INTERACTIONS[i].text }, h('strong', {}, INTERACTIONS[i].label), ' ', h('span', { class: 'hint small' }, INTERACTIONS[i].text)))
    : [h('span', { class: 'opp-chip none' }, h('strong', {}, s.interaction.includes('none') || !s.interaction.length ? INTERACTIONS.none.label : 'Their hand is empty'))];
  return h('section', { class: 'opp' },
    h('div', { class: 'opp-row' }, h('span', { class: 'opp-badge', 'aria-hidden': 'true' }, 'OP'), h('span', { class: 'opp-name' }, 'Opponent'),
      s.oppHand.length ? h('span', { class: 'opp-holding' }, 'Holding') : null, h('div', { class: 'opp-hand' }, chips)),
    last ? h('p', { class: 'log-line' }, last) : null);
}

function moreMenu(s: GameState, d: DrillSession, act: (...a: Action[]) => void, reset: () => void, check: () => void): HTMLElement {
  const step = (field: 'life' | 'storm', label: string) => h('div', { class: 'counter-adjust', 'data-field': field },
    h('span', {}, label),
    h('button', { class: 'small', 'aria-label': `${label} minus one`, onclick: () => act({ type: 'counter', field, delta: -1 }) }, '−'),
    h('button', { class: 'small', 'aria-label': `${label} plus one`, onclick: () => act({ type: 'counter', field, delta: 1 }) }, '+'));
  return h('details', { class: 'more-menu' },
    h('summary', { 'aria-label': 'More' }, icon(MORE)),
    h('div', { class: 'more-body' },
      h('p', { class: 'brief' }, d.brief),
      s.notes.length ? h('ul', { class: 'notes' }, s.notes.map((n) => h('li', {}, n))) : null,
      h('div', { class: 'row' },
        h('button', { disabled: !s.pileLocked, onclick: check }, checkLabel(d)),
        h('button', { onclick: () => act({ type: 'draw' }) }, 'Draw'),
        h('button', { disabled: d.history.past.length === 0, onclick: reset }, 'Reset')),
      canPassTurn(s) ? h('div', { class: 'row' }, h('button', { class: 'pass-btn', onclick: () => act({ type: 'passTurn' }) }, 'Pass the turn')) : null,
      step('life', 'Life'), step('storm', 'Storm'),
      h('div', { class: 'row add-mana' }, h('span', {}, 'Add mana'),
        MANA_COLORS.map((c) => h('button', { class: `small pip-${c.toLowerCase()}`, 'aria-label': `Add ${c} mana`, onclick: () => act({ type: 'mana', color: c, delta: 1 }) }, c)),
        h('button', { class: 'small', onclick: () => act({ type: 'emptyMana' }) }, 'Empty pool')),
      s.log.length ? h('details', { class: 'log' }, h('summary', {}, 'What happened'), h('ol', {}, s.log.map((l) => h('li', {}, l)))) : null,
    ));
}

/** The lifted card's moves: main moves first, then everything v1 could do with it. */
function movesSheet(s: GameState, id: string, app: App, act: (...a: Action[]) => void, playMove: (m: Move) => void, rerender: () => void): HTMLElement | null {
  const found = findInstance(s, id);
  if (!found) return null;
  const { card, zone } = found;
  const extra = app.extra;
  const top = s.zones.stack[s.zones.stack.length - 1];
  const moves: Move[] = zone === 'stack'
    ? (top?.id === id ? [{ label: 'Resolve', action: { type: 'resolveTop' }, primary: true }] : [])
    : mainMoves(s, id, extra);
  const anyway = zone === 'stack' ? [] : anywayMoves(s, id, extra);

  const asking = ui.asking !== undefined ? moves[ui.asking] : undefined;
  const close = () => { ui.lifted = undefined; ui.asking = undefined; ui.moreMoves = false; rerender(); };
  const putBack = h('button', { class: 'put-back', onclick: close }, 'Put it back');
  const choose = (m: Move, i: number) => { if (m.needs) { ui.asking = i; rerender(); } else playMove(m); };
  // The main move goes in the bar at the bottom, where the gold button always is; the rest go under the card.
  const main = asking ? undefined : moves.find((m) => m.primary);
  let body: (HTMLElement | null)[];
  if (asking) {
    body = [h('p', { class: 'hint' }, askPrompt(asking)), h('div', { class: 'ask-options' }, askOptions(s, card, asking, app).map(([label, patch]) =>
      labelButton(label, { onclick: () => playMove({ ...asking, action: { ...asking.action, ...patch } as Action }) })))];
  } else {
    body = [
      main?.warn ? h('p', { class: 'warn small' }, withPips(main.warn)) : null,
      ...moves.map((m, i) => m === main ? null : h('div', { class: 'move' },
        labelButton(m.label, { onclick: () => choose(m, i) }),
        m.warn ? h('p', { class: 'warn small' }, withPips(m.warn)) : null)),
    ];
    if (!moves.length) {
      body.push(h('p', { class: 'hint' }, zone === 'stack' ? 'Only the top of the stack can resolve.'
        : anyway[0] ? withPips(`Can't cast it now: ${anyway[0].warn}`) : 'No game move for this card right now.'));
    }
    const zoneMoves = card.kind ? [] : [
      ...anyway.map((m) => labelButton(m.label, { title: m.warn ?? '', onclick: () => playMove(m) })),
      ...(zone === 'battlefield' ? [h('button', { onclick: () => act({ type: 'tap', id, tapped: !card.tapped }) }, card.tapped ? 'Untap' : 'Tap (no mana)')] : []),
      ...ZONE_MOVES.filter((m) => m.to !== zone || zone === 'library').map((m) => h('button', { onclick: () => act({ type: 'move', id, to: m.to, at: m.at }) }, m.label)),
    ];
    body.push(
      ui.moreMoves
        ? h('div', { class: 'more-moves' }, zoneMoves)
        : h('div', { class: 'card-links' },
          h('button', { onclick: () => { ui.moreMoves = true; rerender(); } }, 'More moves…'),
          h('button', { onclick: () => openCardSheet(card.name, { extra }) }, 'Card text')),
    );
  }
  return h('section', { class: 'sheet-inline moves', role: 'dialog', 'aria-label': `${card.name}: moves` },
    bigCard(card, extra),
    h('div', { class: 'move-list' }, body),
    h('div', { class: 'move-bar' }, putBack,
      main ? labelButton(main.label, { class: 'primary big', onclick: () => choose(main, moves.indexOf(main)) }) : null));
}

/** A card shown large: its art, name and cost, type line and rules text. */
function bigCard(card: CardInstance, extra: App['extra']): HTMLElement {
  const def = findCard(card.name, extra);
  const art = artFor(card.name);
  return h('article', { class: `big-card${card.kind === 'opponent' ? ' opp-item' : ''}` },
    art ? h('img', { class: 'big-art', src: art.art, alt: '' }) : null,
    h('div', { class: 'big-title pips' }, h('h2', {}, card.name), def?.cost ? manaCost(def.cost) : null),
    def ? h('p', { class: 'big-type' }, typeLine(def)) : null,
    def?.text ? h('p', { class: 'card-text' }, rulesText(def.text)) : null);
}

function askPrompt(m: Move): string {
  if (m.needs === 'color') return 'Which colour?';
  if (m.needs === 'exile') return 'Exile which blue card?';
  return m.action.type === 'cast' ? 'Return which Island?' : 'Sacrifice which land?';
}

/** The answers a move's `needs` can take, each with the part of the action it fills in. */
function askOptions(s: GameState, card: CardInstance, m: Move, app: App): [string, Partial<Action>][] {
  const extra = app.extra;
  if (m.needs === 'color') return landColors(card.name, extra).filter((c) => c !== 'C').map((c: ManaColor) => [c, { color: c }]);
  if (m.needs === 'exile') {
    return s.zones.hand.filter((c) => c.id !== card.id && isBlue(findCard(c.name, extra))).map((c) => [c.name, { exileId: c.id }]);
  }
  const lands = s.zones.battlefield.filter((c) => isLand(findCard(c.name, extra)));
  if (m.action.type === 'cast') return lands.filter((c) => hasSubtype(findCard(c.name, extra), 'Island')).map((c) => [label(c), { returnId: c.id }]);
  return lands.map((c) => [label(c), { sacId: c.id }]);
}
const label = (c: CardInstance) => `${c.name}${c.tapped ? ' (tapped)' : ''}`;

/** Names to card ids, top first: library copies before graveyard ones, as the builder picks. Names no longer there are skipped. */
function prefillIds(s: GameState, names: readonly string[]): string[] {
  const free = [...s.zones.library, ...s.zones.graveyard];
  const ids: string[] = [];
  for (const n of names) {
    const i = free.findIndex((c) => c.name === n);
    if (i >= 0) ids.push(free.splice(i, 1)[0]!.id);
  }
  return ids;
}

/** A pending choice: it can't be dismissed, only answered (or undone). */
function choiceSheet(s: GameState, app: App, act: (...a: Action[]) => void, undoBtn: HTMLElement): HTMLElement {
  const p = s.pending!;
  const rerender = () => app.render();
  if (p.kind === 'pile') {
    const d = ui.session;
    if (d?.prefill && !ui.pilePicked.length) { ui.pilePicked = prefillIds(s, d.prefill); d.prefill = undefined; }
    const host = h('div', {});
    renderPileBuilder(host, s, (ids) => { ui.pilePicked = []; act({ type: 'choose', picks: ids }); }, ui.pilePicked, app.extra, {
      hints: app.store.drawHints(),
      setHints: (on) => app.store.setDrawHints(on),
      tab: ui.pileTab,
      setTab: (tab) => { ui.pileTab = tab; },
    });
    return h('section', { class: 'sheet-inline choice pile-sheet', role: 'dialog', 'aria-label': 'Build your pile' }, host);
  }
  const head = choiceHead(s);
  if (p.kind === 'yesno') {
    // In the bar's place: the hand stays in view and usable.
    return h('section', { class: 'sheet-inline choice choice-bar', role: 'dialog', 'aria-label': p.prompt },
      head,
      h('div', { class: 'row' },
        undoBtn,
        h('button', { onclick: () => act({ type: 'choose', picks: ['no'] }) }, "Don't pay"),
        labelButton('Pay {1}', { class: 'primary', onclick: () => act({ type: 'choose', picks: ['yes'] }) })));
  }
  const ordered = p.kind === 'order' || p.kind === 'scry';
  const options = p.options.map((opt) => {
    const at = ui.picks.indexOf(opt);
    const onclick = () => {
      if (at >= 0) ui.picks.splice(at, 1);
      else if (opt === 'shuffle') ui.picks = ['shuffle'];
      else {
        ui.picks = ui.picks.filter((x) => x !== 'shuffle');
        if (p.max === 1) ui.picks = [];
        ui.picks.push(opt);
      }
      rerender();
    };
    const badge = ordered && at >= 0 && opt !== 'shuffle' ? h('span', { class: 'order-num' }, String(at + 1)) : null;
    const found = findInstance(s, opt);
    if (!found) {
      return h('button', { class: `option${at >= 0 ? ' on' : ''}`, 'data-opt': opt, 'aria-pressed': String(at >= 0), onclick }, badge, optionLabel(s, opt));
    }
    // A card is shown as a card. No data-id: it isn't where the card is, so it mustn't slide like it.
    const el = tile(found.card, { onTap: onclick, extra: app.extra });
    el.removeAttribute('data-id');
    el.classList.add('option');
    if (at >= 0) el.classList.add('on');
    el.dataset.opt = opt;
    el.dataset.label = found.card.name;
    el.setAttribute('aria-pressed', String(at >= 0));
    if (badge) el.append(badge);
    return el;
  });
  const n = ui.picks.length;
  const short = p.min - n;
  return h('section', { class: 'sheet-inline choice choice-over', role: 'dialog', 'aria-label': p.prompt },
    head,
    h('div', { class: 'options' }, options),
    short > 0 ? h('p', { class: 'hint choice-count' }, `Tap ${short} more`) : null,
    h('div', { class: 'row' },
      undoBtn,
      h('button', { class: 'primary', disabled: n < p.min || n > p.max, onclick: () => act({ type: 'choose', picks: [...ui.picks] }) }, 'Confirm')));
}

/** The choice sheet's heading: the card or trigger that is asking. */
function choiceHead(s: GameState): HTMLElement | null {
  const item = s.zones.stack.find((c) => c.id === s.resolving?.itemId);
  return item ? h('div', { class: 'sheet-head' }, h('h2', {}, item.name)) : null;
}

function optionLabel(s: GameState, opt: string): string {
  if (opt === 'shuffle') return 'Shuffle instead';
  const found = findInstance(s, opt);
  if (found) return found.card.name;
  if (opt in INTERACTIONS) return INTERACTIONS[opt as InteractionId].label;
  return opt;
}

/** A zone's cards in a sheet; tapping one lifts it. */
function zoneSheet(title: string, cards: CardInstance[], tileFor: (c: CardInstance) => HTMLElement): void {
  let close = () => {};
  const tiles = cards.map((c) => {
    const t = tileFor(c);
    t.addEventListener('click', () => close());
    return t;
  });
  close = openSheet(title, cards.length ? h('div', { class: 'fan' }, tiles) : h('p', { class: 'empty' }, 'Empty.'));
}

function searchLibrary(s: GameState, open: (c: CardInstance) => void): void {
  const groups = new Map<string, CardInstance[]>();
  for (const c of s.zones.library) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
  const names = [...groups.keys()].sort((a, b) => a.localeCompare(b));
  let close = () => {};
  const list = h('ul', { class: 'search-list' }, names.map((n) => h('li', {}, h('button', {
    onclick: () => { close(); open(groups.get(n)![0]!); },
  }, `${n} ×${groups.get(n)!.length}`))));
  close = openSheet('Search library', [h('p', { class: 'hint' }, 'Pick a card to move it by hand.'), list]);
}
