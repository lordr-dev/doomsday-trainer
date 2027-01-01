import { buildFromTemplate, validateTemplate } from '../scenarios/build';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { ScenarioTemplate } from '../scenarios/types';
import type { Grade } from '../storage';
import type { App } from './app';
import { copyText, h } from './dom';
import { difficultyDots, footer, levelOf, nextDrill, screenHeader } from './home';
import { ALERT, CHECK, FLAG, PLAY, TILDE, icon } from './icons';
import { INTERACTION_TAGS } from './links';

type Filter = 'all' | 'missed' | 'flagged';
const GRADE_LABEL: Record<Grade, string> = { got: 'Got it', close: 'Close', missed: 'Missed' };

const MARK: Record<Grade, string> = { got: CHECK, close: TILDE, missed: ALERT };

const ui = { filter: 'all' as Filter, importText: '' };

export function resetDrillsState(): void {
  Object.assign(ui, { filter: 'all', importText: '' });
}

const GROUPS: { name: string; test: (tags: readonly string[]) => boolean }[] = [
  { name: 'Basics', test: (t) => t.includes('basics') || (t.includes('pass the turn') && !t.some((x) => INTERACTION_TAGS.includes(x))) },
  { name: 'Brainstorm and Flow State', test: (t) => t.includes('brainstorm') || t.includes('flow state') },
  { name: 'Mana and life', test: (t) => ['life', 'lotus petal', 'LED'].some((x) => t.includes(x)) },
  { name: 'Against interaction', test: (t) => t.some((x) => INTERACTION_TAGS.includes(x)) },
];

/**
 * Which group a drill is listed under: "Against interaction" if it has any, whatever else it
 * teaches; otherwise the first group that matches, else "Your drills".
 */
export function groupOf(t: ScenarioTemplate): string {
  const against = GROUPS.find((g) => g.name === 'Against interaction')!;
  if (against.test(t.tags)) return against.name;
  return GROUPS.find((g) => g.test(t.tags))?.name ?? 'Your drills';
}

export function renderDrills(root: HTMLElement, app: App): void {
  const { store } = app;
  const rerender = () => app.render();
  const all: { t: ScenarioTemplate; custom: boolean }[] = [
    ...STARTER_SCENARIOS.map((t) => ({ t, custom: false })),
    ...store.customScenarios().map((t) => ({ t, custom: true })),
  ];
  const count = (f: Filter) => all.filter(({ t }) =>
    f === 'all' ? true : f === 'missed' ? store.grade(t.id)?.grade === 'missed' : Boolean(store.flag(t.id))).length;
  const visible = all.filter(({ t }) =>
    ui.filter === 'all' ? true : ui.filter === 'missed' ? store.grade(t.id)?.grade === 'missed' : Boolean(store.flag(t.id)));
  const label = { all: 'All', missed: 'Missed', flagged: 'Flagged' } as const;
  const filterChips = (['all', 'missed', 'flagged'] as Filter[]).map((f) =>
    h('button', { class: `chip${ui.filter === f ? ' on' : ''}`, 'data-label': label[f], 'aria-pressed': String(ui.filter === f), onclick: () => { ui.filter = f; rerender(); } },
      label[f], h('span', { class: 'chip-count' }, String(count(f)))));

  const available = STARTER_SCENARIOS.filter((t) => buildFromTemplate(t, app.deck).ok);
  const upNext = available.length ? nextDrill(store, available).id : undefined;
  const names = [...GROUPS.map((g) => g.name), 'Your drills'];
  const groups = names.map((name) => {
    const inGroup = visible.filter(({ t }) => groupOf(t) === name);
    const rows = inGroup.map(({ t, custom }) => scenarioRow(app, t, custom, t.id === upNext));
    const doneHere = inGroup.filter(({ t }) => store.grade(t.id)).length;
    return rows.length ? h('section', { class: 'drill-group' },
      h('div', { class: 'group-head' }, h('h2', {}, name), h('span', { class: 'group-count' }, `${doneHere} of ${inGroup.length}`)),
      h('ol', { class: 'scenario-list' }, rows)) : null;
  }).filter(Boolean);
  const done = STARTER_SCENARIOS.filter((t) => store.grade(t.id)).length;

  root.append(
    screenHeader(app, 'All drills', `${done} of ${STARTER_SCENARIOS.length} done`),
    h('main', { class: 'drills' },
      h('div', { class: 'chips filters', role: 'group', 'aria-label': 'Filter drills' }, filterChips),
      groups.length ? h('div', { class: 'drill-groups' }, groups) : h('p', { class: 'empty' }, ui.filter === 'missed' ? 'Nothing marked missed yet.' : 'No flagged drills.'),
      importPanel(app),
    ),
    footer(),
  );
}

