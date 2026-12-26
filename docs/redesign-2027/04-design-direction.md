# 04. Design direction

## The idea: "The honest ledger"

A ledger is a record you can trust. The design should feel like good paper and clear ink: warm, exact and quiet. Numbers are the heroes. Every number can be opened to see the records behind it.

This keeps the existing brand (cream, black, the LDGR logo) and builds on it. Inspired by Oura and Toggl for warmth, Linear and Attio for density, and Dropbox Brand for the landing grid. Sources are in [03](./03-award-research.md).

## Principles

1. **Real or absent.** No invented figure, badge or button.
2. **One loud thing per screen.** Navigation stays quiet.
3. **Every empty page offers the next step.**
4. **One way to do each thing.** One button style per role, one table, one side panel.
5. **Fast is part of the design.** No loading screen before content.

## Tokens

The full list is in `src/styles/tokens.css`, built in [phase 1](./phases/phase-01.md). These are the main ones.

| Token | Value | Use |
|:--|:--|:--|
| `--paper` | `#F2E8D5` | Page background (existing brand cream) |
| `--surface` | `#FFFDF9` | Cards and tables |
| `--ink` | `#141414` | Text and main buttons |
| `--ink-2` | `#55504A` | Secondary text |
| `--line` | `#E4D9C4` | Borders |
| `--accent` | `#C2410C` | One accent: active item, focus, highlights |
| `--good` / `--warn` / `--bad` | `#15803D` / `#B45309` / `#B91C1C` | Status only, always with a word or icon |

Every text and background pair must reach 4.5:1 contrast, checked by the existing accessibility test.

| Scale | Values |
|:--|:--|
| Text | 12, 13, 14, 16, 20, 28, 40, 64 px. Nothing under 12 |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64, 96 px |
| Corners | 6 (controls), 10 (cards), full (pills) |
| Shadows | none, raised, overlay |
| Motion | 120 ms for feedback, 200 ms for panels and for rows that change place. Starts at once, then settles. Off when the device or the person asks for less motion |

**Fonts:** Inter for everything in the app, with tabular digits for numbers. One display font for public headlines and the largest numbers: Outfit, already in use. Poppins, Syne and Space Grotesk are removed. Fonts are served from our own site.

## Layout

- **App:** two menus in white boxes on the cream wall: a mini one with an icon per group, and beside it the pages of that group ([owner's decision, 26 December](./08-menus-and-texture.md); phase 3 had made it one). Content has a maximum width, and details open in a side panel.
- **Phone:** four labelled tabs and "More", replacing seven icons without words.
- **Public pages:** 12-column grid, one message per section.

## Words

- One product name everywhere. Today the site uses Leddger, Leddger AI, Ledger AI and LedgerAI. **Proposed: LedgerAI.** The owner decides.
- Buttons say what happens: "Send 24 emails", not "Confirm & Launch".
- No "engine", "pipeline console", "vector registry" or "GenAI".


---
[Back to the plan index](./README.md)
