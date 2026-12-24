# Phase 10: Settings, sign-in and legal pages

**Goal:** Calm, predictable pages that explain what happens to your data.

**Status:** done, checked on 24 December 2026. The legal text waits for the owner's approval.

## Research behind it

- [Apple Design Awards 2026](https://developer.apple.com/design/awards/): Guitar Wiz was praised for larger text, contrast and screen reader support.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): Actions in predictable places.
- [Primer, saving](https://primer.style/ui-patterns/saving) and [Grafana, saving](https://grafana.com/developers/saga/patterns/save/): One way of saving per page. A choice saves at once; text that is typed gets a button.
- [Material, dark theme](https://m2.material.io/design/color/dark-theme): Dark grey, not black; higher surfaces are lighter; softer accents.
- [OWASP, forgotten password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) and [OWASP, authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html): The same answer whether or not an account exists; length matters more than special characters.
- [Supabase, resetPasswordForEmail](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail) and [Supabase, a reset link that only signs in](https://supabase.com/kb/troubleshooting/password-reset-link-logs-user-in-without-prompting-for-a-new-password-e51b22): The app itself must ask for the new password.
- [ICO, privacy notice](https://ico.org.uk/for-organisations/advice-for-small-organisations/privacy-notices-and-cookies/how-to-write-a-privacy-notice-and-what-goes-in-it/), [Google API user data policy](https://developers.google.com/terms/api-services-user-data-policy), [Gmail API policy](https://developers.google.com/workspace/gmail/api/policy) and [Gemini API terms](https://ai.google.dev/gemini-api/terms): What a privacy text has to say, and the "Limited Use" sentence that Google asks for.
- [Smashing Magazine, dangerous actions](https://www.smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces/), [Cloudscape, delete with confirmation](https://cloudscape.design/patterns/resource-management/delete/delete-with-additional-confirmation/) and [Vercel Geist, destructive action](https://vercel.com/geist/destructive-action-modal): Name what is lost, ask for something typed, keep the safe button first.

## Pages

| Page | Today | Becomes |
|:--|:--|:--|
| [Sign in](../screenshots/login.webp) `/login` | Poppins font used only here and on Welcome; no page heading | Same card, shared fonts and buttons, a real heading, password reset link checked |
| [Privacy policy](../screenshots/privacy.webp) `/privacy` | Dated August 2026 although the calendar text changed on 23 December 2026; claims "military-grade" encryption | Reading layout, correct date, plain claims |
| [Terms](../screenshots/terms.webp) `/terms` | Same layout as privacy | Reading layout |
| [Profile](../screenshots/settings_profile.webp) `/dashboard/settings/profile` | No page heading; example surname looks like data | Shared settings layout |
| [Departments](../screenshots/settings_departments.webp) `/dashboard/settings/departments` | Needs a separate Save click | Saves as you go, with undo |
| [Email accounts](../screenshots/settings_email.webp) `/dashboard/settings/email` | Real sending not yet tested on the live site | Guided setup with a test email |
| [AI settings](../screenshots/settings_ai.webp) `/dashboard/settings/ai` | "GenAI Client Keys" wording | Plain words, a "Test key" button |
| [Integrations](../screenshots/settings_integrations.webp) `/dashboard/settings/integrations` | "More Integrations - Coming Soon" card has nothing behind it; Cloudinary is server detail | Only real connections, each with a status and last sync |
| [Appearance](../screenshots/settings_appearance.webp) `/dashboard/settings/appearance` | Only a Demo mode switch | Theme, density and reduced motion |
| [Security](../screenshots/settings_security.webp) `/dashboard/settings/security` | Three dangerous actions look alike | Clear steps, data export beside deletion |

## Work

- [x] One settings layout with a heading and a save rule: small changes save at once, with undo
- [x] Appearance: theme, density and reduced motion; dark theme built from the tokens
- [x] Integrations: only real connections, with status and last sync
- [x] Security: export before delete; the three dangerous actions clearly different
- [x] Sign-in: heading, password reset, clear errors
- [x] Privacy and Terms: reading layout, and a check that each sentence is true

## Done when

- [x] Dark theme passes the same contrast test
- [x] Each connection shows its true status

## Tests

- Existing settings and account tests
- Accessibility test in both themes
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Legal text needs the owner's approval. It is not legal advice.

## Results

Checked on 24 December 2026 on this project's local test setup, with stand-ins for Google and Supabase.

| Check | Before | After |
|:--|:--|:--|
| Backend tests | 443 pass | 452 pass |
| Browser tests | 131 pass | 146 pass |
| Lint | 0 errors, 12 warnings | 0 errors, 11 warnings |

Screenshots: [before and after](../screenshots/phase-10-before-after.webp), [dark theme](../screenshots/phase-10-dark.webp), [details](../screenshots/phase-10-details.webp), [phone](../screenshots/phase-10-phone.webp). "Before" and "after" use different test accounts, so their data differs.

**Saving** (`src/settings/`): choices save at once, and a message offers Undo. If saving fails, the page shows the old value again and says why. Undoing an older department change keeps the newer ones. Text such as a name or a key has its own button.

**Appearance** (`src/utils/appearance.js`, `src/styles/tokens.css`): light, dark or like the device; comfortable or compact; normal or less motion. The choice is kept in this browser and applied before the first paint. The form pages that visitors see, emails and paper stay light.

**Contrast:** the accessibility test finds no text below the WCAG AA contrast on 30 dashboard pages in the dark theme (1280 px, compact), nor on the settings, sign-in and legal pages in both themes at 360 px.

**Connections** (`src/components/Connection.jsx`): each shows one of Connected, Needs attention, Not checked, Not connected or Not set up. The state comes from the server, which asks Google whether the Drive access still works. Calendar shows its last update, Drive its last saved file.

**Email accounts** (`src/settings/EmailSection.jsx`, `server/utils/googleSender.js`): connect with Google, or use an app password. "Send a test" sends an email to your own address, and the row keeps the result of the last test.

**AI settings** (`src/settings/AISection.jsx`): how sure a suggestion must be is now kept on the server and really used. "Test key" asks Google one tiny question.

**Security** (`src/settings/SecuritySection.jsx`, `DeleteDialog.jsx`): password, ways to sign in, signing out here or everywhere, a download, and deletion in three steps: read, type your email address, enter the code from the email. The download is offered in the first step.

**Sign-in** (`src/account/`): one page for signing in, a new account and a forgotten password. A reset link now asks for a new password. An expired link says so. New passwords need at least 12 characters; existing ones keep working.

**How it is tested** (`e2e/settings.spec.js`, `server/tests/account.test.js`): saving and undo, a failed save, a key that works and one that does not, a sender that works and one that is refused, every state of a connection, both themes, a forgotten password, and deleting an account. Four parts of the code were broken on purpose, and tests failed for each.

**Bugs found and fixed on the way**

- **Private answers went to the wrong mailbox.** When the owner of a form had not connected a sender, the server mailed the answers of visitors to its own mailbox. They now go to the owner's own address, or nobody gets an email. The answers themselves are always in the owner's account.
- The setting for how sure the AI must be changed nothing on the server.
- A password reset link signed people in without asking for a new password.
- The download and the deletion left out several kinds of data. Both now read the same list (`server/utils/userData.js`) and say when a part failed.
- Google Drive said "connected" even after the access was taken back at Google.

**Removed on purpose:** Demo mode; the Cloudinary and "Coming soon" cards; "Clear this tab", because a reload does the same; the time zone field, because nothing used it.

## Where each legal sentence was checked

This compares the text with the code. It is not legal advice.

| The privacy policy says | Checked in |
|:--|:--|
| Email, name and photo of the account | `server/index.js` (`/api/user/profile`), `src/app/useSession.js` |
| What is kept, and that everything can be downloaded or deleted | `server/utils/userData.js` |
| Answers go to the person who made the form | `server/utils/emailService.js`, `server/tests/emailService.test.js` |
| Unsent answers stay in the visitor's browser | `src/forms/answers.js` |
| Calendar: read only, shared meetings, every 15 minutes | `server/utils/googleCalendar.js` (`calendar.events.readonly`), `server/utils/calendarSync.js`, `server/scheduler.js` |
| Calendar events do not go to an AI | `server/utils/calendarSync.js` compares words and never calls `geminiClient.js` |
| Drive: only files made by LedgerAI | `server/utils/googleDriveOAuth.js` (`drive.file`) |
| Gmail: send only | `server/utils/googleSender.js` (`gmail.send`) |
| Disconnecting deletes the access key | `server/utils/googleCalendar.js`, `googleDriveOAuth.js`, `DELETE /api/email/accounts/:id` |
| What Gemini gets, and when | `server/utils/aiClassifier.js`, `server/utils/kbAsk.js`, `POST /api/meetings` |
| Who else handles data | Every outside address in `src/` and `server/` was listed. This is how the video rooms at meet.jit.si were found and added |
| Access keys and mail passwords are encrypted | `server/utils/crypto.js` |
| Applications are encrypted in the applicant's browser | `src/utils/portalCrypto.js`, `src/pages/StudentPortal.jsx` |
| What stays in the browser | Every use of the browser's storage in `src/` was listed |
| The own Gemini key is not stored on the server | `server/routes/account.js`, `src/utils/geminiKey.js` |
| No cookies for advertising | No code sets a cookie, and no tracking script is loaded |

**The owner has to check these, because code cannot:** that no provider was forgotten, the promise to tell people about important changes, "not for children under 16", the wording on liability, and whether the law asks for a full name and address of the operator or a governing law.

**Still open**

- The legal text needs the owner's approval.
- Nothing was tried with the real Google, Gemini or Supabase. On the live site, Google's consent screen may need the permission to send email (`gmail.send`), Supabase must allow `/dashboard` as an address for reset links, and "manual linking" must be on in Supabase to add a second way to sign in.
- The private keys of recruiter access codes stay in the browser after an account is deleted. They open nothing by then.
- The old senders with OAuth keys pasted by hand keep working, but new ones use "Connect with Google".


---
[Back to the plan index](../README.md)
