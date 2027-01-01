import type { CardDef } from '../cards/types';
import { noWinLeft } from '../engine/coach';
import { knownReach } from './reachWatch';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { GameState } from '../state';
import { GRADES, type Grade } from '../storage';
import type { App, DrillSession } from './app';
import { copyText, h } from './dom';
import { nextDrill } from './home';
import { wikiFor } from './links';
import { flagReport, issueUrl } from './report';
import { resetSandboxState } from './sandbox';

const GRADE_LABEL: Record<Grade, string> = { got: 'Got it', close: 'Close', missed: 'Missed' };

/** The pile you locked in: the library right after Doomsday resolved, or undefined before then. */
export function lockedPile(d: DrillSession): string[] | undefined {
  const states = [d.history.initial, ...d.history.past, d.history.present];
  const at = states.find((x) => x.pileLocked && !states[0]!.pileLocked);
  return at?.zones.library.map((c) => c.name);
}

export interface CheckState { flagging: boolean }

/** Your pile beside each reference answer, the grade and flag, and the way on. */
export function checkView(app: App, d: DrillSession, ui: CheckState, rerender: () => void, back: () => void): HTMLElement {
  if (d.kind === 'sandbox') return sandboxResult(app, d, back);
  const { store } = app;
  const mine = lockedPile(d) ?? [];
  const grade = store.grade(d.key);
  const wiki = wikiFor(d.tags);
  const flag = d.kind === 'scenario' ? store.flag(d.key) : undefined;
  const s = d.history.present;

  let body: (HTMLElement | null)[];
  if (d.kind === 'spot') {
    const host = h('p', {}, 'Spot code ', h('span', { class: 'code' }, d.code ?? ''), ' ');
    host.append(h('button', { class: 'small', onclick: () => copyText(d.code ?? '', host) }, 'Copy'));
    body = [
      h('h3', {}, 'Your pile'), h('ol', { class: 'ref-pile' }, mine.map((n) => h('li', {}, n))),
      h('p', {}, 'No reference answer for random spots. Check it yourself.'), host,
    ];
  } else if (wonWithOtherPile(d, mine)) {
    // A fair win with a pile no answer lists: yours works too, so no card-by-card marks.
    body = [
      flag ? h('div', { class: 'flag-warning', role: 'note' }, h('strong', {}, 'You flagged this answer as wrong.'), flag.note ? ` ${flag.note}` : '') : null,
      h('h3', {}, 'Your pile'), h('ol', { class: 'ref-pile your-pile' }, mine.map((n) => h('li', {}, n))),
      ...d.references.map((r, i) => h('article', { class: 'reference' },
        h('h3', {}, d.references.length > 1 ? `Another answer (${i + 1})` : 'Another answer'),
        h('ol', { class: 'ref-pile' }, r.pile.map((name) => h('li', {}, name))),
        h('p', {}, r.why),
        h('details', { class: 'ref-line' }, h('summary', {}, 'The line'), h('ol', {}, r.line.map((l) => h('li', {}, l.replace(/^\d+\.\s*/, '')))))),
      ),
    ];
  } else {
    body = [
      flag ? h('div', { class: 'flag-warning', role: 'note' }, h('strong', {}, 'You flagged this answer as wrong.'), flag.note ? ` ${flag.note}` : '') : null,
      // The answer your pile matches comes first; each keeps its number.
      ...d.references.map((r, i) => [r, i] as const).sort(([a], [b]) => Number(samePile(b.pile, mine)) - Number(samePile(a.pile, mine))).map(([r, i]) => h('article', { class: 'reference' },
        h('h3', {}, d.references.length > 1 ? `Answer ${i + 1}` : 'Answer'),
        h('div', { class: 'compare-head' }, h('span', {}, 'Your pile'), h('span', {}), h('span', {}, 'This answer')),
        h('ol', { class: 'compare' }, r.pile.map((name, k) => {
          const same = mine[k] === name;
          return h('li', { class: `ref-row${same ? ' match' : ''}` },
            h('span', { class: 'yours' }, mine[k] ?? '—'),
            h('span', { class: 'mark', 'aria-label': same ? 'matches' : 'differs' }, same ? '✓' : '≠'),
            h('span', { class: 'theirs' }, name));
        })),
        h('p', {}, r.why),
        h('details', { class: 'ref-line' }, h('summary', {}, 'The line'), h('ol', {}, r.line.map((l) => h('li', {}, l.replace(/^\d+\.\s*/, '')))))),
      ),
      ...d.hidden.map((x) => h('p', { class: 'needs' }, `Another answer needs ${x.missing.join(', ')} (not in this list).`)),
      d.references.length === 0 ? h('p', { class: 'empty' }, 'Every reference answer needs cards your list doesn\'t have.') : null,
    ];
  }

  const flagArea = d.kind !== 'scenario' ? null : ui.flagging
    ? (() => {
        const note = h('textarea', { class: 'flag-note', rows: 3, 'aria-label': 'What looks wrong?', placeholder: 'What looks wrong? (optional)' }) as HTMLTextAreaElement;
        note.value = flag?.note ?? '';
        return h('div', { class: 'flag-form' }, note, h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: () => { store.setFlag(d.key, note.value.trim()); ui.flagging = false; rerender(); } }, 'Save flag'),
          h('button', { onclick: () => { ui.flagging = false; rerender(); } }, 'Cancel')));
      })()
    : h('div', { class: 'row' },
        h('button', { onclick: () => { ui.flagging = true; rerender(); } }, flag ? 'Edit flag' : 'Flag as wrong'),
        flag ? h('button', { onclick: () => { store.clearFlag(d.key); rerender(); } }, 'Clear flag') : null);

  // A flag stays in this browser: offer to send it to the author.
  const report = flag && !ui.flagging ? flagReport(d, flag.note, lockedPile(d), d.references, app.list.name) : undefined;
  const reportArea = report
    ? (() => {
        const host = h('div', { class: 'report' },
          h('p', { class: 'hint small' }, 'Flags stay in this browser. Send this one to the author:'));
        host.append(h('div', { class: 'row' },
          h('a', { class: 'button', href: issueUrl(report), target: '_blank', rel: 'noopener' }, 'Report on GitHub'),
          h('button', { onclick: () => copyText(`${report.title}\n\n${report.body}`, host) }, 'Copy report')));
        return host;
      })()
    : null;

  const others = STARTER_SCENARIOS.filter((t) => t.id !== d.key);
  const next = d.kind === 'scenario' && others.length ? nextDrill(store, others) : undefined;

  return h('section', { class: 'panel check answers' },
    h('div', { class: 'row' }, h('button', { class: 'small', onclick: back }, '← Back to the table')),
    h('h2', {}, d.kind === 'scenario' && wonWithOtherPile(d, mine) ? 'You won with a different pile' : heading(s, app.extra)),
    s.overrides?.length ? h('div', { class: 'overrides', role: 'note' },
      h('p', {}, 'You used tools that skip the rules:'), h('ul', {}, s.overrides.map((l) => h('li', {}, l)))) : null,
    body,
    h('p', { class: 'hint small' }, 'Theory: ', h('a', { href: wiki.href, target: '_blank', rel: 'noopener' }, `${wiki.label} on the Doomsday Wiki`)),
    h('h3', {}, 'How did you do?'),
    h('div', { class: 'row grades' }, GRADES.map((g) => h('button', {
      'aria-pressed': String(grade?.grade === g),
      onclick: () => { store.setGrade(d.key, g); rerender(); },
    }, GRADE_LABEL[g]))),
    flagArea,
    reportArea,
    next ? h('button', { class: 'primary big next', onclick: () => app.startScenario(next) }, 'Next drill →') : null,
  );
}

