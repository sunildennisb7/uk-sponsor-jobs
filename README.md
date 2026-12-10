# UK Sponsor Jobs

Recent UK job openings with a **role-level** Skilled Worker check. For each job it answers: *can this role, at this salary, be sponsored?* It doesn't answer whether the employer holds a licence.

**App:** https://sunildennisb7.github.io/uk-sponsor-jobs/ works on any phone or PC. On a phone, use *Add to Home Screen* to install it like an app.

## What each job shows
- **Likely SOC 2020 code** for the role, with an alternative where employers differ, and why.
- **Occupation eligibility.** Since 22 July 2025 only RQF 6+ codes (Table 1) are eligible for new applicants. For example, *Data analyst 3544* is not eligible.
- **Salary test** under both sets of rules:
  - *Experienced:* at least £41,700 and the going rate, whichever is higher.
  - *New entrant:* at least 70% of the going rate, and never below £33,400.
- **Warnings** for day-rate/IR35 contracts, security-clearance requirements, and ads that say “no sponsorship”.
- **Copy question for employer** writes a short message asking which SOC code they'd use.

The rules are in `scripts/eligibility.mjs`, taken from the Immigration Rules, Appendix Skilled Occupations (updated 30 Nov 2026). Update `SOC` and `RULES` there when the rules change.

## Sources
| Source | Key needed | Notes |
|---|---|---|
| Reed API | `REED_API_KEY` | Free at https://www.reed.co.uk/developers/jobseeker |
| Adzuna API | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Free at https://developer.adzuna.com. Pulls in listings from many other boards |
| Company career pages | none | Greenhouse / Lever / Ashby / SmartRecruiters / Recruitee / Workable / Pinpoint, read automatically: edit `config/companies.json` |
| SAP employers (Accenture, Deloitte, PwC, KPMG, EY, Capgemini, IBM, NTT DATA, SAP…) | — | Their sites (Workday / in-house) block automated reading, so the SAP, IAM and Power BI tabs show one-tap links (`careerLinks` and `linkGroups` in `config/companies.json`) |
| UKVI sponsor register | none | Used only for the “show jobs likely to sponsor” filter |
| LinkedIn, Indeed, Totaljobs, CV-Library, Find a job | — | Their terms don't allow automated collection, so the app shows one-tap searches filtered to the last 24h |

Add keys under **Settings → Secrets and variables → Actions → New repository secret**, then run **Actions → Refresh jobs → Run workflow**.

## Keywords
Edit `config/keywords.json` on GitHub to change what is fetched. Saving it triggers a refresh. Keywords added in the app (“+ Add keyword”) filter the collected jobs on that device straight away.

## Schedule
- Jobs refresh every 2 hours (Adzuna twice a day, to stay within its free quota).
- At about 06:30 UTC a **daily digest** issue is posted. GitHub emails it to you. Check *Settings → Notifications* on GitHub if it doesn't arrive.
- **Extra email recipients:** the digest is also emailed to the addresses in the `ALERT_EMAILS` secret (comma-separated), sent from Gmail. Add three repository secrets under *Settings → Secrets and variables → Actions*: `ALERT_EMAILS`, `GMAIL_USER` (the sending Gmail address) and `GMAIL_APP_PASSWORD` (a Google app password, from myaccount.google.com/apppasswords; needs 2-Step Verification). Until they're set, the email step is skipped with a warning.

Guidance only, not legal advice. The employer chooses the SOC code, so confirm it with them.
