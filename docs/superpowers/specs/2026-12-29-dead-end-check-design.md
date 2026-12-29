# Tell the player when no win is left

## Why
While playing through the drills I cracked Lion's Eye Diamond in s06 with Consider still in hand. That discards Consider, and with an empty hand there is no way to draw again, so the game can't be won. The banner kept saying "Library 4 · devotion 2. Get 4 down to 2 or less." and nothing told me I was already dead.

Today `noWinLeft` (`src/engine/coach.ts`) only asks whether a card that wins (Thassa's Oracle) is still somewhere you could use it: hand, library, stack or battlefield. It doesn't ask whether you can still *reach* it. So it misses most real dead ends:
- no way left to draw (the s06 case);
- the Oracle in hand but no way to make its mana;
- not enough life left to cycle the cards you need;
- a pile that can't win at all, from the moment you lock it in.

A trainer is most useful when the feedback comes right after the mistake. When a learner finds out ten taps later, they can't tell which move lost the game.

## Goals
- When no legal line of play wins any more, say so, at the point it happens: "You can't win from here: no line of play wins. Undo to try another way." The Check button stays next to it, as now.
- Never say this while a win is still possible. A false "you lost" is worse than the silence we have now.
- Never slow down a tap.

## Non-goals
- No hints about *which* move wins. This only says whether one exists.
- No change to how a game ends. "Can't win from here" is a message, not a loss: the player can keep trying things or Undo, as with today's `noWinLeft`.
- Random spot keeps dealing as it does now. (Later, the same search could make sure every dealt spot is winnable. That's a separate change.)

## Anti-goals
- A search that freezes the page on a phone.
- A search that counts "Cast anyway" or the manual moves (To battlefield, To graveyard…) as ways to win. Those break the rules on purpose.

## Approaches
1. **Search every legal line (recommended).** From the current state, try every legal move the player could make (the same moves the card sheets offer, plus every answer to a choice, Resolve, Pass the turn and Start my turn) and stop at the first one that wins. Drills are fully known: you chose the pile and its order, and the opponent's responses are scripted, so the search is exact. It catches every dead end the rules allow. It costs a new module and some care about speed.
2. **A few hand-written rules.** For example, "hand empty, no draw ability, Oracle not in hand", or "Oracle in hand, not enough blue mana reachable". Fast, but every rule is one more place to be wrong, and they will miss combinations: dead ends from life, storm or the opponent's interaction.
3. **Only when you're stuck.** Say "no win left" when no move is left except tapping lands. It's cheap and can never be wrong, and it catches the s06 case. But it misses every dead end where you still have moves: for example, a bad pile right after lock-in.

I recommend 1. Option 3 would be a fine first step if you'd rather start small.

### Measured cost of option 1
I tried a throwaway search (not committed) on the 15 starter drills, right after locking in each drill's answer pile, using the engine's real moves:

| Case | States visited | Time (desktop, Node) |
|---|---|---|
| Easiest drills (s01, s07, s09, s10) | 10–12 | ~1 ms |
| Hardest winnable drills (s08, s13) | 735–882 | 100–130 ms |
| s06 after the early Diamond crack (dead) | 2 | <1 ms |
| A dead pile in s04 (no draw spell), searched to the end | 1,745 | ~270 ms |

Proving a dead end means visiting every state, so it is the slow case. A phone may be 3–5× slower, so about one second at worst for these drills. That's fine in the background, but too slow to run inside a tap.

## Design

### The search: `src/engine/reach.ts`
- `canStillWin(s, extra, budget): 'win' | 'none' | 'unknown'`.
- **Moves tried:** for each card in hand, on the battlefield and in the graveyard, every move `mainMoves` gives, with each `needs` filled in every possible way (each colour, each land to sacrifice or return, each blue card to exile). Also Resolve when the stack isn't empty, Pass the turn when `canPassTurn`, and Start my turn on the opponent's turn. Never `anywayMoves`, never manual moves.
- **Choices tried:** every answer to a pending choice, in every order where order matters (Ponder, Brainstorm, Flow State's bottom order, surveil).
- **Shuffles:** a shuffle you choose to make (Ponder's shuffle option, cracking a fetch land, resolving Personal Tutor or a cast Edge of Autumn) is random from your point of view. The search never counts a line through one as a win, unless your library then holds at most one distinct card, so the order can't matter. Shuffles the opponent forces (Surgical Extraction) happen as the engine plays them, because you can't avoid them. *(My call: a win that needs a lucky shuffle isn't a line you can choose. If it's wrong, the cost is a "can't win" message in a spot where a lucky shuffle could still win.)*
- **Repeats:** states already seen are skipped. A state's key is its zones by card name (library and stack in order; hand, battlefield and graveyard sorted), mana, life, storm, step, pending choice, the opponent's hand and `canPass`.
- **Budget:** at most 20,000 states. Past that the answer is `'unknown'`, and the app says nothing.

### When it runs
- After every action, once the screen has drawn, when the pile is locked, nothing is pending and the game hasn't ended. It runs in small slices (about 8 ms each, between frames) so taps stay instant. A new action cancels a search still running.
- Results are cached by state key, so Undo shows the answer at once.
- Today's `noWinLeft` stays as the instant first check, because it's free and always right.

### What the player sees
- `'none'`: the banner shows "You can't win from here: no line of play wins. Undo to try another way.", with the Check button, as `noWinLeft` does now. The Check screen's heading is "You can't win from here".
- `'win'` or `'unknown'`, or a search still running: nothing changes.

### Tests
- **Every starter drill:** right after locking in each reference pile, the search says `'win'`.
- **Known dead ends:** s06 after the early crack, and a pile with no draw spell, give `'none'`.
- **Never a false "can't win":** for each drill, every state along each reference line says `'win'`.
- **Budget:** a tiny budget gives `'unknown'`, and the banner stays as it was.
- **UI:** the banner changes after the search finishes, and a new tap cancels a running search.

## Decided: warn right after lock-in
If the pile you lock in can't win, the message appears at once, before you've played a card. That's where the mistake is, and Undo takes you straight back to the pile builder. (Your decision, 29 December.)

## Left to the builder
- How the slices are scheduled (`requestIdleCallback` with a `setTimeout` fallback, or `setTimeout` alone).
- The exact key format, as long as two states that play the same get the same key.
