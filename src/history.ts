import { reduce, type Action } from './actions';
import type { CardDef } from './cards/types';
import type { GameState } from './state';

/** `actions[i]` is the move that turned `past[i]` into the next state. */
export interface History { initial: GameState; past: GameState[]; present: GameState; actions: Action[] }

export function initHistory(s: GameState): History {
  return { initial: s, past: [], present: s, actions: [] };
}

export function applyAction(h: History, a: Action, extra: readonly CardDef[] = []): History {
  return { initial: h.initial, past: [...h.past, h.present], present: reduce(h.present, a, extra), actions: [...(h.actions ?? []), a] };
}

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  return { initial: h.initial, past: h.past.slice(0, -1), present: prev, actions: (h.actions ?? []).slice(0, h.past.length - 1) };
}

export function resetHistory(h: History): History {
  return { initial: h.initial, past: [], present: h.initial, actions: [] };
}
