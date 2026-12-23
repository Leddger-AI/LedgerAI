# Phase 10: Settings, sign-in and legal pages

**Goal:** Calm, predictable pages that explain what happens to your data.

**Status:** not started

## Research behind it

- [Apple Design Awards 2026](https://developer.apple.com/design/awards/): Guitar Wiz was praised for larger text, contrast and screen reader support.
- [Linear design refresh](https://linear.app/now/behind-the-latest-design-refresh): Actions in predictable places.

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

- [ ] One settings layout with a heading and a save rule: small changes save at once, with undo
- [ ] Appearance: theme, density and reduced motion; dark theme built from the tokens
- [ ] Integrations: only real connections, with status and last sync
- [ ] Security: export before delete; the three dangerous actions clearly different
- [ ] Sign-in: heading, password reset, clear errors
- [ ] Privacy and Terms: reading layout, and a check that each sentence is true

## Done when

- [ ] Dark theme passes the same contrast test
- [ ] Each connection shows its true status

## Tests

- Existing settings and account tests
- Accessibility test in both themes
- All existing backend tests, browser tests, lint and build still pass

## Watch out for

Legal text needs the owner's approval. It is not legal advice.

## Results

*Filled in when the phase is finished: pull request, screenshots, measurements and anything left open.*


---
[Back to the plan index](../README.md)
