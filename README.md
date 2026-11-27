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

## Serverless Rate-Limiting & Duplicate Protection Note

`api/contact.js` uses module-scoped in-memory `Map` stores for per-IP rate limiting (5 req / 15 min) and duplicate-submission detection (5 min TTL). On Vercel Serverless Functions, in-memory state resets on cold starts and is not shared across concurrent instances. For strict distributed rate limiting at higher traffic, connect Upstash Redis or Vercel WAF rate-limiting rules in front of `/api/contact`.
