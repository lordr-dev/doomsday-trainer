import { findCard, normalizeName } from '../cards/index';
import type { CardDef } from '../cards/types';
import { expandMain, type ParseResult } from '../decklist';
import { emptyMana, type InteractionId, type ManaPool } from '../state';
import type { ScenarioTemplate } from './types';

/** A sandbox spot as the player sets it. Every card comes out of the active list. */
export interface SandboxSetup {
  hand: string[];
  battlefield: { name: string; tapped: boolean }[];
  graveyard: string[];
  life: number;
  storm: number;
  mana: ManaPool;
  passTurn: boolean;
  /** What the opponent holds; empty means nothing ('none' never appears here). */
  interaction: InteractionId[];
}

const isLand = (d: CardDef | undefined) => d?.types.includes('Land') ?? false;
const makesUB = (d: CardDef | undefined) => !!d?.produces?.some((c) => c === 'U' || c === 'B');
const isFetch = (d: CardDef | undefined) => isLand(d) && /Search your library/.test(d?.text ?? '');

export function hasDoomsday(deck: ParseResult): boolean {
  return deck.main.some((e) => normalizeName(e.name) === normalizeName('Doomsday') && e.count > 0);
}

/** Doomsday on the stack, paid for with three tapped lands and one more open; lands that make U or B first, then fetch lands, then any. */
export function blankSetup(deck: ParseResult, extra: readonly CardDef[] = []): SandboxSetup {
  const lands = expandMain(deck).filter((n) => isLand(findCard(n, extra)));
  const rank = (n: string) => { const d = findCard(n, extra); return makesUB(d) ? 0 : isFetch(d) ? 1 : 2; };
  const picked = lands.map((n, i) => ({ n, i })).sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i).slice(0, 4);
  return {
    hand: [], graveyard: [], life: 20, storm: 1, mana: emptyMana(), passTurn: true, interaction: [],
    battlefield: picked.map(({ n }, i) => ({ name: n, tapped: i < 3 })),
  };
}

export function setupFromTemplate(t: ScenarioTemplate): SandboxSetup {
  const mana = emptyMana();
  for (const [c, n] of Object.entries(t.mana ?? {})) mana[c as keyof ManaPool] = n ?? 0;
  return {
    hand: [...t.hand], graveyard: [...t.graveyard],
    battlefield: t.battlefield.map((c) => ({ name: c.name, tapped: c.tapped ?? false })),
    life: t.life, storm: t.storm, mana,
    passTurn: t.passTurn === true || t.step === 'oppEnd',
    interaction: t.interaction.filter((i) => i !== 'none'),
  };
}

export function templateFromSetup(s: SandboxSetup): ScenarioTemplate {
  return {
    id: 'sandbox', title: 'Sandbox', difficulty: 1, tags: ['sandbox'],
    brief: 'Your own spot, dealt from your active list. Nothing here is graded.',
    hand: [...s.hand], battlefield: s.battlefield.map((c) => ({ ...c })), graveyard: [...s.graveyard],
    stack: ['Doomsday'], life: s.life, storm: s.storm, mana: { ...s.mana }, step: 'main',
    passTurn: s.passTurn, interaction: s.interaction.length ? [...s.interaction] : ['none'], references: [],
  };
}

/** The list minus the setup and the Doomsday on the stack: name → copies left (none at zero). */
export function cardsLeft(s: SandboxSetup, deck: ParseResult): Map<string, number> {
  const left = new Map<string, number>();
  for (const e of deck.main) left.set(e.name, (left.get(e.name) ?? 0) + e.count);
  const take = (name: string) => {
    const key = [...left.keys()].find((k) => normalizeName(k) === normalizeName(name));
    if (key === undefined) return;
    const n = left.get(key)! - 1;
    if (n > 0) left.set(key, n); else left.delete(key);
  };
  for (const n of ['Doomsday', ...s.hand, ...s.battlefield.map((c) => c.name), ...s.graveyard]) take(n);
  return left;
}
