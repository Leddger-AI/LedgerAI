# Phase 8: Email and files

**Goal:** Send the right email to the right people, with no surprises.

**Status:** not started

## Research behind it

- [Amie](https://amie.so): Plain steps with the product visible.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): Link directly to the missing step.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Email](../screenshots/email-automation.webp) `/dashboard/email-automation` | Setup is a side card although nothing can be sent without it | Guided steps: sender, message, people, review, send |
| [Email body](../screenshots/templates_email-body.webp) `/dashboard/templates/email-body` | "Personalization" is variables x 15, marked "mock calculation" in the code | Real counts only; preview with a real row |
| [Bulk campaign](../screenshots/bulk-campaign.webp) `/dashboard/bulk-campaign` | Overlaps Email; table header falls back to a serif font | Becomes the "people" step in Email |
| [Roster Studio](../screenshots/roster-studio.webp) `/dashboard/roster-studio` | "Ask AI" only says "coming soon"; the cell box shows "A1:NaN" when opened | Working spreadsheet without dead buttons |
| [Files](../screenshots/files.webp) `/dashboard/files` | Indigo buttons used on no other page | Shared list and buttons |
| [Sent](../screenshots/sent.webp) `/dashboard/sent` | Empty state has no next step | Delivery table with retry |
| [Schedule](../screenshots/schedule.webp) `/dashboard/schedule` | Empty state describes a path instead of linking to it | Timeline with cancel and edit |

## Work

- [ ] One flow: sender, message, people, review, send or schedule
- [ ] Bulk campaign becomes the "people" step
- [ ] Show the first three real emails before sending; the button states the number of emails
- [ ] Real counts in the message checker
- [ ] Sent and Schedule: status per person, retry and cancel
- [ ] Roster Studio and Files use shared parts

## Done when

- [ ] Nothing can be sent without a review step
- [ ] Unsubscribed people are listed as skipped

## Tests

- Existing campaign tests
- New: preview equals the email actually sent
- One real email to the owner
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Real people receive these emails. Use only the owner's own address for live tests.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
