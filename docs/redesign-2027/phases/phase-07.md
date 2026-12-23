# Phase 7: Forms

**Goal:** One builder and one list, and a public form candidates trust.

**Status:** not started

## Research behind it

- [Attio](https://attio.com): One consistent surface instead of several tools.
- [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/): Offer templates when there is nothing yet.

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

- [ ] Make Preview Studio the single builder; Student, Employee and Team become starting templates
- [ ] Merge Drafts, Active and Scheduled into one "Forms" list with filters; old addresses open the matching filter
- [ ] Show response counts instead of an empty picture of the form
- [ ] Redesign the public form: phone first, clear errors, progress is kept, clear confirmation
- [ ] Fix overlapping labels in the preview

## Done when

- [ ] Old saved forms open and publish without changes
- [ ] The public form can be completed on a 360 px phone

## Tests

- Existing publish-and-submit test for all three templates
- New: a form saved before this phase still opens
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Old forms have different shapes. Convert when reading; never rewrite stored forms.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
