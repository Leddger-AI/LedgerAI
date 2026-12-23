# Phase 11: Recruiter and candidate flow

**Goal:** The encrypted application works end to end and looks like the same product.

**Status:** not started

## Research behind it

- [Ashby](https://www.ashbyhq.com): A calm candidate experience.
- [Oura](https://ouraring.com): Warmth builds trust with personal data.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Recruiter flow](../screenshots/recruiter.webp) `/recruiter` | "Request Resume" switch does nothing for candidates; preview shows a made-up address; 134 inline styles; dark theme | Moves into the dashboard look; every switch works |
| [Candidate flow](../screenshots/candidate-flow.webp) `/candidate-flow` | No resume upload; dark theme; "Student" wording for every candidate | Same form style as the public form |
| [CSV analytics](../screenshots/analytics.webp) `/analytics` | Empty unless a CSV was just uploaded on another page; overlaps Recruiting Analysis | Merge into Recruiting Analysis |

## Work

- [ ] Move the recruiter page into the dashboard frame and replace its 134 inline styles
- [ ] Build resume upload: PDF only, size limit, encrypted in the browser like the other answers
- [ ] Show the recruiter the real link and code
- [ ] Use "candidate" instead of "student"
- [ ] Merge the CSV analytics page into Recruiting Analysis; redirect the old address

## Done when

- [ ] Each switch changes what the candidate sees
- [ ] The server never receives a readable resume

## Tests

- Existing encrypted application test extended with a PDF
- File that is too large or not a PDF is refused
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Losing the browser key means losing the applications. Add a key backup step before launch.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
