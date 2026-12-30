# Pile builder in draw order: design

Chosen by the user on 2026-12-29 from three mockups ("B all the way").

## Intent
The pile is the heart of a drill, but the builder was a list of text buttons in a sheet over the table.
The new builder is a page of its own that teaches the hard part: what you draw, and when.

## Design
- **Pile as a column.** Five numbered slots, top card first, each with its art, reorder buttons and a
  label for when you'd draw it. Beside it (above it on a phone) are the cards you can pick, with art.
- **Draw labels.** If the drill lets you pass the turn, slot 1 is "Your next draw step" and the rest are
  "N extra draws". If it doesn't, slot N is "N draws away". They're a hint, so **Hide draw hints** turns
  them off, and the choice is saved in the browser (`dt.v1.hints`).
- **Facts line.** The builder covers the table, so it repeats what you need from it: life after Doomsday,
  lands, hand, other permanents, floating mana, storm and the opponent's cards.
- **Groups by job.** Free counterspells and discard are Protection; Lotus Petal and LED are Mana (they used
  to sit under "Draw and cycle" because they're tagged `free`). Lands get their own group, last.
- **Colour.** Dark slate with amber in either theme, scoped to `.has-pile`. System fonts: the page
  makes no outside requests.

## Kept from 2026-12-12
- Lock in is pinned and always in view, and the instruction isn't repeated.
- At 5/5 on a phone the cards give way to one line. From 900px wide they stay, dimmed, beside the pile.

## Small screens
The pile stays put while the cards scroll under it, except on screens under 720px tall, where there
isn't room for both.

## Accessibility
The covered table is `inert`; Undo and More still work. Moving a card keeps keyboard focus on its button.
