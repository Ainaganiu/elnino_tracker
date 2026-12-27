# El Niño Heatwave Tracker: AWS-First Architecture & Security Plan

Prepared Dec 5, 2026 · Companion to the Hackathon MVP Plan · Hackathon: AWS 'Amplify Your Ideas' (#social-good)

## 1. Approach

Product scope and user stories stay as in the Hackathon MVP Plan. This plan changes how the app is built: Amplify's own services first, other AWS services where Amplify has no equivalent, and Cloudflare Free as an optional second-choice edge layer.

- **Rule:** when Amplify provides a capability, it is the first choice. Other AWS services are used only where Amplify has no equivalent, and non-AWS services only where AWS has none.
- **Provided by Amplify:** global CDN hosting, server-side compute and builds, a PostgreSQL database with a data API, user sign-in (Better Auth), a managed firewall with DDoS protection on every plan, web ACLs and custom firewall rules on Pro, preview environments, secrets and environment variables, logs, and point-in-time database recovery on Pro.
- **First-party integrations:** Amazon S3, Amazon Aurora DSQL and Amazon Bedrock. Amplify sets the environment variables and grants the app only the permissions it needs on the resource.
- **Custom integrations:** any other AWS resource or third-party service, with environment variables you define yourself. Automatic permissions are documented for S3, DSQL and Bedrock only, so plan to grant permissions for Lambda, SES, EventBridge and others yourself, and verify how.
- **No built-in equivalent found in the docs I checked:** scheduled jobs, email, SMS and WhatsApp, translation, maps and weather. These use AWS services where one exists, and Open-Meteo for weather. Verify before building.
- **Hackathon constraint:** the submission must be a web app deployed on AWS Amplify, built on the Amplify free tier (Basic plan).
- **Same account and Region:** integrations belong to one account and Region, so the app, Bedrock model and S3 bucket must sit in the same Region. Amplify picks the home Region closest to you, and a third-party summary lists Ireland, London and Stockholm among its Regions. Whether af-south-1 (Cape Town) is supported is unconfirmed.
- **Cloudflare:** an optional second-choice edge layer, never a dependency. The app must be safe and reachable without it.

## 2. Service map: Amplify first, then other AWS services

| Need | First choice | Second choice | Notes |
| --- | --- | --- | --- |
| Hosting, CDN, builds, CI/CD | Amplify Basic ($0) | Amplify Pro ($20/mo) | Basic: 5 vCPU-hours for rendering and builds together; an idle backend pauses after 7 days |
| Database, data API, access rules | Amplify PostgreSQL with row-level security | Aurora DSQL through the first-party integration if Basic database limits bite | Basic: 1 GB-month per branch; the backend pauses at 1 GiB |
| Sign-in | Better Auth (Amplify) | None needed | Phone OTP later through End User Messaging |
| Firewall and DDoS | Amplify managed firewall (every plan); web ACL and custom rules on Pro | Cloudflare Free in front of a custom domain | Basic has no custom rules |
| Rate limiting | Amplify firewall rule on Pro (5-minute window), plus app-level limits in PostgreSQL | Cloudflare Free rule (one rule, 10-second window) | App-level limits are always on |
| Bot challenge | Amplify firewall CAPTCHA rule (Pro) | Cloudflare Turnstile (free, works on Basic) | On Basic, Turnstile is what applies |
| AI assistant | Bedrock through the first-party integration, pinned to one model (Nova Lite class) | A second Bedrock model, then template answers | Billed at Bedrock rates, not in the plan price |
| AI safety filters | Bedrock Guardrails (optional) | Prompt rules and output checks in code | Guardrails billing not checked |
| Files | S3 through the first-party integration | Seed data kept in PostgreSQL | Billed at S3 rates; private bucket |
| Secrets | Amplify secrets and environment variables | AWS Secrets Manager | Secrets Manager charges per secret |
| Logs and usage | Amplify logs and usage page | AWS Budgets and Cost Anomaly Detection for dollar alerts | Logs go to CloudWatch Logs (free tier 5 GB a month); use sampling and short retention |
| Preview environments, rollback | Amplify previews with their own databases, one-step rollback | None needed | Basic allows 2 environments per app |
| Database backups | Amplify point-in-time recovery (Pro, 7 days) | Scheduled export of key tables to S3 | Basic has none |
| Scheduled jobs | EventBridge Scheduler → Lambda | GitHub Actions cron | No built-in scheduler found for the new Amplify |
| Email | Amazon SES (custom integration) | None needed; web push is free | SES sandbox: request production access early |
| SMS and WhatsApp (post-MVP) | AWS End User Messaging | Africa's Talking or Termii | Pinpoint support ends Oct 30, 2026; verify Nigeria coverage and price |
| Translation drafts | Amazon Translate at build time | Manual translation | Check Hausa, Yoruba, Igbo and Pidgin coverage |
| Read-aloud | Browser Web Speech API | Amazon Polly | African-language voices are limited |
| Maps, geocoding | Amazon Location Service with MapLibre | Leaflet + OpenStreetMap | Nigeria coverage and price not checked |
| Weather | Open-Meteo (AWS has no weather API) | WeatherAPI.com | Free tier is non-commercial |
| Audit trail | CloudTrail | None | Enable on day one |

## 3. Security design: defense in depth

### 3.1 Firewall and edge: Amplify first, Cloudflare second

**Amplify managed firewall (first choice).** Every plan, Basic included, has always-on DDoS protection and the Amplify managed firewall: a core rule set for common threats such as cross-site scripting, protection against known bad inputs such as Log4j, and the Amazon IP reputation list. Firewall request logs are available on every plan.

**What the paid plans add (Pro, $20 a month):**

- A web ACL for your app (up to 5 per account, up to 10 rules each). The plan covers it, and it is dedicated to one app.
- Custom rules: rate limiting with a 5-minute window, geographic blocking and IP matching, CAPTCHA, header insertion and custom responses, and string, SQL injection, XSS and size matching.
- Extra managed rules (admin page protection, anonymous IP lists, PHP, WordPress and SQL protections) and firewall monitoring with sampled requests.
- Pro Plus ($45) adds advanced layer 7 DDoS protection and common bot and AI-scraper control.
- Basic has none of the custom rules. For the hackathon on Basic, pair the managed firewall with the app-level limits in section 3.2 and Turnstile. Downgrading to Basic requires removing the web ACL first.

**Cloudflare Free (second choice, optional).** Use it on Basic if you want edge controls the Basic plan lacks: DDoS protection, the Free Managed Ruleset, custom rules, Bot Fight Mode, Turnstile, one rate-limiting rule (10-second window on the Free plan) and Full (strict) SSL/TLS, never Flexible, which can cause redirect loops with Amplify. Setup order from the Amplify Cloudflare guide:

1. Add the Amplify DNS records in Cloudflare as DNS only (grey cloud).
2. Wait for Amplify to verify the domain. Verification can take up to 48 hours.
3. Then switch your site records to Proxied (orange cloud).
4. Keep the certificate validation record DNS only. If it is proxied or changed, certificate renewal fails and the domain can go down.

**Limits and caveats:**

- Cloudflare only protects traffic that comes through your custom domain. The default Amplify URL stays reachable directly, so Amplify's firewall and the app-level controls in section 3.2 must stand on their own.
- Domain verification can take up to 48 hours, and the certificate validation record must stay DNS only.
- The Free plan has one rate-limiting rule and only the Free Managed Ruleset.
- On Pro, use Amplify's web ACL for rate limiting and CAPTCHA and treat Cloudflare as optional.
- Do not block countries: your users are in Africa and judges are worldwide.
- You need a domain, which has a small yearly cost (price not checked).
- Go/no-go on Dec 28: if the custom domain is not verified and tested by then, submit the default Amplify URL.

### 3.2 Application layer (Amplify / Next.js)

- On Basic, verify Turnstile tokens on the server for every protected action. On Pro, Amplify's firewall CAPTCHA rule can cover those routes.
- Per-user and per-IP rate limits stored in PostgreSQL; daily assistant cap and a global monthly AI cap with a kill switch. On Pro, Amplify's rate-limiting rule adds a second layer.
- Row-level security on every table; public read only for places and unexpired reports.
- Validate all input with a schema library; reject oversize notes; honeypot field on forms.
- Security headers: Content-Security-Policy, HSTS, X-Content-Type-Options, a strict referrer policy.
- The browser never calls Bedrock, SES or S3 admin operations directly. Everything goes through server routes.
- Cron and scheduler routes require a secret header.

### 3.3 AWS account layer

- MFA on the root user and any admin user; no long-lived access keys.
- Bedrock integration pinned to one model so the app can call only that model.
- S3 buckets private with Block Public Access on; separate buckets for seed data and user-facing images.
- Least-privilege roles for Lambda, SES and EventBridge; no wildcard permissions.
- CloudTrail on; AWS Budgets alerts at $5, $10 and $20; Cost Anomaly Detection on.
- Region fixed for the app, Bedrock and S3 (integrations must match).

### 3.4 Data and privacy

- No phone numbers or exact addresses in the MVP.
- Round locations: about 1 km for guests, about 100 m for reports.
- Send AI only risk level, profile category, area and language. No names or contact details.
- Reports expire after 24 hours; logs carry no personal data; add an account deletion route.
- Check Nigeria's data protection requirements before a public launch.

### 3.5 Safety of AI answers

- System prompt forbids diagnosis, medication dosing and emergency triage; always point to a health worker and the local emergency number for danger signs.
- Optional Bedrock Guardrails for denied topics; output check for banned phrases.
- Template answers for the common cases and when the budget cap is reached.
- Write tools always show Confirm and Cancel before anything is saved.

## 4. Request flows

- **Dashboard:** Browser → (Cloudflare) → Amplify (CloudFront → server rendering) → PostgreSQL weather cache → Open-Meteo only on a cache miss.
- **Assistant:** Browser → Turnstile → /api/assistant (sign-in, rate limit, budget check) → Bedrock (pinned model) → tool calls against PostgreSQL → answer; write actions wait for Confirm.
- **Reports:** Browser → Turnstile → API → row-level-security insert → auto-expire after 24 hours.
- **Alerts:** EventBridge Scheduler → Lambda → /api/cron (secret header) → evaluate thresholds → web push (and SES email if enabled).

## 5. Running cost

### 5.1 Known prices and limits (verify before launch)

- **Amplify plans:** Basic $0, Pro $20, Pro Plus $45 per month. Basic monthly allowances: 5 vCPU-hours of compute (server rendering and builds share it), 400 GB-hours of compute memory, 1 million CDN requests, 100 GB data transfer, 100 BCU-hours per backend, and up to 2 GB-months of database storage for the account (1 GB-month per branch). Basic also allows 2 environments per app and 1 backend capacity unit at most, and has no overage option.
- **What happens at the Basic limits:** out of compute, new builds are blocked and server-side compute pauses. Out of data transfer or CDN requests, the site stops serving until the allowance resets or you upgrade. Out of backend compute, after 7 idle days, or with a branch database at 1 GiB, the backend pauses until you run `aws amplifygen3 backend resume`, which takes a few minutes. The backend goes idle after 5 minutes without use, wakes in seconds, and idle time is not metered.
- **Pro adds:** 100 vCPU-hours of compute, 300 BCU-hours, 10 GB-months of database storage, 7-day point-in-time recovery, the firewall web ACL and custom rules, and optional overage with a cap.
- **Not in the plan price:** S3 and Bedrock (billed at their own rates), Route 53, and CloudWatch Logs (free tier 5 GB a month; use log sampling and short retention).
- **Bedrock, per 1,000 tokens** (AWS post dated May 2025; check the current page): Nova Micro $0.000035 in / $0.00014 out; Nova Lite $0.00006 / $0.00024; Nova Pro $0.0008 / $0.0032.
- **Cloudflare Free:** $0 for DNS, proxy, DDoS protection, Free Managed Ruleset, custom rules, one rate-limiting rule, Bot Fight Mode and Turnstile.
- **Open-Meteo free API:** under 10,000 calls a day, non-commercial, attribution required.
- **Not checked:** Lambda, EventBridge Scheduler, SES, End User Messaging, Translate, Polly, Location Service, Guardrails, Secrets Manager and domain prices. Look each up before you commit and record the figure in your article.

### 5.2 Monthly estimates

| Scenario | Usage assumed | Estimated total |
| --- | --- | --- |
| Build and judging | up to 300 users, 3,000 assistant turns, 30,000 uncached insights | $2 to $5 for AI, plus domain if used. Add $20 if you upgrade to Pro for judging. |
| Lagos pilot | 2,000 users, 20,000 turns, 100,000 insights | $25 to $40 (Pro plan likely needed) |
| Scale-up | 20,000 users, 200,000 turns, 1M insights | $100 to $200 before messaging, Guardrails, Location Service and paid weather |

Messaging cost = recipients x messages each x price per message. Get quotes before promising SMS or WhatsApp.

### 5.3 Cost guardrails

- Budgets alerts at $5, $10 and $20, and a monthly AI cap in the database with a kill switch.
- Cache weather (per grid cell, 60 minutes), AI insights and common answers.
- Use templates for simple advice with no model call.
- Basic gives 5 vCPU-hours for server rendering and builds together, so develop and test locally, deploy in batches, and prefer static or cached pages.
- Add a daily keep-alive request so the free-plan backend does not pause during judging, check it weekly, and keep the resume command (aws amplifygen3 backend resume) handy.

## 6. Security and operations user stories

**SEC1. Keep bots out of forms (Must)** As the operator, I want bot challenges on sign-up, reports and the assistant, so that spam and abuse do not drain the budget or mislead users.

- On Basic: Turnstile widget on those forms with server-side token verification. On Pro: Amplify's firewall CAPTCHA rule on those routes.
- Failed verification returns a clear message and logs the event (no personal data).
- Works with keyboard and screen readers.

**SEC2. Limit abuse and cost (Must)** As the operator, I want rate limits and caps, so that no one can overload the app or run up a bill.

- Per-user and per-IP limits on reports and assistant messages in PostgreSQL, with Amplify's rate-limiting rule as an extra layer on Pro.
- Daily per-user and monthly global AI caps with a kill switch that switches to templates.
- Budget alerts reach the operator by email.

**SEC3. Least-privilege AI access (Must)** As the operator, I want the AI integration to call only one approved model, so that a leak cannot reach other services.

- Bedrock integration pinned to a single model ID.
- No AWS keys in code or in the browser.
- Model ID stored in an environment variable so it can be switched safely.

**SEC4. Safe secrets (Must)** As the operator, I want secrets stored safely, so that they never appear in the repo or logs.

- API keys and scheduler secret live in Amplify secrets or environment variables.
- Repo scan in CI for committed secrets.
- Secrets rotated if exposed.

**SEC5. Account hygiene and audit (Must)** As the operator, I want a hardened AWS account, so that a stolen password does not mean a stolen project.

- MFA on root and admin users; no long-lived keys.
- CloudTrail enabled; Budgets and Cost Anomaly Detection configured on day one.

**SEC6. Privacy by design (Must)** As a user, I want the app to collect as little as possible, so that my health profile and location stay private.

- Coarse locations only; reports expire after 24 hours.
- AI calls carry no names or contact details.
- I can delete my account and data.

**SEC7. Safe AI answers (Must)** As a user, I want careful health guidance, so that the assistant never gives dangerous advice.

- No diagnosis, dosing or emergency triage; clear pointers to a health worker and emergency number.
- Denied-topic rules (Guardrails or prompt and output checks) tested with at least 20 risky prompts.
- Writes need Confirm.

**SEC8. Firewall in front of the app (Should)** As the operator, I want a firewall in front of the app, so that attacks and bot traffic are filtered before they reach it.

- Amplify's managed firewall and DDoS protection are active (every plan). On Pro, a web ACL adds rate limiting and CAPTCHA on write routes.
- Cloudflare Free is an optional second layer: records added DNS-only, verified, then proxied; certificate record stays DNS-only; SSL/TLS set to Full (strict).
- The app still works through the default Amplify URL if Cloudflare is disabled.

**SEC9. Incident readiness (Should)** As the operator, I want a short runbook, so that I can respond quickly to abuse or an outage.

- Steps for the AI kill switch, rolling back a deploy, disabling reports and resuming a paused backend.
- A weekly check during judging, with notes of what was tested.

**OPS1. Reliable scheduled jobs (Should)** As a user, I want alerts to arrive on time, so that I am warned before the heat peaks.

- EventBridge Scheduler triggers a Lambda that calls the protected cron route.
- Failures are logged and alarmed; fallback to GitHub Actions cron if Lambda setup slips.

## 7. Product stories mapped to AWS services

| Story | Services |
| --- | --- |
| A1 Find my place, A2 Save my settings | Amplify PostgreSQL, Better Auth, Location Service or Leaflet |
| B1 to B7 Heat intelligence, first-aid | Amplify server routes, PostgreSQL cache, Open-Meteo, S3 for seed data |
| C1 Risk map and list | Amplify, Amazon Location Service or Leaflet + OSM |
| C2 Cool places, C3 Reports | PostgreSQL with row-level security, S3 for the OSM seed, Turnstile |
| D1 to D4 AI assistant | Bedrock (pinned model), optional Guardrails, PostgreSQL caps |
| E1 Alerts, E3 Email | EventBridge Scheduler, Lambda, web push, SES |
| F1 to F2 Offline and lite mode | Amplify Hosting and CloudFront, S3 offline bundle |
| F4 Languages | Static translations, Amazon Translate for drafts only |
| F5 Read-aloud and share | Browser Web Speech API, S3 for share images |
| G1 Impact page | PostgreSQL events table |
| G2 Stay live and in budget | Amplify usage page and logs, Budgets, daily keep-alive |

## 8. Timeline changes

| Dates | Additions to the MVP plan |
| --- | --- |
| Dec 5 to 6 | Harden the AWS account (MFA, Budgets, CloudTrail). Request Bedrock model access and SES production access. Decide whether to use a custom domain and Cloudflare. |
| Dec 7 | Read Rules and confirm eligibility. Install the Amplify skill and save proof. Create the Bedrock integration pinned to one model and the S3 integration. Check in the Amplify console which firewall features your plan includes. |
| Dec 7 to 8 | If using Cloudflare: register the domain, add DNS-only records, start Amplify verification. |
| Dec 7 to 13 | Scaffold, deploy a live URL on day one, auth, schema and row-level security, security headers, Turnstile wiring. |
| Dec 14 to 27 | Product build as in the MVP plan, with server-side rate limits from the first write endpoint. |
| Dec 28 | Cloudflare go/no-go. Turn on proxying only if verification and testing passed. |
| Dec 28 to Jan 3 | Assistant guardrails and 20-prompt safety test, EventBridge and Lambda scheduler, kill-switch test. |
| Jan 4 to 14 | Pilot, impact page, runbook, video and article (cost section from section 5), submit by Jan 14. |

## 9. Verify before building

- Hackathon Rules and eligible countries (Dec 7).
- Whether Amplify supports your preferred Region, and whether Bedrock model access and the pinned model are available there.
- How permissions work for custom integrations (Lambda, SES, EventBridge) in your plan's role permissions mode.
- Whether the new Amplify has built-in scheduled jobs. The scheduling docs I found describe the earlier Gen 2 functions.
- Prices for Lambda, EventBridge Scheduler, SES, Translate, Location Service, Guardrails and a domain.
- Amazon Translate language coverage for Hausa, Yoruba, Igbo and Nigerian Pidgin.
- SES sandbox exit timing and Nigeria SMS sender registration if you plan messaging.
- Whether the keep-alive request counts as backend use on the Basic plan, and whether a new account starts with lower quotas than the documented limits.
- Whether the Amplify Cloudflare domain steps apply unchanged to your app, and how long verification takes.

## 10. Sources

As of Dec 5, 2026.

- [Amplify pricing and spend limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.md) (opened): plans, allowances, firewall features, pause rules
- [Amplify integrations](https://docs.aws.amazon.com/amplify/latest/userguide/integrations.html) (search result): first-party and custom integrations
- [Amplify: custom domain managed by Cloudflare](https://docs.aws.amazon.com/amplify/latest/userguide/to-add-a-custom-domain-managed-by-cloudflare.html) (search result): DNS-only setup, certificate record, SSL mode
- [Cloudflare WAF documentation](https://developers.cloudflare.com/waf/) (search result): Free plan rate limiting and managed rules