function importPanel(app: App): HTMLElement {
  const importArea = h('textarea', { class: 'import', rows: 5, 'aria-label': 'Scenario JSON', placeholder: '{ "id": "my-spot", "title": … }',
    oninput: (e: Event) => { ui.importText = (e.target as HTMLTextAreaElement).value; } }) as HTMLTextAreaElement;
  importArea.value = ui.importText;
  const importErrors = h('ul', { class: 'import-errors' });
  const panel = h('details', { class: 'panel more' },
    h('summary', {}, 'More: import a drill'),
    h('p', { class: 'hint' }, 'Paste a drill someone shared, or one you wrote. "Copy as JSON" under any drill\'s More gives you a template to start from.'),
    importArea,
    h('button', {
      onclick: () => {
        let parsed: unknown;
        try { parsed = JSON.parse(importArea.value); } catch { show(['That isn\'t valid JSON.']); return; }
        const v = validateTemplate(parsed, app.extra);
        if (!v.ok) { show(v.errors); return; }
        if (STARTER_SCENARIOS.some((s) => s.id === v.template.id)) { show([`id: "${v.template.id}" is used by a starter drill`]); return; }
        app.store.saveCustomScenario(v.template);
        ui.importText = '';
        app.render();
      },
    }, 'Import'),
    importErrors,
  );
  function show(errors: string[]) {
    panel.setAttribute('open', '');
    importErrors.replaceChildren(...errors.map((e) => h('li', {}, e)));
  }
  return panel;
}

function scenarioRow(app: App, t: ScenarioTemplate, isCustom: boolean, upNext: boolean): HTMLElement {
  const built = buildFromTemplate(t, app.deck);
  const grade = app.store.grade(t.id);
  const flag = app.store.flag(t.id);
  const needs = built.ok ? '' : summarize(built.missing);
  // Tags, Copy as JSON and Remove: rarely needed, so behind a ⋯ on the drill's own line.
  const actions = h('div', { class: 'row-actions', hidden: true });
  const more = h('button', { class: 'row-more', 'aria-label': `More for ${t.title}`, 'aria-expanded': 'false',
    onclick: () => {
      actions.hidden = !actions.hidden;
      more.setAttribute('aria-expanded', String(!actions.hidden));
    } }, '⋯');
  // One badge says where you stand: your grade, else a flag, else whether it's next.
  const badge = grade ? icon(MARK[grade.grade]) : flag ? icon(FLAG) : upNext ? icon(PLAY) : null;
  const state = grade?.grade ?? (flag ? 'flagged' : upNext ? 'next' : '');
  const sub = [levelOf(t), grade ? GRADE_LABEL[grade.grade] : null, flag ? 'Flagged' : null, upNext && !grade ? 'Up next' : null].filter(Boolean).join(' · ');
  const host = h('li', { class: `scenario-row${built.ok ? '' : ' unavailable'}${upNext ? ' up-next' : ''}`, 'data-scenario': t.id },
    h('button', { class: 'open', disabled: !built.ok, title: flag?.note || null, onclick: () => app.startScenario(t) },
      h('span', { class: `state ${state}`, 'aria-hidden': 'true' }, badge),
      h('span', { class: 'row-text' }, h('span', { class: 'title' }, t.title), h('span', { class: 'row-sub' }, sub)),
      difficultyDots(t.difficulty),
    ),
    more,
    h('div', { class: 'meta' },
      built.ok && built.hidden.length ? h('span', { class: 'hint small' }, `${built.hidden.length} answer${built.hidden.length > 1 ? 's' : ''} need cards you don't run`) : null,
      needs ? h('span', { class: 'needs' }, `Needs ${needs} (not in this list)`) : null,
    ),
    actions,
  );
  actions.append(
    ...t.tags.map((tag) => h('span', { class: 'tag' }, tag)),
    h('button', { class: 'small copy-json', onclick: () => copyText(JSON.stringify(t, null, 2), host) }, 'Copy as JSON'),
    ...(isCustom ? [h('button', { class: 'small', onclick: () => { app.store.deleteCustomScenario(t.id); app.render(); } }, 'Remove')] : []),
  );
  return host;
}

/** ["Lotus Petal", "Lotus Petal", "Island"] → "2 Lotus Petal, 1 Island". */
function summarize(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, c]) => `${c} ${n}`).join(', ');
}
