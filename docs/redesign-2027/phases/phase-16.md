# Phase 16: Interviews on Google Meet, and a start that waits until everything is ready

**Goal:** Hold a whole interview from LedgerAI, in the recruiter's own Google account, with a recording and a transcript if everybody agrees.

**Status:** the first part is live since 27 December 2026 ([pull request 103](https://github.com/Leddger-AI/LedgerAI/pull/103)). The second part, everything below "Second part", is built and tested, and waits for the owner's check.

## Research behind it

- [Google Meet, how many people and how long](https://support.google.com/meet/answer/7317473): A free account holds 100 people. Calls of three or more end after 60 minutes, calls of two after 24 hours. Google Workspace allows more.
- [Google Meet API, meeting spaces](https://developers.google.com/workspace/meet/api/guides/meeting-spaces): An app may make rooms in somebody's account and end their calls, and sees only the rooms it made itself.
- [Google, scopes and verification](https://developers.google.com/workspace/meet/api/guides/authenticate-authorize): `meetings.space.created` is a "sensitive" permission. Until Google has checked the app, people see a warning and at most 100 can connect.
- [Chrome, recording a tab](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture): An extension may record a tab only after a person pressed its button there.
- [Whisper](https://github.com/openai/whisper) through [transformers.js](https://huggingface.co/docs/transformers.js): Speech becomes text inside the browser, so nobody else hears the interview.
- [W3C, pause, stop, hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html): What moves for more than five seconds should be stoppable. See the decision below.

## First part: pull request 103

- **Apply with a code** has the paper wall, fonts and cards of the rest of LedgerAI.
- **After signing in** an animation plays while the dashboard and the lists of the other pages load.
- **Animations are stickers.** The starting logo and this animation have no ground of their own. They lie on the wall texture.
- **Speed:** page code and lists are fetched ahead, pages start from the last answer and refresh, and a sign-in is checked once per 30 seconds instead of for each request.
- **CORS:** the server always accepts `https://leddger-ai.pages.dev`. Before, the new address could not reach it.
- **Example data:** one button fills every page, one takes exactly that out again. Example emails can never be sent.
- **No scroll bars** on any page; scrolling works as before.

## Second part

### Nothing can be skipped or paused

The owner's decision: the animations belong to LedgerAI, so the starting logo, the animation after signing in and the front page have no Skip and no Pause. A click or a key does not close them either.

**What it costs:** the front page no longer follows the W3C rule above for everybody. Whoever has "less motion" switched on, on the device or in LedgerAI, still gets a page that stands still. The Pause of the live timer stays, because it pauses the time and not an animation.

### The animation after signing in waits

[`src/app/Opening.jsx`](../../../src/app/Opening.jsx)

| | |
|:--|:--|
| At least | 3 seconds; half a second with less motion |
| Until | the dashboard is ready |
| At most | 20 seconds, so a slow server cannot lock anybody out |
| Words below it | Change after 2, 4, 7 and 12 seconds. A new account reads that it is being set up, everybody else that their pages are being opened |

### Google Meet instead of Jitsi

Whoever opened a room at Jitsi had to sign in there. Now each person connects **their own Google account** once, in the booking form or in Settings, and every call is made in it. Its limits are theirs. No shared account of LedgerAI is used, and none could be: its limits would then count for everybody together.

| Step | What LedgerAI does |
|:--|:--|
| Book | Makes the room, sends the invitation with a calendar file. An own link (Zoom, Teams, …) works without Google |
| Before | Says that Google ends calls of three or more after 60 minutes, if the interview is planned for longer |
| During | The call opens in its own window. Beside it stay the candidate's answers, the notes, a rating, and "End call for everyone" |
| After | Who was in the call and for how long |
| Cancel | The candidate gets an email that takes the date out of their calendar, if you wish |

**Why the call is not inside the page:** Google does not let Meet be shown inside another website. That is true for everybody, so there is a window beside it.

- **Permission:** only `meetings.space.created`. LedgerAI cannot see any call it did not make.
- **Code:** [`googleMeet.js`](../../../server/utils/googleMeet.js), [`interviews.js`](../../../server/routes/interviews.js), [`InterviewPanel.jsx`](../../../src/components/InterviewPanel.jsx), [`MeetConnection.jsx`](../../../src/components/MeetConnection.jsx)
- **Disconnecting** takes the permission back at Google only if no other connection of the same Google account is still used. Google takes back all permissions of an account at once.

### The recorder

[`extension/`](../../../extension). An extension for Chrome and Edge on a computer. People download it in Settings, Integrations.

```mermaid
sequenceDiagram
  participant P as LedgerAI (page)
  participant E as Recorder (extension)
  participant M as Google Meet
  P->>E: calls of planned interviews, nothing else
  Note over E,M: The person joins, tells everybody, presses the button
  E->>E: Does this call belong to an interview? If not, it refuses
  M->>E: picture and sound of the tab, and the microphone
  Note over E: Leaving the call ends the recording
  E->>E: saves the video into the downloads
  E->>E: writes down the words, on this computer
  E->>P: the transcript
  P->>P: saves it beside the interview, as the signed-in person
```

| Rule | How it is kept |
|:--|:--|
| Only calls of LedgerAI | Checked when the button is pressed, and once more where the recording starts |
| Nobody is recorded without knowing | A box has to be ticked for each recording. The invitation can say that it may be recorded; if it did not, the recorder says "Ask first" |
| Muted means private | While somebody is muted in Meet, their voice is neither recorded nor written down |
| The recording stays with the person | It goes into the downloads of their computer. LedgerAI gets only the words |
| No key leaves the page | The extension never gets a password or a sign-in. The page saves the transcript itself |

- **Who said what:** the microphone is "You", the sound of the call is the candidate. If several people talk on the other side, they are not told apart.
- **Languages:** 27 to choose from. The model (Whisper base) is good in English and weaker in many others. It is a help for the memory, not a record word for word.
- **First time:** the model (about 80 MB) is fetched from Hugging Face and then kept. Nothing about the interview is sent there.
- **How long it takes:** 11 seconds of speech took about 3 seconds on the machine used for testing.
- **Building it:** `npm ci --ignore-scripts && npm run build` in `extension/` writes `public/recorder/ledgerai-recorder.zip`. A test fails if the file is older than its source.

### A confirmation for people who fill in a form

A switch in the form builder, off at first. The person gets an email from the form owner's own sender that says that the answers arrived. Anybody could type a stranger's address into a form, so the email never repeats what was typed, at most three a day go to one address, and none to somebody who unsubscribed. Code: [`formConfirmation.js`](../../../server/utils/formConfirmation.js).

### Logos, and the first page of the book

- **Logos:** wherever a page names a service LedgerAI works with, its own logo stands beside the name: Google, Google Calendar, Meet, Drive, Gmail, Gemini, GitHub, Chrome and Edge. The files are in `public/brands/`, the parts in [`Brand.jsx`](../../../src/ui/Brand.jsx); they fit wherever an icon fits. They come from the free (CC0) collection [gilbarbara/logos](https://github.com/gilbarbara/logos), Gemini's star from Simple Icons, and belong to their owners. Do not recolour them.
- **The book on the front page:** its first page started to turn while the cover was still coming down, and went through it. Pages now wait until the cover is almost down (`OPENS` and `TURNS` in [`book3d.js`](../../../src/landing/book3d.js)).

## What the owner has to do before it works live

1. **Google Cloud, APIs and services:** switch on the **Google Meet API**.
2. **Google Cloud, consent page:** add the permission `https://www.googleapis.com/auth/meetings.space.created`.
3. **Google Cloud, audience:** the app must be "In production". While it says "Testing", every connection ends after seven days.

The address Google sends people back to is the one of the calendar, so nothing is added there.

## Done when

- [x] An interview can be booked, held, ended, rated and cancelled (`e2e/meet.spec.js`, `server/tests/meet.test.js`)
- [x] A call that is no interview cannot be recorded (`e2e/recorder.spec.js`)
- [x] Both sides of a call become a transcript beside the interview. Tried with the real model and a spoken sample in English; the test in the repository uses a stand-in for the model, because of its size
- [x] The loading screen waits for the dashboard (`e2e/opening.spec.js`)
- [x] The requests to Google Meet (make a call, end it, who joined) and the permission match Google's own published description of its service, read on 27 December 2026
- [x] Every logo is there (`e2e/settings.spec.js`)
- [ ] A real call with a real Google account
- [ ] A real recording in Chrome on the owner's computer, longer than a few seconds
- [ ] The extension in the Chrome Web Store, so nobody has to switch on the developer mode

---
[Back to the plan index](../README.md)
