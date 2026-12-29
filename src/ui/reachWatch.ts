import type { CardDef } from '../cards/types';
import { createSearch, REACH_BUDGET, stateKey, type Reach } from '../engine/reach';
import type { GameState } from '../state';

/** How long one slice of the search may run before giving the page back, in ms. */
const SLICE_MS = 8;

const cache = new Map<string, Reach>();
let cacheFor: readonly CardDef[] | undefined;
let running: { key: string; cancel: () => void } | undefined;

/** Drop every cached answer and stop any running search. */
export function forgetReach(): void {
  running?.cancel();
  running = undefined;
  cache.clear();
}

/** The search only runs once the pile is locked, with no choice waiting and the game still on. */
const eligible = (s: GameState) => !!s.pileLocked && !s.pending && !s.outcome;

/** The finished search's answer for this state, if there is one. */
export function knownReach(s: GameState): Reach | undefined {
  return eligible(s) ? cache.get(stateKey(s)) : undefined;
}

/**
 * Search this state in the background, in short slices between frames. Only
 * 'none' changes the screen, so `onDone` is called only then. A search for
 * another state stops: only the state on screen matters.
 */
export function watchReach(s: GameState, extra: readonly CardDef[], onDone: () => void): void {
  if (cacheFor !== extra) { cache.clear(); cacheFor = extra; }
  if (!eligible(s)) return;
  const key = stateKey(s);
  if (cache.has(key) || running?.key === key) return;
  running?.cancel();
  const search = createSearch(s, extra, REACH_BUDGET);
  let stopped = false;
  const slice = () => {
    if (stopped) return;
    const r = search.run(SLICE_MS);
    if (r === undefined) { setTimeout(slice, 0); return; }
    cache.set(key, r);
    running = undefined;
    if (r === 'none') onDone();
  };
  running = { key, cancel: () => { stopped = true; } };
  setTimeout(slice, 0);
}
