# Menus and paper texture

**Status:** built on 26 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`; not live yet. The owner chose texture 1, the original.

## What the owner asked for

- The two menus from before [phase 3](./phases/phase-03.md) back: a mini one in the corner with only icons, and a big one with icons and words
- No groups that fold open and shut
- No search bar in the menu
- The paper texture of the old front page back, and also around the white boxes after signing in

Both had been removed as part of a phase plan. The plan said so in one line of a document, but nobody asked the owner about it directly.

## What is built

| Part | How it is now |
|:--|:--|
| Mini menu | The person's picture and seven icons. Pointing at an icon, or reaching it with the keyboard, shows its name. A dot on Today means open alerts |
| Big menu | The pages of the group you are in, each with its icon. It changes when you choose another icon |
| Search | Gone from the menu. Ctrl or Cmd + K and the button on phones still open it |
| Phone | Unchanged: four tabs and "More" |
| Texture | On the front page, sign-in, legal pages and around the boxes in the app |

The old picture had 496 KB. A seamless piece of the same picture, 640 by 640 px, has 38 KB and looks the same. The pictures of the app on the front page, and the one shown when somebody shares the link, were taken again.

## Which texture?

![Three textures on the front page and in the app](./screenshots/textures-to-choose.webp)

| | Texture | Good | Less good |
|:--|:--|:--|:--|
| 1 | The owner's cream wall | Strongest grain; it is the look people know | Reads as a wall or as noise, more than as paper; the busiest behind small text |
| 2 | Laid paper: fine lines, as in paper made on a wire mould | Fits the name: looks like an old account book | In the narrow gaps between the boxes the lines hardly show |
| 3 | Handmade cotton paper: soft hills and a few short fibres | Clearly paper, also in the narrow gaps; calm behind text | Softer than the wall |

Quiet small text on the darkest 1% of the grain has a contrast of 4.31 on texture 1 and 4.60 on 2 and 3; the rule for readable text is 4.5. On average all three reach 4.9.

**Decision:** 1. Number 3 was proposed; the owner compared them and kept the original on 26 December 2026. Because of its stronger grain, quiet text that stands directly on it is one step darker on the front page and the legal pages (5.96 on the darkest grain).

## Sources

- [Bubble, web design trends 2026](https://bubble.io/blog/web-design-trends/): grain and imperfect surfaces show that a person made it; use small files for them
- [Studio2AM, the texture revival](https://studio2am.co/blogs/news/the-texture-revival-why-physical-surface-design-is-taking-over): quotes a 2026 report that names paper-like surfaces as a direction of the year
- [Wikipedia, laid paper](https://en.wikipedia.org/wiki/Laid_paper): fine laid lines crossed by wide chain lines. No source was found that says ledgers used it more than other books
- [Silk & Willow, handmade paper](https://www.silkandwillow.com/products/stationery-150gsm) and [Jackson's, a guide to paper](https://www.jacksonsart.com/a-guide-to-paper): fibres, flecks and small differences are part of handmade cotton paper
- [Nielsen Norman Group, text over images](https://www.nngroup.com/articles/text-over-images/) and [W3C, failure F83](https://www.w3.org/WAI/WCAG22/Techniques/failures/F83): measure text against the darkest part of the picture, not the average

These were read as search results, not as full pages.

---
[Back to the plan index](./README.md)
