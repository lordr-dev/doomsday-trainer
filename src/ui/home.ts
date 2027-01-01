import { buildFromTemplate } from '../scenarios/build';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { ScenarioTemplate } from '../scenarios/types';
import type { Store } from '../storage';
import type { App } from './app';
import { h } from './dom';
import { WIKI_LINKS } from './links';
import { artFor } from '../cards/art';
import { background } from '../cards/background';
import { INTERACTIONS } from '../interactions';
import { BACK, LIST, SHUFFLE, icon } from './icons';

/** The first drill with no grade, then the first marked missed, else the first drill. */
export function nextDrill(store: Store, scenarios: readonly ScenarioTemplate[]): ScenarioTemplate {
  return scenarios.find((t) => !store.grade(t.id))
    ?? scenarios.find((t) => store.grade(t.id)?.grade === 'missed')
    ?? scenarios[0]!;
}

const LEVEL = ['', 'Easy', 'Medium', 'Hard'] as const;
export const levelOf = (t: ScenarioTemplate): string => LEVEL[t.difficulty];

/** Three dots, the first `n` lit: how hard a drill is. */
export function difficultyDots(n: number): HTMLElement {
  return h('span', { class: 'dots', role: 'img', 'aria-label': `Difficulty ${n} of 3` },
    [1, 2, 3].map((i) => h('span', { class: i <= n ? 'dot on' : 'dot' })));
}

/** The cards a drill starts with, as small art, and what the opponent holds, so you can see the spot before you open it. */
function spotCards(t: ScenarioTemplate): HTMLElement {
  const mini = (name: string, tapped = false) => {
    const art = artFor(name);
    const label = `${name}${tapped ? ', tapped' : ''}`;
    return h('span', { class: `mini${tapped ? ' tapped' : ''}`, title: label }, art ? h('img', { src: art.art, alt: label }) : label);
  };
  const row = (label: string, cards: HTMLElement[]) => h('div', {}, h('dt', {}, label), h('dd', {}, cards.length ? cards : 'Empty'));
  const opp = t.interaction.filter((i) => i !== 'none').map((i) => INTERACTIONS[i].label);
  return h('div', { class: 'spot-preview' },
    h('dl', { class: 'spot-cards' },
      row('In play', t.battlefield.map((c) => mini(c.name, c.tapped))),
      row('Hand', t.hand.map((n) => mini(n)))),
    h('div', { class: 'they-hold' }, h('span', { class: 'cap-label' }, 'They hold'),
      h('span', { class: opp.length ? 'opp-chip' : 'opp-chip none' }, opp.length ? opp.join(', ') : 'Nothing')));
}

const STEPS: [string, string][] = [
  ['Build', 'Resolve Doomsday and pick five cards, top first.'],
  ['Play', 'Draw, cast and answer what they do.'],
  ['Check', 'Compare with the reference piles.'],
];

export function renderHome(root: HTMLElement, app: App): void {
  const { store } = app;
  const available = STARTER_SCENARIOS.filter((t) => buildFromTemplate(t, app.deck).ok);
  const next = available.length ? nextDrill(store, available) : undefined;
  const done = STARTER_SCENARIOS.filter((t) => store.grade(t.id)).length;
  const retry = STARTER_SCENARIOS.filter((t) => store.grade(t.id)?.grade === 'missed').length;

  const nextCard = next
    ? h('section', { class: 'panel next-drill' },
      h('div', { class: 'next-top' }, h('p', { class: 'cap-label gold' }, 'Next drill'), difficultyDots(next.difficulty)),
      h('h2', {}, next.title),
      h('p', { class: 'brief' }, next.brief),
      spotCards(next),
      h('button', { class: 'primary big', onclick: () => app.startScenario(next) }, 'Start'))
    : h('section', { class: 'panel next-drill' },
      h('p', {}, 'None of the drills can be dealt from this list. Try a random spot, or change the deck.'));

  root.append(
    h('header', { class: 'top home-top' }, h('h1', {}, 'Doomsday Trainer'), h('p', { class: 'lede' }, 'Build the five-card pile. Play it out. Check it.')),
    h('main', { class: 'home' },
      nextCard,
      h('div', { class: 'home-side' },
        h('div', {},
          h('p', { class: 'progress-line' }, h('span', { class: 'progress' }, `${done} of ${STARTER_SCENARIOS.length} done`),
            retry ? h('span', { class: 'retry' }, `${retry} to retry`) : null),
          h('div', { class: 'bar-15', 'aria-hidden': 'true' }, STARTER_SCENARIOS.map((t) => h('span', { class: store.grade(t.id)?.grade ?? '' })))),
        h('div', { class: 'home-links' },
          h('button', { onclick: () => app.go('drills') }, icon(LIST), 'All drills'),
          h('button', { onclick: () => app.go('spot') }, icon(SHUFFLE), 'Random spot'),
        ),
        h('section', { class: 'deck-card sandbox-card', 'aria-label': 'Sandbox' },
          h('div', {}, h('p', { class: 'cap-label' }, 'Sandbox'), h('strong', {}, 'Set up any spot and test a pile')),
          h('button', { onclick: () => app.go('sandbox') }, 'Open')),
        h('section', { class: 'deck-card', 'aria-label': 'Deck' },
          h('div', {}, h('p', { class: 'cap-label' }, 'Deck'), h('strong', {}, app.list.name)),
          h('button', { onclick: () => app.go('lists') }, 'Change')),
        h('section', { class: 'how', 'aria-labelledby': 'how-title' },
          h('h2', { id: 'how-title', class: 'cap-label' }, 'How a drill works'),
          h('ol', { class: 'how-steps' }, STEPS.map(([name, text], i) =>
            h('li', {}, h('span', { class: 'step-num', 'aria-hidden': 'true' }, String(i + 1)), h('strong', {}, name), h('span', {}, text))))),
      ),
    ),
    footer(),
  );
}

/** A screen's top bar: a way home and the screen's title. */
export function screenHeader(app: App, title: string, sub?: string): HTMLElement {
  return h('header', { class: 'top screen-top' },
    h('button', { class: 'icon-btn home-btn', 'aria-label': 'Home', 'data-label': 'Home', onclick: () => app.go('home') }, icon(BACK)),
    h('div', { class: 'screen-title' }, h('h1', {}, title), sub ? h('p', { class: 'sub' }, sub) : null));
}

export function footer(): HTMLElement {
  const bg = background();
  return h('footer', { class: 'foot' },
    h('p', {}, 'Learn the ideas behind the piles on the Doomsday Wiki: ',
      WIKI_LINKS.map((l, i) => [i ? ' · ' : '', h('a', { href: l.href, target: '_blank', rel: 'noopener' }, l.label)])),
    h('p', { class: 'small' }, 'Drills and explanations here are original. Card text is hand-checked against Oracle wording and may lag new errata.'),
    h('p', { class: 'small' }, 'Card images and art from Scryfall. Doomsday Trainer is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.'),
    bg ? h('p', { class: 'small' }, `Background: Doomsday by ${bg.artist} (${bg.set}).`) : null,
  );
}
