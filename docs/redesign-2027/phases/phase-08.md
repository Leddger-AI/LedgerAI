# Phase 8: Email and files

**Goal:** Send the right email to the right people, with no surprises.

**Status:** live since 24 December 2026, pull request [87](https://github.com/Leddger-AI/LedgerAI/pull/87)

## Research behind it

- [Amie](https://amie.so): Plain steps with the product visible.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): Link directly to the missing step.
- [GOV.UK, check answers](https://design-system.service.gov.uk/patterns/check-answers) and [NHS, check answers](https://service-manual.nhs.uk/design-system/patterns/check-answers): One page right before the last step shows everything, with a link to change each part.
- [NN/g, wizards](https://www.nngroup.com/articles/wizards/): Steps suit something done now and then. Each step stays reachable.
- [NN/g, confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/) and [Smashing Magazine, dangerous actions](https://www.smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces): Say exactly what happens. The button reads "Send 12 emails", not "Confirm".
- [Mailchimp, testing merge tags](https://mailchimp.com/help/troubleshooting-merge-tags/): Preview with real people of the list, not with sample names.
- [Mailchimp, send checklist](https://mailchimp.com/developer/marketing/api/campaigns/list-send-checklist): Name what is missing before sending.
- [Google, sender guidelines](https://support.google.com/a/answer/81126): Emails carry the headers for one-click unsubscribing.
- [FTC, CAN-SPAM guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business): A wish not to be emailed must be honoured. Here it counts at once, also for emails that are already scheduled.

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

- [x] One flow: sender, message, people, review, send or schedule
- [x] Bulk campaign becomes the "people" step
- [x] Show the first three real emails before sending; the button states the number of emails
- [x] Real counts in the message checker
- [x] Sent and Schedule: status per person, retry and cancel
- [x] Roster Studio and Files use shared parts

## Done when

- [x] Nothing can be sent without a review step
- [x] Unsubscribed people are listed as skipped

## Tests

- Existing campaign tests
- New: preview equals the email actually sent
- One real email to the owner
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Real people receive these emails. Use only the owner's own address for live tests.

## Results

Checked on 24 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 413 pass | 426 pass |
| Browser tests | 110 pass | 120 pass |
| Lint | 0 errors, 20 warnings | 0 errors, 16 warnings |

Screenshots: [before and after](../screenshots/phase-08-before-after.webp), [details](../screenshots/phase-08-details.webp), [phone](../screenshots/phase-08-phone.webp). "Before" and "after" use two different test accounts, so their data differs.

**Emails** (`src/pages/EmailPage.jsx`, `/dashboard/email`): the list of messages, and one flow with the steps Sender, Message, People and Review. The message is saved while it is written. Each step can be opened at any time and says what is still missing.

**People** (`src/email/PeopleStep.jsx`, `src/email/people.js`): from an Excel or CSV file, a file in Roster Studio, or typed addresses. Everybody on the list is shown at once as "gets the email" or "skipped", with the reason. A detail such as {{start_date}} is matched with a column only when that is certain. Otherwise the page asks. Uploaded and typed lists are not stored with the message; only the people of a mailing that is sent or scheduled are.

**Review** (`src/email/ReviewStep.jsx`): the first three real emails, who is skipped and why, empty details by name, the limit per day, and the number of emails on the button. A test can be sent to the sender alone.

**No sending without a review** (`server/utils/emailCampaignFlow.js`): the review is made by the same function that makes the sent email, and gives a value that stands for exactly this message, sender and list. The server refuses to send or schedule without that value, or when anything changed since.

**Sent** (`src/pages/SentPage.jsx`): the result for each person, the email each person got, and sending again to those who did not get it. Someone who was tried again is not offered a second time. The tab "Do not email" lists everybody who is skipped from now on. People who unsubscribed themselves cannot be taken off it.

**Scheduled emails** (`src/pages/ScheduledPage.jsx`): a list by day. The time can be changed, the email edited, or cancelled.

**Roster Studio** (`src/pages/RosterPage.jsx`): says whether the sheet is saved, keeps an unsaved sheet when somebody visits another page, warns before the tab is closed, and leads to an email with these people. Buttons without a function are gone. **Files** already used the shared parts since phase 2.

**Old addresses** `/dashboard/email-automation`, `/dashboard/templates/email-body` and `/dashboard/bulk-campaign` lead to the matching step.

**How it is tested** (`e2e/email.spec.js`, `e2e/files.spec.js`, `server/tests/email.test.js`): a stand-in mail server (`e2e/fakeMail.mjs`) takes the emails, and each one is compared with what the review showed. Scheduling also passes in the time zones of India and Auckland. Four parts of the code were broken on purpose, and tests failed for each.

**Bugs found and fixed on the way**

- A sheet typed in Roster Studio and saved opened empty the next time. The contents were stored, but the spreadsheet did not read them. Files saved before this fix open with their contents again.
- A cell that was still being typed in was not saved.
- Saving a second file with the same name replaced the first one without asking. It now asks for another name.
- After a wrong password the server tried again for every person of a mailing. It now stops, and says what to check.
- A scheduled message was shown as already sent.
- The name of the current tab in the phone menu was too light on its background (4.2:1). It is dark now.

**Changed on the server:** see [the API list](../../backend/api_specs.md). No Supabase change is needed.

**Removed:** the old Email, Email body and Bulk campaign pages, their styles, and the `ag-grid` packages, which only Bulk campaign used.

**Left open, on purpose**

- **One real email to the owner was not sent yet.** It needs the owner's yes and a connected sender on the live site.
- The live server is on Render's free plan, which [blocks the ports](https://render.com/docs/free) that app passwords need. The page says so and asks for a Google client and token instead. That is hard to set up. A "Connect with Google" button would be better and belongs to phase 10 (settings) or 14 (real accounts).
- That server also sleeps when nobody uses it, so a scheduled email can go out late.
- One mailing goes to 500 people at most.
- Not yet tried by a person using a screen reader or on a real phone.

---
[Back to the plan index](../README.md)
