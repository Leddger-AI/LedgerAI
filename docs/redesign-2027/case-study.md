# Case study: LedgerAI, from 47 pages to one product

LedgerAI shows a team where its meeting time goes, in person-hours, and follows candidates from the first form to the job. [Live site](https://leddger-ai.netlify.app) · [Code](https://github.com/Leddger-AI/LedgerAI)

**Built with:** React, Express, Supabase and MongoDB. **Redesign:** December 2026, in 15 phases, each with its own plan, tests and pull request.

## The problem

The product worked, but it was hard to trust and hard to use. An audit of all 47 pages found:

- **Claims that were not true.** The front page showed scores and "plagiarism checks" that did not exist.
- **Lost work.** Opening LedgerAI in a second tab wiped what was typed in the first.
- **No common design.** 176 colours, 32 text sizes and 1,174 pieces of styling written straight into pages.
- **A slow start.** On a simulated phone, the headline could be read after 10.2 seconds.

## Three decisions

**1. First the truth, then the looks.** Before anything was redesigned, every number without a real record behind it was removed. A check now stops placeholder text from coming back.

**2. Start with the question, not with the chart.** The old start page had an illustration, a congratulation and a percentage nobody could act on. The new one answers "What needs me today?"

![The start page before and after](./screenshots/phase-04-today.webp)

**3. Fewer pages.** Seven form pages became two, and three email pages became one. Old addresses still work.

## A hard part: applications nobody else can read

Candidates can send an application that is encrypted on their own device. Only the recruiter has the key, so LedgerAI itself cannot read it. The front page lets visitors try it with the same code.

The price: whoever loses the key file cannot open the applications any more. The page says so and has the key saved before a link can be shared.

## Results

| | Before | After |
|:--|--:|--:|
| Headline of the front page can be read | 10.2 s | 0.9 s |
| Files on opening the front page | 1,804 KB | 252 KB |
| Styling written straight into pages | 1,174 | 19 |
| Dashboard pages with one clear main heading | 2 of 37 | all |
| Automatic browser tests | 67 | 175 |

The times are from a simulated slow phone on the live site, not from real visitors.

![The front page on a phone, before and after](./screenshots/phase-12-before-after.webp)

## What went wrong on the way

- **A test that failed only sometimes** was right. The server answered before a candidate's move was stored, so the hiring numbers could miss it. Waiting a little longer in the test had hidden that.
- **Speed work pays off in unexpected places.** The candidate page loaded all of the Excel code to share one small function. Without it, the page opened in 2.2 seconds instead of 3.0.

## What is not proven yet

- There are no numbers from real users yet, so nothing here says that teams save time.
- Nobody has gone through it with a real screen reader. Keyboard use and contrast are tested automatically.
- The server is on a free plan. A job keeps it awake; if that job stops, the first visitor after a quiet time waits up to a minute.

## Who did what

LedgerAI is a team project. The [history of the code](https://github.com/Leddger-AI/LedgerAI/graphs/contributors) shows who wrote what. The redesign was directed and approved phase by phase by the project owner, and its code, tests and documents were written with Claude Code, an AI tool.

---
[Back to the plan index](./README.md)
