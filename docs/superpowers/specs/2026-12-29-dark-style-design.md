# One dark style on every screen: design

Asked for by the user on 2026-12-29, after the pile builder was rebuilt in dark slate and amber: bring
the home screen, drill list and table into the same style.

## Decisions
- **One theme.** The light theme is gone. The table and the pile builder were dark in both themes, so in
  light mode every drill jumped between the two. Bringing it back means giving each colour in `:root` a
  light value again.
- **Amber means "your move"**: the main button, the banner, the next slot. `--warn` moved to orange so a
  warning doesn't look like a button.
- **Doomsday's art stays** behind every page (the user's choice on 2026-12-12), under a dark tint.

## Screens
- **Home.** The next drill shows the cards it starts with. Progress is one block per drill, coloured by grade.
- **All drills.** Each drill has a mark for its grade. Two columns from 900px.
- **Table.** Stack, Battlefield and Hand are named. From 900px the cards are about half as big again.
- **Check.** The two columns say "Your pile" and "This answer".
- **Random spot.** The turn, the opponent and the replay code have visible labels.
- Headers and footers line up with what's between them.

## Checks
`tests/contrast.test.ts` holds every text colour to WCAG AA on panels, cards, the banner and the filled
buttons; `tests/background.contrast.test.ts` does the same over the real art.
