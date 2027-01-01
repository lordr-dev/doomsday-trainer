// Runs in the page, on the drill screen: what a player on this phone would trip over right now.
// - The page scrolls, or the header, goal, bar or an overlay's buttons are off the screen.
// - A button you can reach is under 44px tall (pile picks and the closed More menu aside), or its text is cut.
//   A button past the side counts too, except a pool tab: that row scrolls sideways (but must not itself run off).
// - With no overlay open, a card on the stack is covered where its name is.
// - The picked-up card's rules text doesn't fit its box.
// - A choice's card or button is cut off at the edge of the choice.
// - A card name in the pile builder has a word split across lines.
export function boardProblems() {
  const W = innerWidth;
  const H = innerHeight;
  const out = [];
  const reachable = (el) => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && !el.closest('[inert]') && !el.closest('details:not([open]) > :not(summary)');
  };
  const root = document.documentElement;
  if (root.scrollHeight > H + 1) out.push(`page scrolls down (${root.scrollHeight} > ${H})`);
  if (root.scrollWidth > W + 1) out.push(`page scrolls sideways (${root.scrollWidth} > ${W})`);
  for (const sel of ['.board-head', '.goal', '.bar', '.choice-bar', '.choice-over .row', '.move-bar', '.big-card']) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const b = el.getBoundingClientRect();
    if (b.top < -1 || b.left < -1 || b.bottom > H + 1 || b.right > W + 1) out.push(`${sel} is off the screen`);
  }
  for (const b of document.querySelectorAll('.board button:not(.tile), .pile-sheet button')) {
    if (!reachable(b)) continue;
    const r = b.getBoundingClientRect();
    const name = (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 30);
    if (r.height < 43.5 && !b.closest('.pool')) out.push(`button "${name}" is ${Math.round(r.height)}px tall`);
    // The pool's tabs are a row that scrolls sideways: a tab past the edge is reached by scrolling it.
    if ((r.right > W + 1 || r.left < -1) && !b.closest('.pool-tabs')) out.push(`button "${name}" runs off the side`);
  }
  const tabs = document.querySelector('.pool-tabs');
  if (tabs) {
    const r = tabs.getBoundingClientRect();
    if (r.left < -1 || r.right > W + 1) out.push('the pool tabs run off the side');
    if (tabs.scrollWidth > tabs.clientWidth + 1 && getComputedStyle(tabs).overflowX !== 'auto') out.push('the pool tabs are cut off and do not scroll');
  }
  if (!document.querySelector('.board.has-pile, .sheet-inline')) {
    for (const t of document.querySelectorAll('.stack-zone .tile')) {
      const b = t.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + 6, b.bottom - 8);
      if (!hit || !t.contains(hit)) out.push(`stack: ${t.dataset.name} is covered`);
    }
  }
  for (const c of document.querySelectorAll('.big-card .card-text')) {
    if (c.scrollHeight > c.clientHeight + 2) out.push(`${c.closest('.big-card').querySelector('h2')?.textContent}: rules text cut (${c.clientHeight} of ${c.scrollHeight}px)`);
  }
  for (const box of document.querySelectorAll('.choice .options')) {
    const r = box.getBoundingClientRect();
    for (const o of box.children) {
      const b = o.getBoundingClientRect();
      if (b.top < r.top - 1 || b.bottom > r.bottom + 1) out.push(`choice: ${o.dataset.label ?? o.textContent.trim()} is cut off`);
    }
  }
  for (const n of document.querySelectorAll('.pool .pick-name')) {
    const text = n.firstChild;
    if (!text || text.nodeType !== Node.TEXT_NODE) continue;
    for (const m of text.textContent.matchAll(/\S+/g)) {
      const r = document.createRange();
      r.setStart(text, m.index);
      r.setEnd(text, m.index + m[0].length);
      const tops = new Set([...r.getClientRects()].map((b) => Math.round(b.top)));
      if (tops.size > 1) out.push(`pile builder: "${m[0]}" split across lines in ${text.textContent}`);
    }
  }
  return out;
}
