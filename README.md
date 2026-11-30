# Ageon — Production Website (`https://ageon.kamen.in`)

Complete Vercel-ready bundle containing:
- `index.html` — Streamlined monochromatic website with Three.js 3D logo core, Cal.com embed (`https://cal.com/ageon/consultation`), and validated contact form
- `api/contact.js` — Serverless Resend contact endpoint with validation, honeypot + timing spam checks, HTML escaping, Reply-To, and burst rate-limiting / duplicate protection
- `robots.txt` & `sitemap.xml` — Configured for `https://ageon.kamen.in`
- `vercel.json` — Clean URL routing
- `.env.example` & `.gitignore`

## Vercel Environment Variables

In **Vercel → Project Settings → Environment Variables** (Production & Preview):

| Variable | Value |
|---|---|
| `RESEND_API_KEY` | Your Resend API key (`re_...`) |
| `CONTACT_EMAIL` | `ageon.si@gmail.com` |
| `CONTACT_FROM_EMAIL` | `Ageon <enquiries@ageon.kamen.in>` |

## Google Analytics 4

Set `ga4-measurement-id` in `index.html` to the `G-…` ID of the Ageon web stream. This ID is public. The Google tag loads after a visitor allows analytics. Visitors can change their choice using **Analytics settings** in the footer.

Use **Reports → Realtime** to check a visit after opting in. The site sends section views, scroll depth, navigation and contact clicks, demo and FAQ interactions, and consultation clicks. `generate_lead` fires when the contact API reports success. `consultation_booked` fires from the embedded Cal.com scheduler. Bookings completed on Cal.com's separate fallback page are outside this integration.

In GA4, mark `generate_lead` and `consultation_booked` as key events. To break down events by their details in standard reports and explorations, register the parameters `section_id`, `cta_location`, `demo_scenario`, and `question_id` as event-scoped custom dimensions. Enhanced Measurement form interactions can be turned off to keep successful enquiries and attempted submissions distinct.

## Serverless Rate-Limiting & Duplicate Protection Note

`api/contact.js` uses module-scoped in-memory `Map` stores for per-IP rate limiting (5 req / 15 min) and duplicate-submission detection (5 min TTL). On Vercel Serverless Functions, in-memory state resets on cold starts and is not shared across concurrent instances. For strict distributed rate limiting at higher traffic, connect Upstash Redis or Vercel WAF rate-limiting rules in front of `/api/contact`.
