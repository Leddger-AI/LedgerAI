# Phase 7: Forms

**Goal:** One builder and one list, and a public form candidates trust.

**Status:** live since 24 December 2026, pull request [86](https://github.com/Leddger-AI/LedgerAI/pull/86)

## Research behind it

- [Attio](https://attio.com): One consistent surface instead of several tools.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): Offer templates when there is nothing yet.
- [GOV.UK, error summary](https://design-system.service.gov.uk/components/error-summary) and [error message](https://design-system.service.gov.uk/components/error-message): A list at the top that takes the focus and links to each answer, with the same words at the question.
- [NN/g, required fields](https://nngroup.com/articles/required-fields) and [Baymard, required and optional fields](https://baymard.com/research-articles/required-optional-form-fields): Mark every question that needs an answer.
- [NN/g, web form design](https://nngroup.com/articles/web-form-design/) and [Baymard, multi-column forms](https://baymard.com/research-articles/avoid-multi-column-forms): One column. Half width is a choice, and phones always get one column.
- [WCAG 2.2, Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements): Questions can be dragged, and also moved with buttons.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Public form](../screenshots/form.webp) `/form/:title/:id` | Submit button is tiny and unstyled; candidates see this page first | Full-width branded form, large button, clear confirmation |
| [Student template](../screenshots/templates_student.webp) `/dashboard/templates/student` | Labels overlap in the preview; the preview is the narrowest column | Shared builder, preview first |
| [Employee template](../screenshots/templates_employee.webp) `/dashboard/templates/employee` | Chips wrap and switches collide; different tool from Student | Same shared builder |
| [Team template](../screenshots/templates_team.webp) `/dashboard/templates/team` | Same as Employee; 59 inline styles | Same shared builder |
| [Drafts](../screenshots/templates_drafts.webp) `/dashboard/templates/drafts` | Half the page is an empty panel; filter icons have no visible words | One "Forms" list with Draft, Scheduled, Live, Ended filters |
| [Active forms](../screenshots/templates_active.webp) `/dashboard/templates/active` | Shows a fake-looking empty form instead of response counts | Part of the "Forms" list |
| [Scheduled forms](../screenshots/templates_scheduled.webp) `/dashboard/templates/scheduled` | Empty state has no button | Part of the "Forms" list |
| [Preview Studio](../screenshots/templates_studio.webp) `/dashboard/templates/studio` | Overlapping labels; 32 pieces of text under 12 px | The single builder all templates open in |

## Work

- [x] Make Preview Studio the single builder; Student, Employee and Team become starting templates
- [x] Merge Drafts, Active and Scheduled into one "Forms" list with filters; old addresses open the matching filter
- [x] Show response counts instead of an empty picture of the form
- [x] Redesign the public form: phone first, clear errors, progress is kept, clear confirmation
- [x] Fix overlapping labels in the preview

## Done when

- [x] Old saved forms open and publish without changes
- [x] The public form can be completed on a 360 px phone

## Tests

- Existing publish-and-submit test for all three templates
- New: a form saved before this phase still opens
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Old forms have different shapes. Convert when reading; never rewrite stored forms.

## Results

Checked on 24 December 2026 on branch `claude/lucid-heisenberg-8i5p9h`, on this project's local test setup.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 407 pass | 413 pass |
| Browser tests | 104 pass | 110 pass |
| Lint | 0 errors, 21 warnings | 0 errors, 20 warnings |

Screenshots: [before and after](../screenshots/phase-07-before-after.webp), [details](../screenshots/phase-07-details.webp), [phone](../screenshots/phase-07-phone.webp). "Before" and "after" use two different test accounts, so their data differs.

**Forms** (`src/pages/FormsPage.jsx`, `/dashboard/forms`): one list with All, Draft, Scheduled, Live and Ended. Each form shows how many answers it has and when the last one came; the number opens the answers. If answers cannot be counted, a dash says so, not a 0. With no forms yet, the page offers the templates.

**Form builder** (`src/pages/FormBuilderPage.jsx`, `/dashboard/forms/builder`): Student, Employee, Team and Blank open in the same builder, with the tabs Questions, Design and Preview. A question is edited where it stands. Edits are saved as they are made, and an edit that could not be saved is named, with "Try again". A published form is shown but not edited; Duplicate makes a new version. The design tab warns when the chosen colours are hard to read.

**Public form** (`src/pages/PublicFormView.jsx`, `src/forms/FormPaper.jsx`): one column, a full-width button, messages in plain words, and answers kept for a week in the visitor's own browser until they are sent. Afterwards the page confirms and can show what was sent. A form that is not open yet, closed, over or missing says which of these it is.

**Old forms** (`src/forms/formModel.js`): the three stored shapes (switches, a list of fields, blocks) and the settings of team forms are converted when read. Opening and publishing write nothing to the stored form. Editing writes only what was edited.

**Old addresses** under `/dashboard/templates/` lead to the matching new page.

**How it is tested** (`e2e/forms.spec.js`, `server/tests/forms.test.js`): each template goes from start to an answer sent at 360 px wide. Four forms in old shapes are opened, compared with what is stored, published and answered. The tests that depend on dates also pass in the time zones of India and Auckland. Five parts of the code were broken on purpose, and a test failed for each.

**Bugs found and fixed on the way**

- Someone who had seen a form as "closed" could keep seeing that after it was opened again, because browsers may store that answer.
- The email about a new answer listed internal names of questions. It now uses the words of the form.
- A department list edited as a question was still checked against the old setting of the team form.

**Changed on the server:** see [the API list](../../backend/api_specs.md). No Supabase change is needed.

**Removed:** seven pages, their parts and styles, and the `zod` package, which only they used.

**Left open, on purpose**

- Uploading a file and choosing several answers are not offered, because answers of that kind cannot be stored yet. Old forms that contain such a question leave it out for visitors.
- Deleting a form does not delete its answers. The dialog says so.
- Styling of single questions and patterns for answers never had an effect. They are no longer offered, and stay stored.
- Sending the email about a new answer from a real account was not tried here.
- Not yet tried by a person using a screen reader or on a real phone.


---
[Back to the plan index](../README.md)
