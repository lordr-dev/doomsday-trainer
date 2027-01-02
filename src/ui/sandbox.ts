import { INTERACTIONS, INTERACTION_IDS } from '../interactions';
import { buildFromTemplate } from '../scenarios/build';
import { blankSetup, cardsLeft, hasDoomsday, setupFromTemplate, type SandboxSetup } from '../scenarios/sandbox';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { ScenarioTemplate } from '../scenarios/types';
import { MANA_COLORS, type InteractionId } from '../state';
import type { App } from './app';
import { h, openSheet } from './dom';
import { footer, screenHeader } from './home';
import { jobOf } from './pileBuilder';

type ZoneKey = 'hand' | 'battlefield' | 'graveyard';
const ZONES: { key: ZoneKey; title: string; into: string; outOf: string }[] = [
  { key: 'hand', title: 'Your hand', into: 'your hand', outOf: 'your hand' },
  { key: 'battlefield', title: 'Battlefield', into: 'the battlefield', outOf: 'the battlefield' },
  { key: 'graveyard', title: 'Graveyard', into: 'your graveyard', outOf: 'your graveyard' },
];
/** The pile builder's groups, lands last. */
const GROUPS = ['Wins', 'Draw and cycle', 'Mana', 'Protection', 'Everything else', 'Lands'];

// The setup lives only while you're in the sandbox: app.ts resets it on the way in from anywhere else.
const ui: { setup?: SandboxSetup; from: string; error: string } = { from: '', error: '' };

export function resetSandboxState(): void {
  Object.assign(ui, { setup: undefined, from: '', error: '' });
}

