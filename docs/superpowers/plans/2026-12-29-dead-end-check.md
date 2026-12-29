# Dead-end check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tell the player "You can't win from here" as soon as no legal line of play wins, including right after lock-in, without ever saying it while a win exists or slowing a tap.

**Architecture:** A pure, resumable depth-first search over legal moves in `src/engine/reach.ts`. A small UI scheduler in `src/ui/reachWatch.ts` runs it in 8 ms slices after each render and caches results by state key. `coach()` takes the cached result as a new optional argument, and the Check screen reads the same cache.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-29-dead-end-check-design.md`

## Global Constraints
- Message, exact: `You can't win from here: no line of play wins. Undo to try another way.`
- Check screen heading for this case, exact: `You can't win from here`.
- Budget: at most 20,000 states, then `'unknown'`. `'unknown'`, `'win'` and a running search change nothing on screen.
- Moves searched: `mainMoves` with every `needs` filled in, Resolve, Pass the turn (`canPassTurn`), Start my turn (pile locked, step `oppEnd`, empty stack), and every answer to a pending choice. Never `anywayMoves`, never manual moves.
- Runs when the pile is locked, nothing is pending and there is no outcome. It starts right after lock-in.
- Today's `noWinLeft` stays the first, instant check.

## Review Focus
1. **A false "can't win" on a winnable line.** Pinned by Task 1's tests: every state along every reference line of all 15 drills is `'win'`.
2. **A stale result shown on a newer state** (Undo, or a quick tap while a search runs). Pinned by Task 3's Undo test: results are cached per state key, and the banner reads the current state's key only.
3. **A forced shuffle treated as a choice** (Surgical Extraction in s11). Pinned by Task 1's `shuffledByChoice` test and by s11 being `'win'`.
4. **Background searches changing banners that existing tests expect** after a wrong move. Pinned by the full suite and `npm run e2e`. Any such test gets its expectation changed only if the state really is a dead end (checked with `canStillWin`), and the change is recorded as a ruling.
5. **A slow phone.** Pinned by Task 3: work happens only in `setTimeout` slices of about 8 ms, never inside `act`.

---

### Task 1: The search

**Files:**
- Create: `src/engine/reach.ts`
- Test: `tests/engine.reach.test.ts`