/** A sandbox game's end: how it went, your pile and what happened. Never graded. */
function sandboxResult(app: App, d: DrillSession, back: () => void): HTMLElement {
  const s = d.history.present;
  const mine = lockedPile(d) ?? [];
  const title = heading(s, app.extra);
  return h('section', { class: 'panel check sandbox-result' },
    h('div', { class: 'row' }, h('button', { class: 'small', onclick: back }, '← Back to the table')),
    h('h2', {}, title === 'Check your pile' ? 'Still playing' : title),
    s.overrides?.length ? h('div', { class: 'overrides', role: 'note' },
      h('p', {}, 'You used tools that skip the rules:'), h('ul', {}, s.overrides.map((l) => h('li', {}, l)))) : null,
    h('h3', {}, 'Your pile'),
    mine.length ? h('ol', { class: 'ref-pile your-pile' }, mine.map((n) => h('li', {}, n))) : h('p', { class: 'empty' }, 'Not locked in yet.'),
    s.log.length ? h('details', { class: 'log' }, h('summary', {}, 'What happened'), h('ol', {}, s.log.map((l) => h('li', {}, l)))) : null,
    h('div', { class: 'row sandbox-next' },
      h('button', { class: 'primary', onclick: () => app.startSandbox(d.setup!, mine.length ? mine : undefined) }, 'Play again'),
      h('button', { onclick: () => app.go('sandbox') }, 'Edit the spot'),
      h('button', { onclick: () => { resetSandboxState(); app.go('sandbox'); } }, 'New sandbox')),
  );
}

/** Won by the rules with a pile that matches none of the listed answers. */
function wonWithOtherPile(d: DrillSession, mine: string[]): boolean {
  const s = d.history.present;
  if (s.outcome?.result !== 'won' || s.overrides?.length || !mine.length) return false;
  return !d.references.some((r) => samePile(r.pile, mine));
}

const samePile = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((n, k) => n === b[k]);

/** How the game went, first case that applies. */
function heading(s: GameState, extra: readonly CardDef[]): string {
  if (s.outcome?.result === 'lost') return `You lost: ${s.outcome.reason}`;
  if (s.outcome?.result === 'won') return s.overrides?.length ? 'Won, but not by the rules' : 'You won';
  if (noWinLeft(s, extra) || knownReach(s) === 'none') return "You can't win from here";
  return 'Check your pile';
}
