---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: owner's words of 25 December 2026, 14:04 to 14:14 UTC; cards "Everything in the picture", 14:09 UTC, and "Full set, sight on W", 14:20 UTC; docs/design/keys.md
---
# Give keys in families that a planner can change, and show them on the buttons

## Context and Problem Statement
The owner asked for shortcuts for everything, for the studio too, now and later: "productivity, speed, and correctness". By M2 nearly every letter was given, tooltips were the only place that taught a key, and none could be changed. How are keys given out, learnt and kept from doing harm?

## Considered Options
- (a) One letter for one action, until none is left.
- (b) Families: what is held says what kind of action it is, and each screen has its own plain letters.
- (c) As (b), and every tool behind two keys pressed one after the other.

## Decision Outcome
Option (b). The rule and every key are in [keys.md](../design/keys.md).

- **Families.** A letter alone takes up a tool. `Shift` changes how the map is seen, `Ctrl` works on the project and the drawings, `Alt` reshapes the chosen drawing. The studio has plain letters of its own; `Shift` and `Ctrl` keep their meaning there. Only large families of tools, the drawings and later the tactical graphics, take a second letter from a card.
- **Under the left hand** lies what is used most, since the other hand holds the mouse. So the line of sight moves from `L` to `W`, above `S` for what can be seen.
- **Seen on the button.** In a study of 2013 (ExposeHK) people who saw the keys on the buttons used them for 94 % of choices, against 35 % with tooltips.
- **Held, a tool's key borrows the tool**, and `Space` with a drag moves the map with any tool in hand.
- **Changeable.** `keys.own` holds the planner's keys, `keys.singleLetters` switches plain letters off (WCAG 2.2, 2.1.4; planned for M3), `keys.onButtons` hides them on the buttons. A key that is taken can only be swapped, so no key ever does two things on a screen.
- **Correct.** `Alt`+`Shift` is not used, because Windows can change the typed language by it, nor `Ctrl`+`Alt` with a letter for anything new, because it is AltGr on many keyboards. `Ctrl`+`W`, `Ctrl`+`Q` and `Ctrl`+`R` stay without use, so that a slip closes and reloads nothing.

### Consequences
- Good, because a new action finds its place by the rule, and there is room for the later milestones.
- Good, because a key is written nowhere but in `shared/lib/keys/shortcuts.ts`; buttons, menus, the list and the guide read it.
- Bad, because the same letter means two things on the map and in the studio. The buttons show which.
- Bad, because the line of sight is no longer on its first letter.
- Option (a) has no letter left for M4. Option (c) is slower for the tools used most.

### Confirmation
`shortcuts.test.ts` holds that no key does two things, whatever keys are chosen. `borrow-tool.test.ts` holds the borrowing. The navigate journey swaps a key, borrows a tool and moves the map with `Space`.
