# Phase 11: Recruiter and candidate flow

**Goal:** The encrypted application works end to end and looks like the same product.

**Status:** done, checked on 24 December 2026.

## Research behind it

- [Ashby](https://www.ashbyhq.com): A calm candidate experience.
- [Oura](https://ouraring.com): Warmth builds trust with personal data.
- [USENIX Security 2024, recovery codes](https://www.usenix.org/conference/usenixsecurity24/presentation/h%c3%b6ltervennhoff), a study with 281 people: many do not understand that the provider cannot restore encrypted data. So the page says in plain words that nobody can open an application without the key, not even LedgerAI.
- [Proton, recovery file](https://proton.me/uk/blog/data-recovery-end-to-end-encryption) and a [discussion at Element](https://github.com/element-hq/element-web/issues/15416): Make the backup as early as possible. So the key file comes before the link can be shared.
- [WebKit](https://webkit.org/?p=14403), [MDN](https://developer.mozilla.org/docs/Web/API/Storage_API) and [web.dev](https://web.dev/articles/persistent-storage): A browser may delete what a site stored. The key in the browser alone is not enough.
- [GOV.UK, file upload](https://design-system.service.gov.uk/components/file-upload) and [ONS, upload](https://service-manual.ons.gov.uk/design-system/components/upload): Use the browser's own file field, say the type and size before, and give a different message for each problem.
- [OWASP, file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html): Check the content of a file, not its name or type, and limit its size.
- [SHRM on Appcast's figures](https://www.shrm.org/topics-tools/news/technology/study-job-seekers-abandon-online-job-applications): Long applications are left unfinished. [Monster](https://hiring.monster.com/resources/blog/application-black-box/), which sells hiring software, reports that 61% had an error while uploading a resume. So visitors see what is asked before they sign in, and what they typed stays when something fails.
- [allow-unique-origin](https://github.com/shhnjk/allow-unique-origin) and [Mozilla bug 1971140](https://bugzilla.mozilla.org/show_bug.cgi?id=1971140): A file opened inside the site can get the rights of the site. So a resume is saved to the computer and never opened in the page.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Recruiter flow](../screenshots/recruiter.webp) `/recruiter` | "Request Resume" switch does nothing for candidates; preview shows a made-up address; 134 inline styles; dark theme | Moves into the dashboard look; every switch works |
| [Candidate flow](../screenshots/candidate-flow.webp) `/candidate-flow` | No resume upload; dark theme; "Student" wording for every candidate | Same form style as the public form |
| [CSV analytics](../screenshots/analytics.webp) `/analytics` | Empty unless a CSV was just uploaded on another page; overlaps Recruiting Analysis | Merge into Recruiting Analysis |

## Work

- [x] Move the recruiter page into the dashboard frame and replace its 134 inline styles
- [x] Build resume upload: PDF only, size limit, encrypted in the browser like the other answers
- [x] Show the recruiter the real link and code
- [x] Use "candidate" instead of "student"
- [x] Merge the CSV analytics page into Recruiting Analysis; redirect the old address

## Done when

- [x] Each switch changes what the candidate sees
- [x] The server never receives a readable resume

## Tests

- Existing encrypted application test extended with a PDF
- File that is too large or not a PDF is refused
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Losing the browser key means losing the applications. A key backup step was added: see Results.

## Results

Checked on 24 December 2026 on this project's local test setup, with stand-ins for Google and Supabase.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 452 pass | 462 pass |
| Browser tests | 146 pass | 151 pass |
| Lint | 0 errors, 11 warnings | 0 errors, 10 warnings |

Screenshots: [before and after](../screenshots/phase-11-before-after.webp), [details](../screenshots/phase-11-details.webp), [phone](../screenshots/phase-11-phone.webp). "Before" and "after" use different test accounts, so their data differs.

**Private applications** (`src/pages/ApplicationsPage.jsx`, `src/applications/`): the recruiter page is now `/dashboard/applications`, in the group Hiring. A link has a name, a message and seven switches. Beside them stands the form a candidate gets, made from the same code as the real one. A link that is already shared can be changed, closed or deleted.

**The key comes first:** after "Create link" the page asks for one thing, to save the key file. Only then it shows the real link and code. On another computer the applications are locked until the file is loaded there.

**The candidate's page** (`src/pages/ApplyPage.jsx`): `/apply/<code>` looks like the public forms. It shows what will be asked before signing in, and signing in leads back to it. Name and email address are always asked; before, the recruiter could not see who had applied. A candidate can change an application or take it back.

**Resume** (`src/forms/pdf.js`, `src/utils/portalCrypto.js`, `server/routes/applications.js`): a PDF of at most 2 MB, checked by its content and encrypted in the browser. The server keeps the encrypted bytes and their size. The recruiter's browser opens the file, checks again that it is a PDF, and saves it.

**CSV analytics:** Recruiting analysis and Sourcing have "Add from a file". The people in an Excel or CSV file become candidates, so they count in the same steps. Somebody who was already hired when they were added does not count in the time to hire. Other columns are kept as a note.

**How it is tested** (`e2e/applications.spec.js`, `server/tests/applications.test.js`): the whole way of an application with a resume, byte for byte, with a look at what leaves the browser and what the server gives back; every switch; wrong and too large files; the key file on a second computer; closing, deleting and taking back; applications from the old form; hostile content; a file with candidates. Ten parts of the code were broken on purpose, and tests failed for each.

**Bugs found and fixed on the way**

- A candidate who had to sign in first landed on the dashboard and lost the link.
- The page for recruiters asked GitHub about a candidate without being told to. GitHub is now asked only when the button is pressed.

**Removed on purpose:** the old recruiter, candidate and CSV pages, the photo field, and the chart library Recharts, which nothing else used.

**What the server still knows:** which account applied, to which link, when, and how large the application is. The privacy policy says so.

**Still open**

- The privacy policy has four changed passages. **The owner has to approve them.**
- Encryption protects against somebody who reads the database. It does not protect against a changed version of the site, or a server that hands out another key.
- An encrypted file cannot be checked for viruses. The page says so beside the button.
- Resumes are limited to 2 MB because the free database plan has little room.
- Links made before this phase show "Key not saved" until their key file is saved once.


---
[Back to the plan index](../README.md)