**Interfaces:**
- Produces:
  - `export type Reach = 'win' | 'none' | 'unknown'`
  - `export const REACH_BUDGET = 20000`
  - `export function legalActions(s: GameState, extra?: readonly CardDef[]): Action[]`
  - `export function stateKey(s: GameState): string`: zones by card name (library and stack in order, with each stack item's target name; hand, battlefield and graveyard sorted, battlefield with tapped flags), mana, life, storm, step, pending, oppHand, canPass. Not ids, not seed, not log.
  - `export function shuffledByChoice(before: GameState, a: Action, after: GameState): boolean`: true when `after.seed !== before.seed`, the action wasn't Resolve with an opponent item on top, and `after`'s library holds 2 or more distinct names.
  - `export function createSearch(s: GameState, extra?: readonly CardDef[], budget?: number): { run(ms: number): Reach | undefined }`: iterative DFS with an explicit stack, so it can pause. Each `run` handles at least one state, then stops once `ms` have passed. It returns `undefined` while unfinished. A child is skipped when `reduce` throws or `shuffledByChoice` is true. A state with `outcome.result === 'won'` is a win. Seen keys are skipped.
  - `export function canStillWin(s: GameState, extra?: readonly CardDef[], budget?: number): Reach`, which is `createSearch(...).run(Infinity)`.

- [ ] **Step 1: Write the failing tests** in `tests/engine.reach.test.ts`, using `playLine` and `deckFor` from `tests/lines.ts`:
  - `every starter drill can still win right after locking in each answer pile`: for every scenario and reference, `canStillWin(playLine(t, [ref.play[0]], deckFor(t, ref.pile)))` is `'win'`.
  - `never a false "can't win" along any answer line`: for every prefix of every reference line whose state has no pending choice and no outcome, the result is `'win'`.
  - `s06: cracking the Diamond with Consider in hand leaves no win`: the line `pile …; cycle Street Wraith; resolve; cast Lion's Eye Diamond; resolve; crack Lion's Eye Diamond U` gives `'none'`.
  - `s04: a pile with nothing to dig with can't win, right after lock-in`: s04 with pile `Force of Will|Daze|Thassa's Oracle|Brainstorm|Consider` gives `'none'`.
  - `a tiny budget gives unknown`: s13 after lock-in with budget 3 gives `'unknown'`.
  - `the search pauses and resumes`: `createSearch` on s13 after lock-in, called with `run(0)` in a loop, returns `undefined` at least once, then `'win'`.
  - `shuffledByChoice`: true for choosing `['shuffle']` at Ponder with library `[A, B, C, D]`; false for resolving the opponent's Surgical Extraction (s11 right after lock-in, action Resolve); false when the library after the shuffle has one distinct name.
  - `legalActions never includes Cast anyway`: no action has `force: true`.
- [ ] **Step 2: Run** `npx vitest run tests/engine.reach.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `src/engine/reach.ts`** to the interfaces above. Fill in `needs` the same way `askOptions` in `src/ui/drill.ts` does: colours from `landColors` minus C; blue cards in hand other than the card itself for `exile`; Islands for a cast's `returnId`; any land for `sacId`. For a pending choice: every permutation of each size from `min` to `max` when the kind is `order` or `scry`, otherwise every combination.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: search whether any legal line still wins`.

### Task 2: Coach and Check screen read the result

**Files:**
- Modify: `src/engine/coach.ts`, `src/ui/checkView.ts`
- Test: `tests/engine.coach.test.ts`

**Interfaces:**
- Consumes: `Reach` from Task 1.
- Produces: `coach(s, extra = [], reach?: Reach)`. When `noWinLeft` is false and `reach === 'none'`, it returns `{ text: NO_LINE, button: { label: 'Check', kind: 'check' } }`, placed right after the `noWinLeft` check. `export const NO_LINE` holds the exact message.

- [ ] **Step 1: Write the failing tests:**
  - `12. no line of play wins: say so, with Check`: for a locked state, `coach(s, [], 'none')` equals `{ text: NO_LINE, button: { label: 'Check', kind: 'check' } }`, and `NO_LINE` equals the exact message.
  - `13. win, unknown or no result yet change nothing`: `coach(s, [], 'win')`, `coach(s, [], 'unknown')` and `coach(s)` all equal `coach(s)` for the test-8 state.
  - `14. noWinLeft still comes first`: a state with no Oracle anywhere and `'none'` still gives the `NO_WIN_LEFT` text.
- [ ] **Step 2: Run** `npx vitest run tests/engine.coach.test.ts`. Expected: tests 12 and 14 fail.
- [ ] **Step 3: Implement.** In `checkView.ts`, `heading()` returns `"You can't win from here"` also when `knownReach(s) === 'none'`. That wiring lands in Task 3, which creates `knownReach`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: coach says when no line of play wins`.

### Task 3: Run it in the background

**Files:**
- Create: `src/ui/reachWatch.ts`
- Modify: `src/ui/drill.ts`, `src/ui/checkView.ts`
- Test: `tests/ui.reach.test.ts` (jsdom, same helpers as `tests/ui.drill.test.ts`)

**Interfaces:**
- Consumes: `createSearch`, `stateKey`, `REACH_BUDGET`, `Reach` from Task 1; `coach(s, extra, reach)` from Task 2.
- Produces:
  - `knownReach(s: GameState): Reach | undefined`: the cached result for `stateKey(s)`. `undefined` when not cached, or when the state isn't eligible (pile not locked, pending, outcome).
  - `watchReach(s: GameState, extra: readonly CardDef[], onDone: () => void): void`: does nothing if the state isn't eligible, is already cached, or is already being searched. Otherwise it cancels any other running search and runs `createSearch(...).run(8)` in `setTimeout(…, 0)` slices until done, then caches the result and calls `onDone`. The cache is cleared when `extra` changes identity.
  - `renderDrill` passes `knownReach(s)` to `coach`, and calls `watchReach(s, extra, rerender)` after building the screen.

- [ ] **Step 1: Write the failing tests** in `tests/ui.reach.test.ts`:
  - `warns right after locking in a pile that can't win`: lock s04 with `Force of Will, Daze, Thassa's Oracle, Brainstorm, Consider`; `await vi.waitFor(() => expect(banner()).toBe(NO_LINE))`.
  - `warns as soon as a move leaves no win (s06)`: play the s06 dead line by tapping, then wait for `NO_LINE`.
  - `Undo clears the warning`: after the s06 warning, press Undo, wait 200 ms, and the banner is not `NO_LINE`.
  - `a winnable drill never shows it`: lock s01's answer pile, wait 200 ms, and the banner is not `NO_LINE`.
  - `the Check screen heading says so`: after the s04 warning, press Check, and the heading is `You can't win from here`.
- [ ] **Step 2: Run** `npx vitest run tests/ui.reach.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `reachWatch.ts`, wire it into `drill.ts` and `checkView.ts`.
- [ ] **Step 4: Run** the full suite, `npx tsc --noEmit -p .`, `npm run build`, `npm run e2e` and `SMOKE_WIDTH=360 node e2e/smoke.mjs`. Expected: all pass. A test that now sees `NO_LINE` is changed only after confirming its state is really dead with `canStillWin`, and each such change is ledgered as a ruling.
- [ ] **Step 5: Commit** `feat: check for dead ends in the background after every move`.

### Finish
- Replay all 15 drills by tapping in the built page (each ends "You won.", no console errors), then replay the s06 dead line and the s04 dead pile and see the message.
- Self-review of the whole branch (say so in the PR), PR, merge once CI passes, update the artifact.
