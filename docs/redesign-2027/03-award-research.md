# 03. Award research and sources

Checked on 23 December 2026. Each site marked "opened" was loaded at 1440 x 900 and scrolled; text sizes, fonts and colours were read from the page itself.

**Limits, so nothing here is overstated**

- `awwwards.com` could not be opened from the research machine. Awwwards results below come from search results that quoted its winners page, so they are marked *second-hand*.
- "Every award website" is not possible to cover. This is a selection: official winners, plus products close to what LedgerAI does.
- Screenshots of other companies' sites are not stored in this public repository because they belong to those companies. Links are given instead.
- We take **ideas** (layout, rhythm, restraint). We do not copy their artwork, text, logos, fonts or code.

## A. Award winners

| Site | Award | Evidence | Opened? |
|:--|:--|:--|:--|
| [Dropbox Brand](https://brand.dropbox.com) | CSS Design Awards Website of the Year 2025 (score 9.03) and Best UX | [Official winners post, 12 Feb 2026](https://www.cssdesignawards.com/blog/2025-website-of-the-year-winners/430/) | Yes |
| [Bruno Simon portfolio](https://bruno-simon.com) | CSSDA 2025 Best Portfolio (8.84) | Same post | Only its loading ring appeared |
| Exat Typeface, by Studio Size and [RISE2](https://rise2.studio) | CSSDA 2025 Best UI (8.83) | Same post | Exat did not open; the RISE2 studio site did |
| [Lando Norris](https://landonorris.com) | Awwwards Site of the Year 2025 | [Awwwards winners](https://www.awwwards.com/annual-awards/winners), [Awwwards post](https://x.com/awwwards/status/2028869511311507570) (*second-hand*) | Yes |
| [Messenger](https://messenger.abeto.co) | Awwwards Developer Site of the Year 2025 | Awwwards winners (*second-hand*) | Yes |
| [Scout Motors](https://www.scoutmotors.com) | Awwwards E-commerce of the Year 2025 | Awwwards winners (*second-hand*) | Yes |
| [Oura](https://ouraring.com) | Webby 2026, Best User Interface, for the **Oura app**, not this website | [Webby winners](https://winners.webbyawards.com/winners/apps-software-immersive/app-excellence/best-user-interface) (*second-hand*) | Website only |
| grug, Guitar Wiz, Moonlitt | Apple Design Awards 2026: Delight and Fun, Inclusivity, Interaction | [Apple's list](https://developer.apple.com/design/awards/), [Apple Newsroom](https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/) | Award text only |

Other CSSDA 2025 top-ten sites, not opened: The Symphony Of Vines, Charles Leclerc, The Monolith Project, Merouane Bali, Lacoste Members Experience, ComPsych Brand Hub, We are Buro.

### What each one teaches

| Site | Observed | Use in LedgerAI | Avoid |
|:--|:--|:--|:--|
| Dropbox Brand | A visible grid that fills with solid colour tiles, each holding one idea. Small 14 px body text, large calm areas | Landing feature grid: one real feature per tile, using our cream, black, green and orange | Colour tiles inside the dashboard |
| Lando Norris | Two background worlds (off-white `#F4F4ED`, dark olive `#282C20`), one lime accent, a sans heading with single serif words | One accent only; emphasise a single word per headline | Its 13,500 px scroll and heavy effects |
| Scout Motors | One 72 px headline per screen with tight spacing (-1.44 px); short lines; one persistent action | One message and one button per landing section | Full-screen video |
| RISE2 / Exat | Type is the design: a 376 px headline and one lime colour | Large confident numbers on Home and Live timer | That scale inside a work tool |
| Messenger, Bruno Simon | Fully 3D and playful; content appears only after loading | A small moment of delight, such as when the review queue reaches zero | A loading screen before content. Our own intro has this problem |
| Oura | Warm cream page, thin serif headline (80 px), quiet brown text, app screens as the picture | Closest match to our cream brand. Shows cream can feel premium | Unsupported statistics. Oura footnotes its claims |
| grug | Apple calls the design "a little masterpiece of clever simplicity" | Clear, human words in empty states | - |
| Guitar Wiz | Praised for VoiceOver, larger text, higher contrast and not relying on colour | Same checks for our charts and status labels | - |

## B. Product benchmarks (not claimed as award winners)

These were chosen because they solve the same problems. No award was verified for them.

| Site | Why relevant | Measured on the page | Idea to use |
|:--|:--|:--|:--|
| [Linear](https://linear.app) | Dense work tool | Inter, H1 44 px / weight 590, body 15 px, 0.1 s transitions | Quiet sidebar, strong content, very fast feedback |
| [Attio](https://attio.com) | Records and tables | Inter Display 64 px, 10 px corners, 0.15 s | Tables as the main surface; side panel for details |
| [Ashby](https://www.ashbyhq.com) | Recruiting | 72 px heading, 16 px menus, 0.12 s | Pipeline, scheduling and analytics as one flow |
| [Toggl](https://toggl.com) | Time tracking | Cream page `#F8F7F1`, 75.6 px heading | Time shown as a dial; warm background with one accent |
| [Cal.com](https://cal.com) | Scheduling | 80 px heading containing small interface pieces | Real interface pieces inside the headline |
| [Stripe](https://stripe.com) | Trust | 48 px heading at weight 300; bordered tiles | Tiles that show working screens |
| [Vercel](https://vercel.com) | Restraint | 64 px, near-black on `#FAFAFA` | Black, white and one accent is enough |
| [Notion](https://www.notion.com) | Knowledge base | 80 px heading, pill buttons | Ask first, sources beside the answer |
| [Mercury](https://mercury.com) | Numbers | 120 px heading, dark | Large figures with small labels |
| [Amie](https://amie.so) | Meetings | Inter, 20 px intro text | Left-aligned copy with the product just below |

## C. Design guidance used

| Source | What it says | Where it is used |
|:--|:--|:--|
| [Linear: How we redesigned the UI (part 2)](https://linear.app/now/how-we-redesigned-the-linear-ui) | They changed the sidebar, tabs, headers and panels first, stress-tested before building, and replaced 98 theme variables with three: base, accent, contrast | Phases 1 and 3 |
| [Linear: Behind the latest design refresh](https://linear.app/now/behind-the-latest-design-refresh) | "Don't compete for attention you haven't earned": dimmer sidebar, fewer icons, fewer lines. Released in small steps behind switches, moving to a warmer grey | Phases 1 to 4 and the release method |
| [Nielsen Norman Group: Empty states](https://www.nngroup.com/articles/empty-state-interface-design/) | An empty page should tell the system's status, teach, and give a direct way to start | Every page |
| [web.dev: Web Vitals](https://web.dev/articles/vitals) | Main content within 2.5 s, response within 200 ms, layout shift 0.1 or less, at the 75th percentile | Phases 12 and 13 |
| [W3C: Target size (WCAG 2.2)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | Controls at least 24 x 24 CSS pixels, with listed exceptions | Phase 2 |

## Conclusion

Award sites win attention once. LedgerAI is used every day. So: **award-level type, spacing and honesty on the public pages, and Linear- and Attio-level calm inside the dashboard.** Not 3D, video or long scroll effects.


---
[Back to the plan index](./README.md)
