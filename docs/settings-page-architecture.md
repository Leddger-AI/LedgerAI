# Settings pages

> Rewritten on 24 December 2026 ([phase 10](redesign-2027/phases/phase-10.md)).

`src/SettingsView.jsx` shows one section per address, `/dashboard/settings/<name>`, with one heading and one layout. The menu of the dashboard links to each.

| Section | File in `src/settings/` | What it does |
|:--|:--|:--|
| Profile | `ProfileSection.jsx` | Name and photo |
| Departments | `DepartmentsSection.jsx` | The list offered on the Team page |
| Email accounts | `EmailSection.jsx` | Senders, with a test email. The dialog is `src/email/SenderStep.jsx` |
| AI settings | `AISection.jsx` | When to ask, and your own Gemini key |
| Integrations | `IntegrationsSection.jsx` | Google Calendar and Drive, each with its true state |
| Appearance | `AppearanceSection.jsx` | Theme, density, motion |
| Security | `SecuritySection.jsx`, `DeleteDialog.jsx` | Password, ways to sign in, signing out, download, deletion |

## How saving works

- A choice saves at once. `saveAtOnce.js` shows the new value, saves it, and offers Undo. If saving fails, the old value comes back with the reason.
- Departments are a list, so Undo takes back one change and keeps the ones made after it. Saves wait for each other.
- Typed text (name, key, password) has a button.

## Appearance

- The choice is in `localStorage` under `appearance`: `{ theme, density, motion }`.
- `index.html` sets `data-theme`, `data-density` and `data-motion` on `<html>` before the first paint. `src/utils/appearance.js` keeps them right afterwards.
- Colours are only in `src/styles/tokens.css`. Both themes define the same names, so a component never asks which theme is on.
- Theme and density apply to the dashboard, sign-in and legal pages. `data-theme="light"` on an element keeps that part light: the form a visitor sees, an email, a roster sheet. Paper is always light.

## Shared state of a connection

`src/components/Connection.jsx` has the words and colours. A state that could not be checked says "Not checked" instead of guessing.

The endpoints are in [settings API](./settings-api-reference.md).
