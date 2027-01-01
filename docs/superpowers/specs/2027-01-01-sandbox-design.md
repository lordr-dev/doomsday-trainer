# Sandbox: set up any spot and test a pile

## Intent

An open playground for trying pile ideas: your own, or ones read on the Doomsday Wiki. You set the spot yourself, choose what the opponent holds, build any pile your deck list allows, play it out on the normal board and see whether it wins. Nothing is graded and nothing is kept.

Drills decide the spot, the opponent and the answer. Random spot decides the spot and the opponent. The sandbox hands all three to the player.

## Goals

- Set up the starting spot yourself, or start from any drill's spot and change it.
- Choose what the opponent holds, in any combination, or nothing.
- Build any pile the deck list allows, then play it out on the normal drill board with all its usual tools (Undo, Reset, the ⋯ menu, cast without paying).
- At the end, see whether you won and what happened, then play again or change the spot.

## Constraints (decided with the user)

- **The current deck list is the limit.** Every card in the sandbox comes out of the active list: the hand, the battlefield, the graveyard, Doomsday on the stack and the pile all draw from the same copies. If the list has two Thassa's Oracles and you put one in your hand, the pile builder offers one. The 4-copy rule holds because the list already follows it. Basic lands can exceed four where the list has them.
- **Fresh each time.** Nothing is saved. Opening the sandbox from Home always starts from the blank start. Leaving the sandbox (Home, or any other screen) throws the setup away. Within one visit, going back from the board to the setup keeps what you set.
- **No grades, no flags, no checks against answers.** A sandbox run never writes to stored progress.

## Non-goals

- Saving, naming or sharing sandbox setups (no codes, no "save as drill").
- Cards the list doesn't have, or more copies than it has.
- Setting the library order, exile, or the opponent's board and life.
- Changing the engine's rules.

## Anti-goals (failure even if it works)

- The sandbox gets round the deck-list limits.
- A sandbox run changes drill progress: "N of 15 done", grades, flags or "up next".
- The setup screen is so heavy that trying a pile takes more than one tap past it. The blank start must be playable as is: open the sandbox, tap Start, build a pile.

## Approaches

1. **Setup screen writes a spot as a drill is written; the drill board plays it.** (Chosen.) The setup becomes an in-memory `ScenarioTemplate` with no reference answers, built by `buildFromTemplate`, which already takes every fixed card out of the deck list and reports the ones missing. It opens on the same board. The deck-list limits, the board and its e2e checks all carry over. New: the setup screen, a `sandbox` session kind and a short result panel.
2. **A direct editor of the game state.** More freedom (move any card anywhere mid-game), but it needs its own copy-count bookkeeping to respect the list: the constraint the user cares about. Rejected.
3. **A form that produces drill JSON for "import a drill".** Cheap, but it leaves a drill in the list every time, against "fresh each time". Rejected.

The user handed the how to Claude; approach 1 is Claude's call.

## What the player sees

### Home

A sandbox card under All drills and Random spot, styled like the deck card:

```
┌─────────────────────────────────────────┐
│ SANDBOX                                 │
│ Set up any spot and test a pile  [Open] │
└─────────────────────────────────────────┘
```

(Claude's call: a third button in the All drills / Random spot row doesn't fit at 360px.)

### Setup screen (`#sandbox`)

Same header as All drills: back arrow to Home, title "Sandbox", subline "Cards from <list name>".

```
Start from   [Blank start            ▾]   (or any drill that the list can deal)

YOUR HAND                              [+ Add]
  (Ponder ✕) (Lotus Petal ✕)
BATTLEFIELD                            [+ Add]
  (Underground Sea · tapped ✕) …       tap a card to tap or untap it
GRAVEYARD                              [+ Add]
  Empty

Life [− 20 +]   Storm [− 1 +]
Floating mana   W U B R G C  (each − n +)
[✓] You may pass the turn once after Doomsday

OPPONENT HOLDS   (Force of Will) (Daze) (Stifle) …   none picked = nothing
  
41 cards left for the pile
[             Start             ]
```

