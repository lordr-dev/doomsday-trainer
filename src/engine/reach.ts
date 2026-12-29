import { canPassTurn, reduce, type Action } from '../actions';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import type { GameState } from '../state';
import { mainMoves } from './coach';
import { landColors } from './cost';
import { hasSubtype, isBlue, isLand } from './play';

/** Whether any legal line of play still wins: 'unknown' when the search ran out of budget. */
export type Reach = 'win' | 'none' | 'unknown';
export const REACH_BUDGET = 20000;

const combos = <T>(xs: readonly T[], k: number): T[][] =>
  k === 0 ? [[]] : xs.flatMap((x, i) => combos(xs.slice(i + 1), k - 1).map((r) => [x, ...r]));
const perms = <T>(xs: readonly T[], k: number): T[][] =>
  k === 0 ? [[]] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)], k - 1).map((r) => [x, ...r]));

/**
 * Every move the player could legally make: the card sheets' moves with each
 * question answered every way, Resolve, Pass the turn, Start my turn, or every
 * answer to a pending choice. Never "Cast anyway" or the manual moves.
 */
export function legalActions(s: GameState, extra: readonly CardDef[] = []): Action[] {
  const p = s.pending;
  if (p) {
    const ordered = p.kind === 'order' || p.kind === 'scry';
    const picks: string[][] = [];
    for (let k = p.min; k <= Math.min(p.max, p.options.length); k++) picks.push(...(ordered ? perms(p.options, k) : combos(p.options, k)));
    return picks.map((ps) => ({ type: 'choose', picks: ps }));
  }
  if (s.outcome) return [];
  const out: Action[] = [];
  if (s.zones.stack.length) out.push({ type: 'resolveTop' });
  if (canPassTurn(s)) out.push({ type: 'passTurn' });
  if (s.pileLocked && s.step === 'oppEnd' && !s.zones.stack.length) out.push({ type: 'startTurn' });
  const lands = s.zones.battlefield.filter((c) => isLand(findCard(c.name, extra)));
  for (const card of [...s.zones.hand, ...s.zones.battlefield, ...s.zones.graveyard]) {
    for (const m of mainMoves(s, card.id, extra)) {
      const a = m.action;
      if (!m.needs) out.push(a);
      else if (m.needs === 'color') {
        for (const color of landColors(card.name, extra).filter((c) => c !== 'C')) out.push({ ...a, color } as Action);
      } else if (m.needs === 'exile') {
        for (const c of s.zones.hand) if (c.id !== card.id && isBlue(findCard(c.name, extra))) out.push({ ...a, exileId: c.id } as Action);
      } else if (a.type === 'cast') {
        for (const l of lands) if (hasSubtype(findCard(l.name, extra), 'Island')) out.push({ ...a, returnId: l.id });
      } else {
        for (const l of lands) out.push({ ...a, sacId: l.id } as Action);
      }
    }
  }
  return out;
}

const names = (cs: readonly { name: string }[]) => cs.map((c) => c.name);

/** Two states that play the same get the same key: card names, not ids; no seed or log. */
export function stateKey(s: GameState): string {
  const z = s.zones;
  const nameOf = (id?: string) => (id ? Object.values(z).flat().find((c) => c.id === id)?.name ?? id : '');
  return JSON.stringify([
    names(z.library), z.stack.map((c) => `${c.name}>${nameOf(c.target)}`),
    names(z.hand).sort(), z.battlefield.map((c) => `${c.name}${c.tapped ? '*' : ''}`).sort(), names(z.graveyard).sort(), names(z.exile).sort(),
    s.mana, s.life, s.storm, s.step, s.pending ?? null, [...s.oppHand].sort(), !!s.canPass, !!s.pileLocked,
  ]);
}

/**
 * True when the action shuffled your library by your own choice (Ponder's shuffle,
 * a fetch land, Personal Tutor, a cast Edge of Autumn) and the order could matter.
 * A shuffle the opponent forces (Surgical Extraction) doesn't count.
 */
export function shuffledByChoice(before: GameState, a: Action, after: GameState): boolean {
  if (after.seed === before.seed) return false;
  if (a.type === 'resolveTop' && before.zones.stack.at(-1)?.kind === 'opponent') return false;
  return new Set(names(after.zones.library)).size > 1;
}

interface Frame { state: GameState; actions: Action[]; next: number }

/** A depth-first search that can pause: each run() handles at least one state, then stops after `ms`. */
export function createSearch(start: GameState, extra: readonly CardDef[] = [], budget = REACH_BUDGET): { run(ms: number): Reach | undefined } {
  const seen = new Set<string>();
  const stack: Frame[] = [];
  let visited = 0;
  let result: Reach | undefined;

  /** Visit a state: true if it is a win; otherwise push it to explore (once). */
  const visit = (s: GameState): boolean => {
    if (s.outcome) return s.outcome.result === 'won';
    const key = stateKey(s);
    if (seen.has(key)) return false;
    seen.add(key);
    visited++;
    stack.push({ state: s, actions: legalActions(s, extra), next: 0 });
    return false;
  };

  if (visit(start)) result = 'win';

  return {
    run(ms: number): Reach | undefined {
      if (result) return result;
      const until = performance.now() + ms;
      do {
        const top = stack[stack.length - 1];
        if (!top) return (result = 'none');
        if (visited > budget) return (result = 'unknown');
        const a = top.actions[top.next++];
        if (!a) { stack.pop(); continue; }
        let child: GameState;
        try { child = reduce(top.state, a, extra); } catch { continue; }
        if (shuffledByChoice(top.state, a, child)) continue;
        if (visit(child)) return (result = 'win');
      } while (performance.now() < until);
      return undefined;
    },
  };
}

/** Run the whole search now: for tests and small states. */
export function canStillWin(s: GameState, extra: readonly CardDef[] = [], budget = REACH_BUDGET): Reach {
  return createSearch(s, extra, budget).run(Infinity)!;
}
