import type { Action } from './actions';
import type { History } from './history';
import { findInstance, type GameState, type Zone } from './state';

const ZONE_NAME: Record<Zone, string> = {
  library: 'the library', graveyard: 'the graveyard', hand: 'your hand', battlefield: 'the battlefield', stack: 'the stack', exile: 'exile',
};

/** The game move by move: each of your moves in a line, then what the game wrote about it, then how it ended. */
export function playByPlay(h: History): string[] {
  // past[0] is the opening state once anything has happened: past[i] is the state actions[i] was played in.
  const states = [...h.past, h.present];
  const lines: string[] = [];
  (h.actions ?? []).forEach((a, i) => {
    const before = states[i]!;
    const after = states[i + 1];
    if (!after) return;
    const line = describe(a, before, after);
    if (line) lines.push(line);
    if (showsMoves(a, before)) lines.push(...cardMoves(before, after));
    lines.push(...after.log.slice(before.log.length));
  });
  const end = h.present.outcome;
  if (end) lines.push(end.result === 'won' ? 'You won.' : `You lost: ${end.reason}`);
  return lines;
}

const nameOf = (s: GameState, id: string) => findInstance(s, id)?.card.name ?? id;
const lifeChange = (before: GameState, after: GameState) => (before.life !== after.life ? ` Life ${before.life} → ${after.life}.` : '');

function describe(a: Action, before: GameState, after: GameState): string | undefined {
  switch (a.type) {
    case 'cast': return `Cast ${nameOf(before, a.id)}${a.force ? ', skipping the rules' : ''}.${lifeChange(before, after)}`;
    case 'activate': {
      const name = nameOf(before, a.id);
      if (a.ability === 'cycle') return `Cycle ${name}.${lifeChange(before, after)}`;
      if (a.ability === 'mana') return `Tap ${name}${a.color ? ` for ${a.color}` : ''}.`;
      if (a.ability === 'sacMana') return `Sacrifice ${name}${a.color ? ` for ${a.color}` : ''}.`;
      return `Crack ${name}.${lifeChange(before, after)}`;
    }
    case 'resolveTop': {
      const top = before.zones.stack[before.zones.stack.length - 1];
      return top ? `${top.name} resolves.` : undefined;
    }
    case 'playLand': return `Play ${nameOf(before, a.id)}.`;
    case 'lockPile': return lockLine(a.pile, before, after);
    case 'choose': {
      const p = before.pending;
      if (p?.kind === 'pile' || (!before.pileLocked && after.pileLocked)) return lockLine(a.picks, before, after);
      if (p?.kind === 'yesno') {
        const yes = a.picks[0] === 'yes';
        // "Pay {1} for X?" reads as a move: "Pay {1} for X." or "Don't pay {1} for X."
        if (/^Pay /.test(p.prompt)) return yes ? p.prompt.replace(/\?$/, '.') : `Don't pay${p.prompt.slice(3).replace(/\?$/, '.')}`;
        return `${p.prompt} ${yes ? 'Yes' : 'No'}.`;
      }
      if (p?.kind === 'name') return `Name ${a.picks.join(', ')}.`;
      // Surveil: keeping is a decision worth a line; cards sent to the graveyard show as moves.
      if (/^Surveil/.test(p?.prompt ?? '')) return a.picks.length ? undefined : 'Surveil: keep it on top.';
      if (cardMoves(before, after).length) return undefined;
      if (!a.picks.length) return 'Keep them as they are.';
      return `Choose ${a.picks.map((id) => nameOf(before, id)).join(', ')}.`;
    }
    case 'draw': {
      const had = new Set(before.zones.hand.map((c) => c.id));
      const drawn = after.zones.hand.filter((c) => !had.has(c.id)).map((c) => c.name);
      return drawn.length ? `Draw ${drawn.join(', ')}.` : 'Draw: the library is empty.';
    }
    case 'move': return `Move ${nameOf(before, a.id)} to ${ZONE_NAME[a.to]}${a.at === 'bottom' ? ' (bottom)' : ''}.`;
    case 'tap': return `${a.tapped ? 'Tap' : 'Untap'} ${nameOf(before, a.id)}.`;
    case 'counter': return `${a.field === 'life' ? 'Life' : 'Storm'} ${before[a.field]} → ${after[a.field]}.`;
    case 'mana': return `Add ${a.color} mana.`;
    case 'emptyMana': return 'Empty the mana pool.';
    // The game writes its own line for these.
    case 'startTurn': case 'passTurn': return undefined;
  }
}

/** Moves whose card movements get their own lines: everything but the ones that say it themselves. */
function showsMoves(a: Action, before: GameState): boolean {
  if (a.type === 'choose') return before.pending?.kind !== 'pile';
  return a.type === 'resolveTop' || a.type === 'cast';
}

/** Cards that changed places, as a player would say it: draws, cards put back, cards sent to the graveyard. */
function cardMoves(before: GameState, after: GameState): string[] {
  const zoneOf = new Map<string, Zone>();
  for (const [z, cards] of Object.entries(before.zones) as [Zone, GameState['zones'][Zone]][]) for (const c of cards) zoneOf.set(c.id, z);
  const arrived = (z: Zone, from: Zone[]) => after.zones[z].filter((c) => from.includes(zoneOf.get(c.id)!)).map((c) => c.name);
  const out: string[] = [];
  const drawn = arrived('hand', ['library']);
  if (drawn.length) out.push(`Draw ${drawn.join(', ')}.`);
  const back = arrived('hand', ['graveyard', 'battlefield', 'exile']);
  if (back.length) out.push(`${back.join(', ')} to your hand.`);
  const putBack = arrived('library', ['hand']);
  if (putBack.length) out.push(`Put back ${putBack.join(', ')}.`);
  const milled = arrived('graveyard', ['library']);
  if (milled.length) out.push(`${milled.join(', ')} to the graveyard.`);
  const discarded = arrived('graveyard', ['hand']);
  if (discarded.length) out.push(`Discard ${discarded.join(', ')}.`);
  return out;
}

function lockLine(ids: readonly string[], before: GameState, after: GameState): string {
  return `Lock in the pile: ${ids.map((id) => nameOf(before, id)).join(', ')}.${lifeChange(before, after)}`;
}
