# Drill screen as a game board — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the drill screen into a fixed, card-first game board on a phone held upright, as in the approved mockups.

**Architecture:** Restructure `src/ui/drill.ts` and its CSS in place (spec Approach 1). The board is a CSS grid filling `100dvh`. A picked-up card and a choice are overlays inside the board. Cards are the existing `tile()` at sizes set per zone. Engine, coach, drills and the pile builder stay as they are.

**Tech Stack:** TypeScript strict, Vite single-file build, Vitest + jsdom, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-31-drill-board-design.md`

## Global Constraints

- No page scrolling on the drill screen at 390×844 and 360×640: `document.documentElement.scrollHeight <= innerHeight + 1` after lock-in, during a choice and with a card picked up.
- The coach's text stays verbatim in `.banner-text`.
- Keep these hooks: `.banner-text`, `[data-zone="…"] .tile[data-name]`, `.moves` (picked-up card, with its main move as `button.primary`), `.choice` (with `.options` and `Confirm`), `.ask-options`, `.bar` (with `.coach-btn` / `.check-btn`), `.more-menu` (a `<details>`), `.deck .deck-count`, `button[data-label="Pay {1}"]`, `.sheet-inline` on the pile builder.
- Touch targets ≥44px. Real buttons. `aria-label` on icon buttons. Overlays make what's under them `inert`.
- An original look, no Arena assets. Gold `--accent` (#f2b84b) is the "your move" colour; the opponent's colour is red (#d9607a ring, #2a1f24 panel).
- Every listed answer still wins by tapping (`node e2e/answers.mjs`).

## Review Focus

1. A crowded battlefield (Lotus Petals, LED, five lands): the table scrolls inside itself and the page never does. Pinned in Task 1 (e2e, s13 after cracking lands is not enough, so use a state with 8 permanents via the More menu's moves).
2. Six or more cards in hand (after Brainstorm): every cost stays visible in the fan. Pinned in Task 2 (e2e, s03 after Brainstorm resolves).
3. The opponent's spell on top of the stack: the goal panel turns red and its text names their spell. Pinned in Task 1 (unit).
4. A card picked up on a 360×640 screen: the big card, its moves and the gold button all fit on screen. Pinned in Task 3 (e2e).
5. Keyboard and screen-reader users can't reach the table under an overlay. Pinned in Tasks 3 and 4 (unit: `inert`).

---

### Task 1: The board

**Files:** Modify `src/ui/drill.ts`, `src/ui/styles.css`. Test `tests/ui.board.test.ts` (new), `e2e/play.mjs`. Update the tests listed in step 5.

**Interfaces:**
- Produces: board regions with classes `.board-head` (header), `.goal` (banner; `role="status"`, contains `.banner-text` and, when the pile is locked, `.goal-stats` with `[data-stat="library"]` and `[data-stat="devotion"]` values), `.opp`, `.table` (contains `.stack-zone`, `[data-zone="battlefield"]`, `.pile-col` with `.deck`, the Graveyard/Exile buttons and `.stats`), `.hand`, `.bar`. `.goal.opp-event` when the stack's top item has `kind === 'opponent'`.
- `function stepLabel(s: GameState): string` in `drill.ts`: `'Your turn · main phase'` for `step === 'main'`, `'Their turn · end step'` for `'oppEnd'`.

- [ ] **Step 1: Write failing unit tests** in `tests/ui.board.test.ts` (jsdom, same set-up as `tests/ui.known.test.ts`):
  - `the goal panel shows the library and the devotion once the pile is locked`: s07 locked with `['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Ponder']`. Expect `[data-stat="library"]` = `'5'` and `[data-stat="devotion"]` = `'2'`, and `.goal .banner-text` = the coach text.
  - `the header names the step`: after locking, `.board-head` contains `'Your turn · main phase'`. After `Pass the turn`, it contains `'Their turn · end step'`.
  - `More opens from the header`: `.board-head .more-menu` exists, and `.bar .more-menu` does not.
  - `their spell on top turns the goal red`: s04 (Daze) played until Daze is on the stack. `.goal` has class `opp-event`.
- [ ] **Step 2: Run** `npx vitest run tests/ui.board.test.ts`. Expected: FAIL (no `.goal-stats`, `.board-head`).
- [ ] **Step 3: Build the board** in `renderDrill`: the regions above in that order inside `main.drill.board`, `stepLabel` under the title, the More menu `<details class="more-menu">` with summary `⋯` (`aria-label="More"`) in the header, and the bar as Undo (icon, `aria-label="Undo"`) plus the gold button. Remove `has-sheet`, `--sheet-h` and the `scrollBy` code. CSS: `.board { height: 100dvh; display: grid; grid-template-rows: auto auto auto minmax(0, 1fr) auto auto; max-width: 560px; margin: 0 auto; }`. `.table { overflow: auto; }` for a crowded table. `#app` padding goes to 0 on the drill route only.
- [ ] **Step 4: Run** the new tests. Expected: PASS.
- [ ] **Step 5: Update existing tests** to the new places, keeping each test's intent: `.deck .devotion` → `[data-stat="devotion"]` (value `'2'`) in `tests/ui.drill.test.ts:170` and `tests/ui.known.test.ts:41,44`. Anything else the full run shows failing, for a selector the board moved.
- [ ] **Step 6: e2e** in `e2e/play.mjs`, at 390×844 and 360×640: replace the old choice-sheet and tapped-card blocks with `the board fits`: after lock-in in s13, `scrollHeight <= innerHeight + 1`, and `.goal`, `.hand` and `.bar` are inside the viewport. Add `a crowded table scrolls inside`: s13 locked, then 4 more permanents moved to the battlefield through a hand card's More moves → To battlefield. The page still doesn't scroll, and `.table` has `scrollHeight > clientHeight` or everything fits.
- [ ] **Step 7: Run** `npx vitest run`, `npm run build`, `node e2e/play.mjs`, `node e2e/answers.mjs`. Expected: all pass. Commit `ui: the drill screen as a fixed board`.