- **Start from** fills every field below from that spot. Choosing a drill copies its hand, battlefield, graveyard, life, storm, mana, pass-the-turn and interaction. Drills the list can't deal are left out of the menu.
- **Blank start:** Doomsday on the stack; up to four lands from the list, lands that tap for U or B first, in list order, then fetch lands; the first three tapped (they paid for Doomsday), the fourth untapped; life 20; storm 1; empty hand and graveyard; no floating mana; pass the turn on; the opponent holds nothing.
- **+ Add** opens a sheet listing the cards still available (name and copies left, grouped by the pile builder's jobs). Tapping one adds a copy; the sheet stays open until closed. Cards run out when their copies are used.
- A card chip's ✕ puts it back. A battlefield chip toggles tapped when tapped.
- Doomsday on the stack is fixed and takes one copy. If the list has no Doomsday, the screen says so and Start is disabled.
- "N cards left for the pile" counts what's left for library + graveyard after the setup. Under 5, it adds "the pile will be all of them", matching the pile builder.
- Life is 1 or more, storm and each mana 0 or more.

### The board

The normal drill board, session kind `sandbox`: title "Sandbox", step line as usual. It opens with Doomsday on the stack and "Resolve Doomsday" in the bar, like a drill. The pile builder is the normal one, offering what the list has left. The header's back arrow goes to the setup screen with everything kept ("Back to setup"), not to All drills. In the ⋯ menu, Check reads "Result" too.

### The end

When the game ends, the bar's button reads "Result" (instead of "Check") and opens a short panel:

- Heading: won or lost, the same wording as the check panel (including "Won, but not by the rules" when rule-skipping tools were used, with their list).
- Your pile, top first.
- What happened (the log).
- Buttons:
  - **Play again**: the same spot, freshly dealt, with the pile builder filled in with your last pile (matched by name, library copies first, as the builder picks). Lock in to replay it, or change it first.
  - **Edit the spot**: back to the setup screen with everything as you set it, the opponent included.
  - **New sandbox**: back to the setup screen, blank start.

(Claude's call: the four buttons discussed, Same pile again / Change pile / Change opponent / Change spot, fold into these three. Play again covers both pile buttons, since the pile arrives filled in. Edit the spot covers the opponent, who is set there.)

## How it's built (Claude's calls)

- `src/scenarios/sandbox.ts`: the setup as data (`SandboxSetup`: hand, battlefield with tapped, graveyard, life, storm, mana, passTurn, interaction), `blankSetup(deck)`, `setupFromTemplate(t)`, `templateFromSetup(setup)` (id `sandbox`, title "Sandbox", stack `['Doomsday']`, no references; an opponent holding nothing is `interaction: ['none']`), and `cardsLeft(setup, deck)` (the list minus the setup, as name → copies).
- `DrillSession.kind` gains `'sandbox'`, key `sandbox`, and keeps its `SandboxSetup` so Edit the spot and Play again can use it. `app.startSandbox(setup, pile?)` builds with `buildFromTemplate` and a fresh random seed each time, as Random spot does, so the library isn't shuffled the same way every run. When `pile` is given, the builder's picks are filled in by name. The check view branches on `kind === 'sandbox'` to the result panel; grades and flags are never read or written for it.
- `src/ui/sandbox.ts` renders the setup screen. Its state is module-level, like `spot.ts`, and is reset whenever the route enters `#sandbox` from anywhere but the sandbox board.
- The `#sandbox` route joins `routeFromHash`.
- The coach keeps returning its `check` button; the drill UI labels it "Result" for a sandbox session.

## Tests

- Unit: `templateFromSetup` and `buildFromTemplate` keep the list's counts across zones (an Oracle in hand leaves one fewer in the pool); `cardsLeft`; blank start picks lands as above; a list with no Doomsday can't start; a drill's spot copies over; the result panel's three buttons; a sandbox run writes no grade or flag.
- jsdom: Home → Sandbox → Start → Resolve Doomsday → pile → Lock in, and the Result panel after a win.
- e2e: `play.mjs` plays a sandbox pile to a win at 390×844 and 360×640, On the setup screen it checks the page doesn't scroll sideways and every button is at least 44px tall and inside the screen, in the system font and DejaVu Sans. On the board, `boardProblems()` runs at the start, after lock-in and at the result, as today.

## Left to the builder

Exact copy on the setup screen, the Add sheet's layout, and the setup screen's look within the board's style (the look of Home and All drills).
