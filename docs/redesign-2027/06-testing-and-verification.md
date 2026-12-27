# 06. Testing and verification

## Every pull request

| Check | Command | Passes when |
|:--|:--|:--|
| Code rules | `npm run lint` | No errors |
| Backend | `npm test --prefix server` | All pass |
| Browser | `npm run test:e2e` | All pass, on every dashboard page |
| Build | `npm run build` | No errors, and no page over its size limit |
| Speed | Part of the browser tests | Web Vitals goals on landing, Today, Sourcing and a form (lab) |
| Unused code | Part of `npm run lint` | No unused colours, styles or packages |
| Real data | Added in phase 0 | No mock or placeholder values in `src/` |
| Look | Screenshots at 1440, 768 and 390 px, empty and filled account | Owner approves |

## What automated tests cannot prove

Browser tests use stand-ins for Supabase and Google. These need a real account on the live site: Google and GitHub sign-in, email delivery, Drive, Calendar and avatar upload.

## Live checklist (phase 14)

The pages as they are now. The older addresses lead to them. The browser tests open every page below, except that sign-in, email, Google and the photo are stand-ins there. This list is for the live site with real accounts.

"Seen live" was filled in on 25 December 2026 without an account. The other boxes need the owner: page opens, shows your own data, the action works, it is still there after a reload, and it works on a phone.

### Without an account

| Page | Address | What to do | Seen live | Owner |
|:--|:--|:--|:-:|:-:|
| Landing | `/` | Try the encryption box, follow every link | yes | |
| Sign in | `/login` | A wrong password is explained; Google button leads to Google | yes | |
| Privacy policy | `/privacy` | Read | yes | |
| Terms | `/terms` | Read | yes | |
| Email preferences | `/unsubscribe` | Opens; nothing was unsubscribed | yes | |
| Apply with a code | `/apply` | A wrong link is explained | yes | |
| Public form | `/form/…` | Send an answer to your own form |  | |
| Private application | `/apply/<code>` | Apply with a second account, then read it under Private applications |  | |

### With the owner's account

| Page | Address | What to do | Works | Phone | Date |
|:--|:--|:--|:-:|:-:|:--|
| Today | `/dashboard` | The next steps match your week | | | |
| Alerts | `/dashboard/alerts` | Resolve one, then undo | | | |
| Time overview | `/dashboard/command-center` | The person-hours match your calendar | | | |
| Calendar | `/dashboard/calendar` | Add a real meeting; connect Google Calendar | | | |
| Attribution queue | `/dashboard/attribution` | Give a meeting its project | | | |
| Live timer | `/dashboard/live-ticker` | Time a meeting and save it | | | |
| Time budgets | `/dashboard/budgets` | Set a limit for one project | | | |
| Projects | `/dashboard/projects` | Add your real projects | | | |
| Team | `/dashboard/teams` | Add one person | | | |
| Sourcing | `/dashboard/sourcing` | Move a candidate, write a note | | | |
| Private applications | `/dashboard/applications` | Make a link, keep the key file | | | |
| Interviews | `/dashboard/meet` | Connect Google Meet, plan one with yourself, join, record two minutes, end it, read the transcript, cancel another one | | | |
| Forms | `/dashboard/forms` | Publish and end one | | | |
| Form builder | `/dashboard/forms/builder` | Make a form and open its link | | | |
| Emails | `/dashboard/email` | Send one to your own address | | | |
| Scheduled emails | `/dashboard/schedule` | Plan one to your own address, see when it arrives | | | |
| Sent | `/dashboard/sent` | The email is listed as sent | | | |
| Roster Studio | `/dashboard/roster-studio` | Open an older sheet, change and save it | | | |
| Files | `/dashboard/files` | Export one to Google Drive | | | |
| Recruiting analysis | `/dashboard/analysis` | The numbers match Sourcing | | | |
| Form analytics | `/dashboard/template-analytics` | The answers are counted | | | |
| Reports | `/dashboard/reports` | Print one | | | |
| Export | `/dashboard/export` | Download one and open it | | | |
| Knowledge base | `/dashboard/knowledge-base` | Add a document and ask a question, with a Gemini key | | | |
| Profile | `/dashboard/settings/profile` | Upload a photo | | | |
| Departments | `/dashboard/settings/departments` | Add one | | | |
| Email accounts | `/dashboard/settings/email` | Connect your Gmail address | | | |
| AI settings | `/dashboard/settings/ai` | Check your Gemini key | | | |
| Integrations | `/dashboard/settings/integrations` | Connect Google Drive | | | |
| Appearance | `/dashboard/settings/appearance` | Change the density | | | |
| Security | `/dashboard/settings/security` | Sign out and in again, once with GitHub | | | |
| Server status | `/dashboard/settings/server` | Needs `ADMIN_EMAILS` on Render | | | |

---
[Back to the plan index](./README.md)
