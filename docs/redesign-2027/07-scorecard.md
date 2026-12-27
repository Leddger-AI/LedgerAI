# 07 Scorecard

Every feature of LedgerAI, rated on 25 December 2026. It replaces the [older scorecard](../free-oss-readiness/05-readiness-scorecard-and-roadmap.md).

## The rule

| Stars | Meaning |
|:-:|:--|
| 5 | Works, tested from the page to the database, and nothing important is missing |
| 4 | Works and is tested, with a small gap |
| 3 | Works in the tests, but has an important gap, or depends on an outside service nobody has tried with it on the live site |
| 2 | Works, but does not yet do what people will expect from its name |
| 1 | Missing |

The base: 464 backend and 175 browser tests, all pages opened with example data, and odd orders of work tried by hand. The tests use stand-ins for Supabase, Google and the mail server. **No page behind the sign-in was checked on the live site**, because that needs the owner's account.

## Time

| Feature | Stars | Why |
|:--|:-:|:--|
| Today and alerts | 5 | Every number matches the server; alerts can be undone |
| Attribution queue | 5 | Works by keyboard alone, with undo and split |
| Time overview and reports | 5 | All pages and files agree on the numbers |
| Projects and time budgets | 5 | Warnings at 80% and 100% |
| Live timer | 5 | Goes on after a reload |
| Calendar | 4 | A meeting added by hand cannot repeat |
| Project suggestions by AI | 3 | Only compares words without a Gemini key; not tried with the real Gemini after the redesign |
| Google Calendar import | 3 | Never tried with a real account |
| Team | 2 | A list of people. Colleagues cannot sign in to a shared ledger |

## Hiring

| Feature | Stars | Why |
|:--|:-:|:--|
| Forms: builder and public form | 4 | Older forms work too; not yet answered on the live site |
| Sourcing board | 4 | No filter by job or date, and one candidate at a time |
| Private applications | 4 | Encrypted from end to end; whoever loses the key loses the applications |
| Recruiting and form analysis | 4 | The funnel cannot be shown for one job |
| Interviews | 3 | Google Meet in the own account, with notes and a recorder ([phase 16](./phases/phase-16.md)). No reminder, and never tried with a real Google account or a real invitation |

## Email and files

| Feature | Stars | Why |
|:--|:-:|:--|
| Writing, people and review | 4 | The review shows the real emails; no attachments |
| Sending and planned emails | 3 | Never sent for real from the live site |
| Roster Studio | 3 | The grid is another project's component: heavy, hard to use on a phone and with a screen reader |
| Files | 4 | 20 files for each person |

## Knowledge, account and connections

| Feature | Stars | Why |
|:--|:-:|:--|
| Export | 5 | CSV, Excel, JSON and PDF, with every row |
| Knowledge base | 2 | Without a Gemini key it only finds the same words (see below) |
| Sign-in | 4 | Google and GitHub sign-in and the password reset were not tried live |
| Settings, download and deletion of data | 4 | The photo was not tried live |
| Google Drive | 3 | Never tried with a real account |

## The product as a whole

| Feature | Stars | Why |
|:--|:-:|:--|
| Front page | 5 | Checked live; on a simulated slow phone it can be read after about a second |
| Design and phone layout | 5 | One design on all pages, checked down to 360 pixels |
| Accessibility | 4 | Automatic checks on every page; no real screen reader yet |
| Speed | 4 | Fast after the start; Roster Studio is heavy |
| Security | 4 | See below; nobody from outside has checked it |
| Tests | 4 | Broad, but two faults below were found only by hand |
| Documents | 4 | The files in `docs/features` still describe the version before the redesign |
| Proof from real users | 1 | None yet |

## Found and fixed while rating

| Fault | Who it hit | Now |
|:--|:--|:--|
| A new email lost its people, and the cursor left the field, when it was saved for the first time | Everybody who chose the people first and then wrote the subject. Live since phase 8 | Both stay. New test |
| Dates from Excel read `46402` in Roster Studio, and went into emails like that | Everybody who imported a sheet with dates | Dates, percentages and amounts read as in Excel, also on a German computer. New test |
| A download from Roster Studio had dozens of empty columns, and its numbers were text | Everybody who downloaded a sheet | It ends with the last filled cell; dates and numbers are real |
| Known security holes in packages of the server: 2 critical, 1 high | The server | 0 known holes in what the live server uses |
| A known hole in the Excel package of the website | Whoever opened a hostile file; it already ran apart from the page | The fixed version, from the makers' own address, since they no longer publish on npm |
| The website had no rules for what a page may load | A smuggled-in script could have run | A strict policy, and every browser test runs under it |
| Today and Sourcing asked for their files late, and React then held a finished page back for up to 0.3 seconds | Everybody after signing in, most on a slow phone | The files come together with the main code, and a page whose code has arrived is shown at once |
| An unknown address of the server answered with a web page | Nobody noticed | It answers with data, without saying what the server is built with |

One known hole stays: `uuid` in the spreadsheet component (moderate). There is no fixed version of that component. The hole is in functions for other kinds of IDs, called in a special way.

## The knowledge base without Gemini

A short handbook, asked in everyday words:

| Question | Answer |
|:--|:--|
| How many days of paid leave are there? | Right sentence |
| How many vacation days do I get? | A related sentence, not the one with the number |
| When do I get my travel money back? | Nothing, although it is in the text |
| Can I work remotely? | Nothing; the text says "working from home" |

## What to work on, in this order

1. **Prove it live.** The [checklist](./06-testing-and-verification.md) with the owner's account. Lifts up to six features from 3 to 4 without new code.
2. **A shared ledger for a team.** The front page says "your team’s time", but every account is alone. The largest gap in the product, and the largest piece of work: invitations, roles, and a new rule for who sees what.
3. **Answers without the same words** in the knowledge base.
4. **Small ones:** repeating meetings, a filter by job in Sourcing and in the analysis, reminders for interviews.

## Sources

- [OWASP HTTP headers cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) and [Netlify on custom headers](https://docs.netlify.com/routing/headers/) for the policy of the pages
- [MongoDB driver](https://github.com/advisories/GHSA-77w5-j825-v4qm), [nodemailer](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v) and [SheetJS](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6): the holes that were closed

---
[Back to the plan index](./README.md)
