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

For each page: opens, shows the account's own data, main action works, still there after a reload, works on a phone.

| Page | Address | Opens | Own data | Action | Reload | Phone | Date |
|:--|:--|:-:|:-:|:-:|:-:|:-:|:--|
| Landing | `/` | | | | | | |
| Sign in | `/login` | | | | | | |
| Welcome | `/welcome` | | | | | | |
| Privacy policy | `/privacy` | | | | | | |
| Terms | `/terms` | | | | | | |
| Email preferences | `/unsubscribe` | | | | | | |
| Public form | `/form/:title/:id` | | | | | | |
| Recruiter flow | `/recruiter` | | | | | | |
| Candidate flow | `/candidate-flow` | | | | | | |
| CSV analytics | `/analytics` | | | | | | |
| Home | `/dashboard` | | | | | | |
| Command Center | `/dashboard/command-center` | | | | | | |
| Attribution queue | `/dashboard/attribution` | | | | | | |
| Live timer | `/dashboard/live-ticker` | | | | | | |
| Time budgets | `/dashboard/budgets` | | | | | | |
| Alerts | `/dashboard/alerts` | | | | | | |
| Calendar | `/dashboard/calendar` | | | | | | |
| Projects | `/dashboard/projects` | | | | | | |
| Teams | `/dashboard/teams` | | | | | | |
| Sourcing | `/dashboard/sourcing` | | | | | | |
| Meet | `/dashboard/meet` | | | | | | |
| Student template | `/dashboard/templates/student` | | | | | | |
| Employee template | `/dashboard/templates/employee` | | | | | | |
| Team template | `/dashboard/templates/team` | | | | | | |
| Drafts | `/dashboard/templates/drafts` | | | | | | |
| Active forms | `/dashboard/templates/active` | | | | | | |
| Scheduled forms | `/dashboard/templates/scheduled` | | | | | | |
| Preview Studio | `/dashboard/templates/studio` | | | | | | |
| Email | `/dashboard/email-automation` | | | | | | |
| Email body | `/dashboard/templates/email-body` | | | | | | |
| Bulk campaign | `/dashboard/bulk-campaign` | | | | | | |
| Roster Studio | `/dashboard/roster-studio` | | | | | | |
| Files | `/dashboard/files` | | | | | | |
| Sent | `/dashboard/sent` | | | | | | |
| Schedule | `/dashboard/schedule` | | | | | | |
| Recruiting analysis | `/dashboard/analysis` | | | | | | |
| Template analytics | `/dashboard/template-analytics` | | | | | | |
| Reports | `/dashboard/reports` | | | | | | |
| Export | `/dashboard/export` | | | | | | |
| Knowledge base | `/dashboard/knowledge-base` | | | | | | |
| Profile | `/dashboard/settings/profile` | | | | | | |
| Departments | `/dashboard/settings/departments` | | | | | | |
| Email accounts | `/dashboard/settings/email` | | | | | | |
| AI settings | `/dashboard/settings/ai` | | | | | | |
| Integrations | `/dashboard/settings/integrations` | | | | | | |
| Appearance | `/dashboard/settings/appearance` | | | | | | |
| Security | `/dashboard/settings/security` | | | | | | |

---
[Back to the plan index](./README.md)