### Task 2: Cards as cards

**Files:** Modify `src/ui/tile.ts`, `src/ui/styles.css`, `src/ui/drill.ts` (stack lane). Test `tests/ui.board.test.ts`, `e2e/play.mjs`.

**Interfaces:** Consumes Task 1's regions. Produces `.stack-zone .tile.top` on the stack's top item. The hand gets `style="--n: <hand size>"` for the fan's overlap.

- [ ] **Step 1: Failing unit test** `the stack's top item is marked`: with Ponder cast and Daze on it, `.stack-zone .tile.top` has `data-name="Daze"`.
- [ ] **Step 2: Failing e2e** `every cost in the hand shows`: at 390×844 and 360×640, in s13 after lock-in and in s03 after Brainstorm resolves (six cards). For each hand tile with a `.cost`, `document.elementFromPoint` at the cost's centre is inside that same tile.
- [ ] **Step 3: Run both.** Expected: FAIL.
- [ ] **Step 4: Implement.** Costs at the top-left. Hand tiles at 96×134 (`--n` ≤ 4) shrinking to 76×106 at 7+, overlapping by `calc(...)` from `--n`, each turned slightly (−8° to 8° across the fan). Battlefield tiles at 52×72. Stack tiles at 78×108, overlapping, `.top` in front with a gold ring (red when `.opp-item`). Lifted tile: hidden in the hand (it shows big, Task 3).
- [ ] **Step 5: Run** unit, build, `node e2e/play.mjs`, `node e2e/answers.mjs`. Expected: PASS. Commit `ui: cards as cards on the board`.

### Task 3: A picked-up card

**Files:** Modify `src/ui/drill.ts` (`movesSheet`), `src/ui/styles.css`. Test `tests/ui.board.test.ts`, `e2e/play.mjs`.

**Interfaces:** Consumes `cardSheet.ts` `manaCost(cost)`, `typeLine(def)`. Produces `.moves` as an overlay with `.big-card` (art, name, `typeLine`, rules text `def.text`) and `.move-bar` (`Put it back`, plus the main move as `button.primary`). Other main moves and warnings go under the card. "More moves…" and "Card text" stay. The bar is hidden while `.moves` is open.

- [ ] **Step 1: Failing unit tests:**
  - `picking up a card shows it big with its text`: s07 locked, pass turn, start turn, tap Consider. Expect `.moves .big-card` text to contain `Consider`, and `.moves .move-bar button.primary` with `data-label` `'Cast ({U})'`.
  - `Put it back closes it`: then click `Put it back`. Expect no `.moves`.
  - `the table is inert under it`: expect `.table` and `.hand` to have `inert`.
- [ ] **Step 2: Failing e2e** `a picked-up card fits`: at 360×640, tap Ponder in s13. `.big-card` and `.move-bar button.primary` are fully inside the viewport, and the page doesn't scroll.
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement**, keeping the ask flow (`ui.asking`, `.ask-options`) inside `.moves`.
- [ ] **Step 5: Run** unit, build, play, answers. Expected: PASS. Commit `ui: a picked-up card shows big with its moves`.

### Task 4: Choices

**Files:** Modify `src/ui/drill.ts` (`choiceSheet`), `src/ui/styles.css`. Test `tests/ui.board.test.ts`, `e2e/play.mjs`.

**Interfaces:** Card options render as `tile()` with `class` including `option` and `on`, `data-opt`, and `data-label` set to the card name, inside `.choice .options`, with `.order-num` badges. Non-card options stay plain buttons. A yes/no choice is `.choice.choice-bar` in place of the bar; the hand stays visible and not inert. Other choices are `.choice.choice-over` over the table and hand, which become `inert`. `.goal` and `.opp` are never covered.

- [ ] **Step 1: Failing unit tests:**
  - `Ponder's options are cards`: s13 locked, cast Ponder, resolve. Every `.choice .options [data-opt]` that is a card instance has class `tile`.
  - `tapping numbers them`: tap two. Their `.order-num` values are `'1'` and `'2'`.
  - `Pay keeps the hand usable`: s04 to Daze's pay choice. `.choice.choice-bar` exists, and `.hand` is not inert.
- [ ] **Step 2: Failing e2e** `a choice keeps the goal in view`: at 360×640, s13 Ponder choice. `.goal` and every option and `Confirm` are inside the viewport, and the page doesn't scroll.
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** unit, build, play, answers, smoke at 360. Expected: PASS. Commit `ui: choices show their cards`.

### Task 5: Finish

- [ ] Remove CSS no longer used (`.has-sheet`, the sticky banner, the old `.mat` grid rules that the board replaced). Check the pile builder still passes the builder block in `e2e/play.mjs`.
- [ ] Screenshots at 390×844 and 360×640 of the four mockup moments, compared with the mockups.
- [ ] Full run: tsc, vitest, build, `npm run e2e`, smoke at 360. Commit. Push and open a PR. Stop for the owner's merge decision.
