# Heatwave tracker

A web app that shows people in Nigeria how hot it will feel today, when it is safe to be outside, and how far today is from the 30-year normal during El Niño. It is an entry in the AWS "Amplify Your Ideas" hackathon under **#social-good**.

- Repo: https://github.com/Ainaganiu/elnino_tracker
- Architecture and security plan: `plans/`
- Interface design: https://claude.ai/artifact/2dwm36sQbfrhK7Er9RwaVS

## Hackathon rules

Summarised from the official [Terms and Conditions](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas?tab=rules), last updated December 9, 2026 and read December 27, 2026. The official page wins if they differ, so re-read it before submitting.

### Dates (Pacific Time)

| What | When |
| --- | --- |
| Submissions open | December 7, 2026, 5:00 pm |
| **Submissions close** | **January 15, 2027, 11:59 pm** (January 16, 7:59 am in London, 8:59 am in Lagos) |
| Judging | January 16 to February 12, 2027 |
| Finalist revisions | One week, dates sent by AWS |

### Who can enter

- 18 or older, with a builder.aws.com profile.
- One entry per person or team. A team has at most 5 people and shares one prize.
- Not open to Amazon or AWS employees, their immediate family or their household.
- Not open to people living in Afghanistan, Argentina, Australia, Brazil, Brunei, Croatia, Hong Kong, Indonesia, Italy, Kuwait, Malta, Philippines, Portugal, Qatar, Thailand, Uruguay, Vietnam, Saudi Arabia, Singapore, Russia, Cuba, Iran, North Korea, Belarus, Crimea, the Donetsk or Luhansk regions, or the United Arab Emirates.
- Eligibility is checked at the finalist stage, and may need LinkedIn or similar evidence.

### What the app must be

- Built using the AWS Agent Toolkit with its AWS Amplify skill. Proof: `docs/toolkit-proof.md`.
- A web app with an AWS Amplify front end, built on the Amplify free tier (Basic plan). Don't upgrade to a paid plan without asking the user, because it may break this rule.
- Original and never published before.
- Live at a public URL that both human judges and the AI scoring system can open.

### What the submission must include

- [ ] Live public URL on AWS Amplify
- [ ] Public GitHub repo with the app code, a README and an OSI-approved open source licence
- [ ] Demo video under 3 minutes, public on YouTube, Vimeo, Facebook Video or Youku
  - [ ] Says out loud that it was made for the AWS Amplify your Ideas Competition
  - [ ] Description starts with `#AWSAmplifyCompetition`
  - [ ] No third-party trademarks, copyrighted music or other material without permission
- [ ] Article of at least 500 words on AWS Builder Center, covering:
  - [ ] An overview: why it matters and what problem it solves
  - [ ] A key insight or "aha" moment
  - [ ] A tip or resource for other builders
  - [ ] What was learned and what we would do differently
  - [ ] The cost of running the app
  - [ ] The app category
  - [ ] Links to the live app, repo and video
- [ ] Tagged `#social-good`

### Ship gate (pass or fail)

An app that is not live and reachable when evaluated is not judged at all. Keep it up from submission through at least February 12, 2027. On the Basic plan, using up the monthly allowance can stop the site or pause the backend, and a backend unused for 7 days is paused.

### Judging

Four criteria, 25% each: technical innovation and originality (also the tie-breaker), craft and execution, usefulness and impact, creativity and storytelling. AI and human review picks 100, AWS experts cut that to 50 finalists, then pick a champion and a runner-up in each of the five categories.

### Other terms

- We keep ownership, and the repo may be used by others under its licence.
- We must have the rights to everything submitted. Credit open data where its licence asks for it (see Data sources).
- Nothing illegal, offensive or harmful, and nothing that infringes others' rights.
- Entries can be disqualified for a late submission, a failed technical requirement or misrepresentation, even after winners are announced.

## Building with Amplify

- This is an Amplify **Gen 3** app (`amplify.jsonc`, `aws amplifygen3`). Load the `aws-core:aws-amplify` skill before Amplify work. Don't use Gen 2 tools (`ampx`, `defineAuth`, Cognito, DynamoDB).
- Region: `eu-west-2`, for the app and Bedrock.
- Deploys run through GitHub Actions. The user runs any step that creates AWS resources.
- Previews are only for pull requests labelled `preview`. The preview database uses the live site's free allowance, so end previews after use (`scripts/setup-aws.sh end-previews`).
- Docker isn't installed on the main dev machine, so `aws amplifygen3 local run` doesn't work there. `tests/schema.test.ts` runs the migrations on an in-process Postgres instead.
- Schema changes are new files in `migrations/`, each with its reversal in `db/rollback/`. Once a migration has been deployed, never edit it.

## Commands

- `npm test`: heat logic, data sources, and database access rules
- `npm run typecheck`, `npm run lint`, `npm run build`
- `node scripts/build-normals.mjs`: rebuilds `src/data/ng-places.json` (takes over 2 minutes because of a rate limit)

## Product rules

- Health text is general advice. No diagnosis, medicine doses or emergency triage: point to a health worker, and to 112 for danger signs.
- Store locations coarsely: about 1 km for saved places, about 100 m for reports. Reports expire after 24 hours.
- The AI assistant asks for confirmation before it saves anything, and gets no names or contact details.
- Visitors never sign in and have no accounts (decided December 27, 2026; replaces the sign-in and email stories in `plans/`). Sign-in exists only for moderators, at `/team`. Keep sign-up closed: every account can remove reports.
- Alerts go out on WhatsApp through AWS End User Messaging. People opt in by sending a pre-filled WhatsApp message and opt out by replying STOP. Email alerts go out through Amazon SES (added December 27, 2026): people confirm by a link before the address is saved, and every email has a stop link. Never put an address in a URL or a log.
- First aid text follows CDC/NIOSH, NHS and WHO guidance (sources in `src/app/first-aid/page.tsx`). Check them before changing it.
- A saved forecast is shown offline only on its own day.
- The app is in English only (decided December 27, 2026).
- Never write "stay out of the sun". The levels read "Fine to be out", "Take it slow", "Extreme heat warning" (39° and up) and "Dangerous heat" (46° and up).
- White, blue and black interface, with red (`#d0021b`) only for danger. Always pair colour with words.

## Data sources

| Source | Used for | Terms |
| --- | --- | --- |
| Open-Meteo | Forecast, place search | Free for non-commercial use, credit required |
| NASA POWER | 1991 to 2020 averages | Credit NASA POWER |
| NOAA CPC | El Niño index | Public data |
| geoBoundaries (GRID3) | State boundaries | CC BY 4.0, credit required |
| OpenStreetMap | Places on the map, local areas | ODbL, credit required |