export function renderSandbox(root: HTMLElement, app: App): void {
  const rerender = () => app.render();
  const setup = (ui.setup ??= blankSetup(app.deck, app.extra));
  const canStart = hasDoomsday(app.deck);
  const left = cardsLeft(setup, app.deck);
  const leftCount = [...left.values()].reduce((a, b) => a + b, 0);
  // Doomsday builds the pile from the library and the graveyard, so graveyard cards still count.
  const forPile = leftCount + setup.graveyard.length;
  const drills = [...STARTER_SCENARIOS, ...app.store.customScenarios()].filter((t) => buildFromTemplate(t, app.deck).ok);

  const from = h('select', {
    id: 'sandbox-from', 'aria-label': 'Start from',
    onchange: (e: Event) => {
      ui.from = (e.target as HTMLSelectElement).value;
      const t = drills.find((x) => x.id === ui.from);
      ui.setup = t ? setupFromTemplate(t) : blankSetup(app.deck, app.extra);
      ui.error = '';
      rerender();
    },
  }, h('option', { value: '', selected: ui.from === '' }, 'Blank start'),
  drills.map((t: ScenarioTemplate) => h('option', { value: t.id, selected: ui.from === t.id }, t.title)));

  const zone = (z: (typeof ZONES)[number]) => {
    const cards = z.key === 'battlefield'
      ? setup.battlefield.map((c, i) => h('li', {},
        h('button', {
          class: `sb-card${c.tapped ? ' tapped' : ''}`, 'data-name': c.name, 'aria-pressed': String(c.tapped),
          'aria-label': `${c.name}, ${c.tapped ? 'tapped' : 'untapped'}`, title: 'Tap to tap or untap it',
          onclick: () => { c.tapped = !c.tapped; rerender(); },
        }, c.name, c.tapped ? h('span', { class: 'sb-tapped' }, 'tapped') : null),
        removeBtn(c.name, z.outOf, () => setup.battlefield.splice(i, 1))))
      : setup[z.key].map((name, i) => h('li', {},
        h('span', { class: 'sb-card', 'data-name': name }, name),
        removeBtn(name, z.outOf, () => setup[z.key].splice(i, 1))));
    return h('section', { class: 'sb-zone', 'data-zone': z.key },
      h('div', { class: 'sb-zone-head' },
        h('h2', { class: 'cap-label' }, z.title),
        h('button', { class: 'small', 'aria-label': `Add to ${z.into}`, 'data-label': 'Add', disabled: leftCount === 0, onclick: () => addSheet(app, z.key, z.into) }, '+ Add')),
      cards.length ? h('ul', { class: 'sb-cards' }, cards) : h('p', { class: 'empty' }, 'Empty'),
      z.key === 'battlefield' && cards.length ? h('p', { class: 'hint small' }, 'Tap a card to tap or untap it.') : null);
  };
  const removeBtn = (name: string, outOf: string, take: () => void) => h('button', {
    class: 'sb-remove icon-btn', 'aria-label': `Take ${name} out of ${outOf}`,
    onclick: () => { take(); rerender(); },
  }, '✕');

  const stepper = (field: 'life' | 'storm', label: string, min: number) => h('div', { class: 'sb-step', 'data-field': field },
    h('span', { class: 'label' }, label),
    h('button', { class: 'small', 'aria-label': `${label} minus one`, disabled: setup[field] <= min, onclick: () => { setup[field] = Math.max(min, setup[field] - 1); rerender(); } }, '−'),
    h('span', { class: 'value' }, String(setup[field])),
    h('button', { class: 'small', 'aria-label': `${label} plus one`, onclick: () => { setup[field] += 1; rerender(); } }, '+'));

  const floating = MANA_COLORS.reduce((n, c) => n + setup.mana[c], 0);
  const opp = INTERACTION_IDS.filter((id) => id !== 'none').map((id: InteractionId) => {
    const on = setup.interaction.includes(id);
    return h('button', {
      class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), title: INTERACTIONS[id].text,
      onclick: () => { setup.interaction = on ? setup.interaction.filter((x) => x !== id) : [...setup.interaction, id]; rerender(); },
    }, INTERACTIONS[id].label);
  });

  const start = () => {
    const err = app.startSandbox(setup);
    ui.error = err ?? '';
    if (err) rerender();
  };
  const error = !canStart ? 'Your list has no Doomsday, so there is nothing to test.' : ui.error;

  root.append(
    screenHeader(app, 'Sandbox', `Cards from ${app.list.name}`),
    h('main', { class: 'sandbox' },
      h('section', { class: 'panel sb-panel' },
        h('label', { class: 'label', for: 'sandbox-from' }, 'Start from'), from,
        ZONES.map(zone),
        h('div', { class: 'sb-steps' }, stepper('life', 'Life', 1), stepper('storm', 'Storm', 0)),
        h('p', { class: 'label' }, 'Floating mana'),
        h('div', { class: 'sb-mana' },
          MANA_COLORS.map((c) => h('button', {
            class: `small pip-${c.toLowerCase()}`, 'aria-label': `Add ${c} mana`, 'data-field': `mana-${c}`,
            onclick: () => { setup.mana[c] += 1; rerender(); },
          }, setup.mana[c] ? `${c} ${setup.mana[c]}` : c)),
          h('button', { class: 'small', disabled: floating === 0, onclick: () => { for (const c of MANA_COLORS) setup.mana[c] = 0; rerender(); } }, 'Empty')),
        h('label', { class: 'sb-pass' },
          h('input', { type: 'checkbox', checked: setup.passTurn, onchange: (e: Event) => { setup.passTurn = (e.target as HTMLInputElement).checked; rerender(); } }),
          'You may pass the turn once after Doomsday'),
        h('p', { class: 'label' }, 'Opponent holds'),
        h('div', { class: 'chips sb-opp', role: 'group', 'aria-label': 'Opponent holds' }, opp),
        h('p', { class: 'hint small' }, setup.interaction.length ? 'They hold what you picked.' : 'None picked: they hold nothing.'),
        h('p', { class: 'sb-left' }, `${forPile} cards left for the pile${forPile < 5 ? ': the pile will be all of them' : ''}`),
        error ? h('p', { class: 'error sb-error', role: 'alert' }, error) : null,
        h('button', { class: 'primary big', disabled: !canStart, onclick: start }, 'Start'),
      ),
    ),
    footer(),
  );
}

/** Cards still in the list, grouped as the pile builder groups them. Stays open for several picks. */
function addSheet(app: App, zone: ZoneKey, into: string): void {
  const body = h('div', { class: 'sb-add' });
  const draw = () => {
    const setup = ui.setup!;
    const left = cardsLeft(setup, app.deck);
    const groups = new Map<string, [string, number][]>();
    for (const [name, n] of left) {
      const g = jobOf(name, app.extra);
      groups.set(g, [...(groups.get(g) ?? []), [name, n]]);
    }
    body.replaceChildren(...(left.size ? GROUPS.filter((g) => groups.has(g)).map((g) => h('section', {},
      h('h3', { class: 'cap-label' }, g),
      h('div', { class: 'sb-add-list' }, groups.get(g)!.map(([name, n]) => h('button', {
        'data-name': name, 'aria-label': `${name}, ${n} left`,
        onclick: () => {
          if (zone === 'battlefield') setup.battlefield.push({ name, tapped: false });
          else setup[zone].push(name);
          app.render();
          draw();
        },
      }, name, h('span', { class: 'count' }, `×${n}`)))))) : [h('p', { class: 'empty' }, 'Every card in the list is used.')]));
  };
  draw();
  openSheet(`Add to ${into}`, body);
}
