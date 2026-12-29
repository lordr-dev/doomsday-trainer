import type { CardDef } from '../cards/types';
import { noWinLeft } from '../engine/coach';
import { createSearch, REACH_BUDGET, stateKey, type Reach } from '../engine/reach';
import type { GameState } from '../state';

/** How long one slice of the search may run before giving the page back, in ms: well under the 50 ms that feels stuck. */
const SLICE_MS = 16;

/**
 * Give the page back, then run `fn`. A posted message, not setTimeout: browsers
 * hold a nested setTimeout(0) for at least 4 ms, which wasted a third of each slice.
 */
let channel: { port: MessagePort; queue: (() => void)[] } | undefined;
function yieldThen(fn: () => void): void {
  if (typeof MessageChannel === 'undefined') { setTimeout(fn, 0); return; }
  if (!channel) {
    const ch = new MessageChannel();
    const queue: (() => void)[] = [];
    ch.port1.onmessage = () => queue.shift()?.();
    (ch.port1 as { unref?: () => void }).unref?.(); // in Node, don't keep the process alive
    channel = { port: ch.port2, queue };
  }
  channel.queue.push(fn);
  channel.port.postMessage(0);
}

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
  // With no card that wins left, the coach already says so: no need to search.
  if (!eligible(s) || noWinLeft(s, extra)) return;
  const key = stateKey(s);
  if (cache.has(key) || running?.key === key) return;
  running?.cancel();
  const search = createSearch(s, extra, REACH_BUDGET);
  let stopped = false;
  const slice = () => {
    if (stopped) return;
    const r = search.run(SLICE_MS);
    if (r === undefined) { yieldThen(slice); return; }
    cache.set(key, r);
    running = undefined;
    if (r === 'none') onDone();
  };
  running = { key, cancel: () => { stopped = true; } };
  yieldThen(slice);
}
