# Drill screen as a game board — design

Approved 2026-12-31 from the mockups at https://claude.ai/artifact/XQswJBN9x9wAGs9Ex1Gut7
("love it, build it into the real app").

## Why

The owner finds the drill screen awkward and sloppy: it reads like a web page (paragraph
instructions, text-button moves, card names as text in choices), the page scrolls, bottom
sheets cover the cards, and four rounds of fixes patched one symptom each. The aim is the
polish of a digital card game (MTG Arena was the reference), on a phone held upright,
in an original style, never a copy of Arena's look.

## Goals

- The drill screen is a fixed board that fits the screen: no page scrolling on a phone.
- Cards are shown as cards everywhere: hand, battlefield, stack, choices, a picked-up card.
- One big gold button at the bottom always names the next step.
- Instructions (the goal) stay on screen during every choice.
- Cards slide between zones when they move (the existing FLIP slide, now visible at card size).

## Non-goals

- The home screen, drill list, Check screen and pile builder keep their current design
  (the pile builder only has to fit the new board).
- Drag to cast, sound, new animations beyond the slide.
- Any change to the rules engine, coach wording, drills or answers.

## Anti-goals

- A copy of Arena's look (frames, board art, interface art).
- Losing what the tests guard: every listed answer must still win by tapping (e2e/answers.mjs),
  and the dead-end warning, Check, Undo, Reset, overrides and the More menu keep working.
- Losing accessibility: real buttons, labels, 44px targets, reduced motion respected.

## Approaches

1. **Restructure the drill screen in place (picked).** Rewrite the layout and styles of
   `src/ui/drill.ts` and `src/ui/styles.css` and keep the DOM hooks other code and tests use
   (`.banner-text`, `[data-zone] .tile[data-name]`, `.moves`, `.choice`, `.bar`, `.ask-options`,
   `data-label`). Lowest risk: the engine, coach and most tests stay as they are.
2. **A new drill-screen module built beside the old one.** More freedom, but two screens to keep
   working until the switch, and every test ported at once.
3. **Canvas or game-engine rendering.** Smoothest motion, but loses real buttons, screen readers
   and the test hooks; far too much for the goal.

## The design, as approved (mockup screens 1 to 4)

Board, top to bottom, filling the screen height (`100dvh`):

1. **Header:** back (icon button, "Back to drills"), the drill title with the step under it
   ("Your turn · main phase" / "Their turn · end step"), and ⋯ which opens the existing More menu.
2. **Goal panel:** once the pile is locked, two numbers — library count → the devotion the
   Oracle's trigger will see (`triggerDevotion`) — beside the coach's text, which stays verbatim in
   `.banner-text`. Before lock-in and after the game ends it shows the text alone. When the
   opponent's spell is on top of the stack it turns red ("Opponent casts Daze on Ponder.").
3. **Opponent strip:** OP badge, "Opponent", and the cards they hold as chips; the line the last
   action logged (if any) under it.
4. **Table (takes the remaining height):** the stack lane (dashed "Stack is empty", or its items as
   cards, overlapping, top one in front with a ring; theirs ringed red); the battlefield as small
   cards; a pile column (card back with the library count, Graveyard and Exile buttons); Life,
   Storm and any floating mana at the bottom.
5. **Hand:** the cards fanned along the bottom at a readable size, costs at the top-left so they
   show when the cards overlap.
6. **Bar:** Undo (icon) and the gold button (Resolve, Pass the turn, Start my turn, Check).

Picking up a card (screen 2): the card is shown large over the dimmed table with its rules text,
its other moves and "Put it back" under it, and the gold button at the bottom becomes its main
move ("Cast" with its cost).

A choice (screens 3 and 4): the goal panel and opponent strip stay visible. Pay {1} / Don't pay
replaces the bar and the hand stays visible. Order and pick choices (Ponder, Brainstorm, Consider,
Flow State, the Oracle's trigger) show their cards as cards over the dimmed table; tapping puts a
gold number on each, tapping again takes it back, and the gold button confirms.

## Calls made by the builder (not shown in the mockups)

- The choice's confirm button keeps the label "Confirm" (the mockup said "Put back"), since it
  serves every kind of choice.
- The More menu moves from the bar to the header's ⋯.
- The devotion moves from the pile's card back into the goal panel.
- On a wide screen the board is a centred column up to 560px wide, not a separate desktop layout.
- Options that are not cards ("Shuffle instead", the opponent's cards for Duress) stay buttons.
- A move's warning shows under the big card.
- When the table has more than fits (many permanents), the table area scrolls on its own; the page
  never does.

## Left to the builder

Exact sizes, spacing and the fan's overlap per hand size; how the picked-up card and choices are
laid over the table; keeping each existing test's intent while updating the selectors that the new
layout changes.
