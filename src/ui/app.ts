import type { CardDef } from '../cards/types';
import { parseDecklist, type DeckList, type ParseResult } from '../decklist';
import { initHistory, type History } from '../history';
import { buildFromTemplate } from '../scenarios/build';
import { dealRandomSpot, type SpotOptions } from '../scenarios/random';
import { hasDoomsday, templateFromSetup, type SandboxSetup } from '../scenarios/sandbox';
import { randomSeed } from '../rng';
import type { HiddenReference, ReferenceAnswer, ScenarioTemplate } from '../scenarios/types';
import { createStore, type Store } from '../storage';
import { clear } from './dom';
import { renderDrill } from './drill';
import { renderDrills, resetDrillsState } from './drills';
import { fitNames } from './fitNames';
import { capture, play } from './flip';
import { renderHome } from './home';
import { renderLists, resetListsState } from './lists';
import { renderSandbox, resetSandboxState } from './sandbox';
import { renderSpot, resetSpotState } from './spot';
import { background } from '../cards/background';
import { applyBackground } from './backdrop';

export type Route = 'home' | 'drills' | 'spot' | 'sandbox' | 'lists' | 'drill';
const ROUTES: Route[] = ['home', 'drills', 'spot', 'sandbox', 'lists', 'drill'];

export interface DrillSession {
  kind: 'scenario' | 'spot' | 'sandbox';
  /** Grade/flag key: the scenario id, "spot:<code>", or "sandbox" (never graded). */
  key: string;
  title: string;
  brief: string;
  tags: string[];
  history: History;
  references: ReferenceAnswer[];
  hidden: HiddenReference[];
  code?: string;
  /** A sandbox game's spot, for Play again and Edit the spot. */
  setup?: SandboxSetup;
  /** A pile to fill the builder with, top first (Play again). */
  prefill?: string[];
}

export interface App {
  root: HTMLElement;
  store: Store;
  list: DeckList;
  deck: ParseResult;
  /** The active list's user-written cards. */
  extra: CardDef[];
  drill?: DrillSession;
  go(route: Route): void;
  render(): void;
  setActiveList(id: string): void;
  startScenario(t: ScenarioTemplate): void;
  /** Returns an error message when the list can't make a spot. */
  startSpot(seed: number, opts?: SpotOptions): string | undefined;
  /** Deals a sandbox spot from the active list; returns an error message when it can't. */
  startSandbox(setup: SandboxSetup, pile?: string[]): string | undefined;
}

function routeFromHash(hash: string): Route {
  const r = hash.replace(/^#/, '');
  return (ROUTES as string[]).includes(r) ? (r as Route) : 'home';
}

export function boot(root: HTMLElement, store: Store = createStore()): App {
  applyBackground(document.documentElement, background());
  let rendered: Route | undefined;
  let renderedDrill: DrillSession | undefined;

  const app: App = {
    root, store,
    list: store.lists()[0]!,
    deck: parseDecklist(''),
    extra: [],
    go(route) {
      // A plain hash keeps the back button working; render now, and the hashchange
      // that follows sees the route already drawn.
      if (location.hash !== `#${route}`) location.hash = route;
      app.render();
    },
    render() {
      let route = routeFromHash(location.hash);
      if (route === 'drill' && !app.drill) route = 'home';
      // Fresh each time: the setup is kept only on the way back from its own game.
      if (route === 'sandbox' && rendered !== 'sandbox' && !(rendered === 'drill' && app.drill?.kind === 'sandbox')) resetSandboxState();
      // Scroll to the top only on a new screen (or a new drill), never when the same screen redraws.
      const changed = route !== rendered || (route === 'drill' && app.drill !== renderedDrill);
      rendered = route;
      renderedDrill = app.drill;
      // Cards slide to their new places, but only within one drill.
      const before = route === 'drill' && !changed ? capture(root) : undefined;
      clear(root);
      if (route === 'lists') renderLists(root, app);
      else if (route === 'drills') renderDrills(root, app);
      else if (route === 'spot') renderSpot(root, app);
      else if (route === 'sandbox') renderSandbox(root, app);
      else if (route === 'drill') renderDrill(root, app);
      else renderHome(root, app);
      if (route === 'drill') fitNames(root);
      if (before) play(root, before);
      if (changed) window.scrollTo?.(0, 0);
    },
    setActiveList(id) {
      store.setActiveList(id);
      loadActive();
    },
    startScenario(t) {
      const r = buildFromTemplate(t, app.deck);
      if (!r.ok) return;
      app.drill = {
        kind: 'scenario', key: t.id, title: t.title, brief: t.brief, tags: t.tags,
        history: initHistory(r.state), references: r.references, hidden: r.hidden,
      };
      app.go('drill');
    },
    startSpot(seed, opts) {
      const r = dealRandomSpot(app.deck, seed, opts);
      if (!r.ok) return r.reason;
      app.drill = {
        kind: 'spot', key: `spot:${r.code}`, title: `Random spot ${r.code}`,
        brief: 'Dealt from your active list. Cast Doomsday yourself: move it to the stack and tap your mana, then resolve it.',
        tags: ['random'], history: initHistory(r.state), references: [], hidden: [], code: r.code,
      };
      app.go('drill');
      return undefined;
    },
    startSandbox(setup, pile) {
      if (!hasDoomsday(app.deck)) return 'Your list has no Doomsday.';
      const r = buildFromTemplate(templateFromSetup(setup), app.deck, randomSeed());
      if (!r.ok) return `Your list doesn't have enough of: ${[...new Set(r.missing)].join(', ')}.`;
      app.drill = {
        kind: 'sandbox', key: 'sandbox', title: 'Sandbox',
        brief: 'Your own spot, dealt from your active list. Nothing here is graded.',
        tags: ['sandbox'], history: initHistory(r.state), references: [], hidden: [],
        setup: JSON.parse(JSON.stringify(setup)) as SandboxSetup, prefill: pile ? [...pile] : undefined,
      };
      app.go('drill');
      return undefined;
    },
  };

  function loadActive() {
    const id = store.activeListId();
    app.list = store.lists().find((l) => l.id === id) ?? store.lists()[0]!;
    app.extra = app.list.customCards;
    app.deck = parseDecklist(app.list.text, app.extra);
  }

  resetDrillsState();
  resetSpotState();
  resetSandboxState();
  resetListsState();
  loadActive();
  window.addEventListener('hashchange', () => {
    if (routeFromHash(location.hash) !== rendered) app.render();
  });
  app.render();
  return app;
}
