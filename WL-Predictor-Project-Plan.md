# 🚆 WL Predictor: Train Waitlist Confirmation Predictor

**Project information and implementation plan (JavaScript/TypeScript stack)**

> **Pitch:** Tell any Indian Railways passenger the real chance their waitlisted ticket gets confirmed, what to do if it probably won't, and alert them the moment the odds change.

---

## Table of Contents

1. [The Problem](#1-the-problem)
2. [What the App Does](#2-what-the-app-does)
3. [Railway Waitlist Basics](#3-railway-waitlist-basics)
4. [Features](#4-features)
5. [Tech Stack (and why recruiters like it)](#5-tech-stack-and-why-recruiters-like-it)
6. [How the ML Works](#6-how-the-ml-works)
7. [System Architecture](#7-system-architecture)
8. [Data Strategy](#8-data-strategy)
9. [Database Tables](#9-database-tables)
10. [APIs](#10-apis)
11. [Repository Structure](#11-repository-structure)
12. [Implementation Plan (week by week)](#12-implementation-plan-week-by-week)
13. [What to Learn, and When](#13-what-to-learn-and-when)
14. [Engineering Practices That Impress Recruiters](#14-engineering-practices-that-impress-recruiters)
15. [Launch and Growth Plan](#15-launch-and-growth-plan)
16. [Legal and Ethics](#16-legal-and-ethics)
17. [Risks](#17-risks)
18. [Resume and Interview Story](#18-resume-and-interview-story)
19. [Definition of Done for v1](#19-definition-of-done-for-v1)

---

## 1. The Problem

Every day, lakhs of Indian Railways passengers book waitlisted (WL) tickets. Then they keep refreshing the PNR status and asking, "Will WL 37 in 3A confirm?" They can't tell whether to:

- wait and hope,
- try Tatkal the day before,
- switch to a bus or flight,
- or cancel before the refund deadline.

Existing apps show a single percentage with no explanation, no history, and no proof of how accurate they are. That is the gap this project fills.

**Who it's for:** students going home, migrant workers, families travelling in festival season, and anyone on a crowded route.

**Why it's a strong portfolio project:** it solves a real problem that millions of people have, so you can get **real users**. Saying "500 users in the first month" in an interview is stronger than any tech stack.

---

## 2. What the App Does

1. The user enters a **PNR**, or the train, class, date and WL number.
2. The app shows the **confirmation chance** (for example, "68%, likely"), a **range** ("58–76%"), and **the reasons** behind it.
3. The user taps **"Track"**. A background job checks the status every few hours.
4. When the odds change, the WL number moves, or the chart is prepared, the user gets an **alert** on Telegram or as a browser notification.
5. The app also **suggests what to do**: book Tatkal as a backup, try a different train or class, or cancel before the refund deadline.

---

## 3. Railway Waitlist Basics

You need to understand these terms, because they drive the predictions.

| Term | Meaning | Chance of confirming |
|---|---|---|
| **GNWL** | General waitlist: for journeys starting at the train's origin or a major station | Highest |
| **RLWL** | Remote location waitlist: for intermediate stations | Medium |
| **PQWL** | Pooled quota waitlist: for short journeys within a long route | Low |
| **TQWL** | Tatkal waitlist | Very low |
| **RAC** | Reservation Against Cancellation: you can board and share a berth | Counted as a partial success |
| **Quota** | GN (general), TQ (Tatkal), PT (premium Tatkal), LD (ladies), SS (senior citizen), and others | Differs by quota |
| **Charting** | The final reservation chart. After it is prepared, the status is final. | — |
| **Class** | SL, 3E, 3A, 2A, 1A, CC, EC, 2S | Bigger classes clear more positions |

⚠️ **Rules change.** In 2025, Indian Railways announced changes such as preparing the first chart earlier, limiting how many waitlisted tickets can be issued, and requiring Aadhaar authentication for Tatkal. **Verify the current rules before you build.** Your model should also know which "rule period" a ticket belongs to, because older data may not match current behaviour.

---

## 4. Features

### 4.1 MVP (must have for launch)

| Feature | Description |
|---|---|
| **Odds check** | Enter a PNR or ticket details and get a probability, a range, and the top reasons |
| **Tracking and alerts** | Background polling, with an alert when the odds move by more than about 10 points, the WL position changes, the ticket is confirmed or moves to RAC, or the chart is prepared |
| **WL history chart** | How the user's WL position moved over time |
| **Telegram bot** | Send a PNR, get the odds back, and receive alerts there. No app install needed. |
| **Login** | Google login and Telegram login |
| **Feedback** | After the travel date, ask: "Did your ticket confirm?" This collects training data. |

### 4.2 Stand-out features (what makes it more than a college project)

| Feature | Why it matters |
|---|---|
| **Tatkal advisor** | "Your odds are 31%. Tatkal opens tomorrow at 10:00 AM. Book it as a backup." Turns a number into a decision. |
| **Alternatives finder** | Other trains, another class, or boarding from a bigger nearby station (which can turn RLWL into GNWL) |
| **Cancellation timing** | When to cancel for the best refund if the odds stay low |
| **Public accuracy page** | "Of the tickets we called 70–80% likely, 76% confirmed." Builds trust, and almost no competitor shows this. |
| **Explainable predictions** | "Main reasons: GNWL (+15%), 12 days left (+10%), festival week (−20%)" |
| **Route insight pages** | SEO pages like "Mumbai to Patna 3A waitlist trends" that bring free Google traffic |
| **Festival rush dashboard** | Which trains still have a chance during Holi, Diwali and Chhath |
| **Hindi and regional languages** | Most of your users will prefer Hindi or their own language |
| **Installable PWA** | Light and fast on cheap phones and slow networks |
| **WhatsApp share card** | "My ticket has an 82% chance. Check yours…" This is your growth loop. |
| **Screenshot upload with OCR** (later) | Upload an IRCTC screenshot and the app fills in the details automatically |

---

## 5. Tech Stack (and why recruiters like it)

Since JavaScript is your language, the whole product runs on **TypeScript**. Python appears only in one small, offline place: training the ML model, because that is the industry standard. The trained model is then exported and **runs inside Node.js**, so your production app stays 100% JavaScript.

### 5.1 The stack

| Layer | Technology | Why it's a good choice | Recruiter signal |
|---|---|---|---|
| **Language** | **TypeScript** everywhere | Type safety across the frontend, backend and shared types | 🔥 Expected in most modern JS roles |
| **Monorepo** | **Turborepo** with pnpm workspaces | One repo for web, API, bot and shared packages | Shows you can organise a larger codebase |
| **Frontend** | **Next.js** (App Router) + **React** | Server rendering for SEO route pages and a fast UI | 🔥 Most in-demand React framework |
| **UI** | **Tailwind CSS** + **shadcn/ui** | Fast, clean and consistent design | Modern standard |
| **Charts** | **Recharts** | WL history and calibration charts | — |
| **Data fetching** | **TanStack Query** | Caching, loading states and refetching | Common in production apps |
| **Backend API** | **NestJS** (on Node.js) | Structured modules, dependency injection and guards, similar to Spring or .NET | 🔥 Very popular in Indian companies and startups; shows "real backend" skills, not just a Next.js side project |
| **Validation** | **Zod** | One schema validates both API input and frontend forms | Shows careful engineering |
| **Database** | **PostgreSQL** | Reliable relational data with strong analytics queries | 🔥 Industry standard |
| **ORM** | **Prisma** (or Drizzle) | Type-safe database access and migrations | Widely used |
| **Cache and queues** | **Redis** | Caching PNR responses and backing the job queue | 🔥 Shows backend depth |
| **Scheduled jobs** | **BullMQ** (repeatable jobs, retries, rate limits) | Polls PNRs, sends alerts, retrains the model | 🔥 Strong signal: distributed background processing |
| **Auth** | **Auth.js** (NextAuth) or **Better Auth** | Google and Telegram login | Standard |
| **Telegram bot** | **grammY** | Modern, TypeScript-first bot framework | Shows multi-channel product thinking |
| **Push notifications** | **Web Push** (VAPID) + PWA | Free browser notifications | — |
| **ML training** | **Python + LightGBM** (Jupyter notebook) | The best model type for tabular data | Shows you understand ML, not just APIs |
| **ML in production** | **ONNX** model + **onnxruntime-node** | Runs the trained model directly inside Node.js | 🔥 Unusual and impressive: "I deployed an ML model inside a Node service" |
| **API docs** | **Swagger / OpenAPI** (built into NestJS) | Auto-generated API documentation | Professional touch |
| **Testing** | **Jest** or **Vitest** (unit), **Supertest** (API), **Playwright** (end-to-end) | Confidence that changes don't break things | 🔥 Most student projects have no tests |
| **Containers** | **Docker** + **Docker Compose** | Run everything locally with one command | 🔥 Expected for backend roles |
| **CI/CD** | **GitHub Actions** | Lint, type-check, test and deploy on every push | 🔥 Strong signal |
| **Monitoring** | **Sentry** (errors), **PostHog** (analytics), **pino** (structured logs) | Proves real usage and reliability | Shows production thinking |
| **Hosting** | **Vercel** (web), **Railway / Render / Fly.io** (API and workers), **Neon or Supabase** (Postgres), **Upstash** (Redis) | Free or cheap tiers to start | — |

### 5.2 Why NestJS instead of only Next.js API routes?

Next.js alone could do everything. But a **separate NestJS backend with BullMQ workers** shows recruiters that you understand:
- separating the frontend from the backend,
- background jobs and queues,
- clean architecture (modules, services, controllers),
- scaling the API and the workers independently.

That's the difference between "built a website" and "built a system."

### 5.3 Simpler alternative (if NestJS feels heavy)

Use **Express or Fastify** instead of NestJS. Everything else stays the same. You can start with Fastify and still write it in clean layers (routes, services, repositories).

---

## 6. How the ML Works

### 6.1 The basic idea

This is **supervised learning**, specifically **binary classification**:
- **Input:** ticket details (WL type, class, WL position, days left, festival or not, and so on)
- **Output:** the probability that the ticket gets confirmed (0 to 1)
- **Learning:** the model studies thousands of past tickets where the final result is known and finds the patterns.

### 6.2 Three phases

| Phase | Model | When |
|---|---|---|
| **1. Rules-based (cold start)** | Hand-written rules in TypeScript, using domain knowledge (WL type, position, class, days left, season) | Day 1. You have no data yet. |
| **2. Machine learning** | **Logistic regression** as a baseline, then **LightGBM** (gradient-boosted decision trees) | After about 2,000+ tracked tickets with known outcomes |
| **3. Blended** | ML where you have lots of data, rules as a fallback for rare trains | After the ML model has proven itself |

### 6.3 Features the model uses

| Group | Examples |
|---|---|
| Ticket | WL type, current WL position, original WL position, quota, class, number of passengers |
| Time | days to departure, hours to charting, day of the week, month |
| Season | festival flag, school holiday flag, days to the nearest festival |
| Train | train type (Rajdhani, Superfast, Express), seats in the class, the train's historical clearance rate |
| Route | boarding at the origin or not, distance |
| Movement | positions cleared per day, movement in the last 24 hours |
| Rules | which railway rule period the ticket belongs to |

### 6.4 How the Python model reaches Node.js

1. Export training data from Postgres to CSV.
2. Train in a **Jupyter notebook** with LightGBM.
3. **Calibrate** the probabilities, so "70%" really means about 70%.
4. Export the model to **ONNX**, a standard file format for ML models.
5. Upload the file and record it in a `model_versions` table.
6. The NestJS service loads it with **onnxruntime-node** and makes predictions in milliseconds.
7. A weekly job retrains the model and promotes the new one **only if it scores better**.

**Fallback option:** if ONNX export gives you trouble, run a tiny **Python FastAPI service** just for predictions and call it from NestJS. That's also a common pattern in industry.

### 6.5 How you measure the model

| Metric | What it tells you |
|---|---|
| **AUC** | How well the model separates confirmed tickets from unconfirmed ones (0.5 = guessing, 1.0 = perfect) |
| **Brier score** | How close the probabilities are to reality (lower is better) |
| **Calibration chart** | Whether the 70% predictions really confirm about 70% of the time |

**Golden rule:** train on older months and test on newer months. Never shuffle randomly, or the model "sees the future" during training and looks better than it really is.

### 6.6 Explanations

Use **SHAP values** during training to learn which features matter most. In production, show the top 3 reasons for each prediction in simple words.

### 6.7 Where an LLM could fit (optional)

The prediction must come from LightGBM, not an LLM. An LLM can help with extras, like writing friendly alert messages or answering questions in the Telegram bot.

---

## 7. System Architecture

```
                    ┌──────────────────────────┐
   Users ─────────▶ │  Next.js web app (PWA)   │  ── Vercel
                    └────────────┬─────────────┘
   Telegram ──▶ grammY bot ─────┤
                                 ▼
                    ┌──────────────────────────┐
                    │   NestJS API (REST)      │  ── Railway / Render
                    │  auth · predict · track  │
                    │  ONNX model (in-process) │
                    └──────┬────────────┬──────┘
                           │            │
                ┌──────────▼───┐   ┌────▼──────────┐
                │  PostgreSQL  │   │     Redis     │
                │   (Prisma)   │   │ cache + queue │
                └──────▲───────┘   └────┬──────────┘
                       │                │
                ┌──────┴────────────────▼──────────┐
                │      BullMQ worker process       │
                │ • poll tracked PNRs (every 2–6h) │
                │ • recompute odds → send alerts   │
                │ • nightly: collect outcomes      │
                │ • weekly: model evaluation       │
                └──────────────┬───────────────────┘
                               ▼
                  External PNR / train data API
```

**Smart polling (to save API money):**
- More than 15 days before travel: check once a day
- 3–15 days before: every 6 hours
- The last 2 days: every 2 hours
- After charting: stop checking

---

## 8. Data Strategy

Data is the **hardest part** of this project, so plan it first.

### Sources

| Source | What you get |
|---|---|
| **Third-party railway API** (several providers are listed on RapidAPI; compare price, limits and reliability) | PNR status, train schedules, seat availability |
| **Open datasets** (Kaggle, GitHub) | Stations, trains and routes. Store them once in Postgres. |
| **Your own tracking** | Every tracked PNR becomes a timeline of WL position → final result. **This is your moat:** no one else has this data. |
| **User feedback** | "Did it confirm?" after the travel date |
| **Holiday calendar** | Festivals and school holidays, entered manually once a year or taken from a calendar API |

### Rules

- ❌ Do not scrape IRCTC with logins or bypass captchas.
- ✅ Store a **hash** of the PNR, never passenger names.
- ✅ Cache API responses in Redis to cut costs.

---

## 9. Database Tables

| Table | Purpose |
|---|---|
| `users` | Account, email or Telegram ID, language, notification settings |
| `stations` | Station code, name, city, state |
| `trains` | Train number, name, type, origin, destination |
| `train_classes` | Classes per train and their seat counts |
| `tracked_pnrs` | PNR hash, train, date, class, quota, WL type, original WL, current status |
| `pnr_snapshots` | Each status check: time, WL position, probability, model version |
| `outcomes` | Final result per ticket (confirmed, RAC, or waitlisted), from the API or user feedback |
| `predictions_log` | Every prediction with its inputs, for evaluation and retraining |
| `alerts` | Alerts sent: type, channel, time |
| `push_subscriptions` | Web Push endpoints per user |
| `holidays` | Festival dates and regions |
| `model_versions` | Version, training date, metrics, active or not |

---

## 10. APIs

### 10.1 External APIs you'll use

| API | Purpose | Cost | Phase |
|---|---|---|---|
| PNR status API | Current ticket status | Paid (small free tier on some) | MVP |
| Train schedule data | Routes and stops | Free dataset | MVP |
| Telegram Bot API | Bot and alerts | Free | MVP |
| Web Push | Browser alerts | Free | MVP |
| Google OAuth | Login | Free | MVP |
| Sentry, PostHog | Errors and analytics | Free tiers | MVP |
| Seat availability, trains between stations | Alternatives finder | Paid | Phase 2 |
| WhatsApp Business API | Alerts on WhatsApp | Paid, needs business verification | Later |
| OCR (Tesseract.js, free) | Reading screenshots | Free | Later |

### 10.2 Your own API (NestJS)

| Endpoint | Purpose |
|---|---|
| `POST /predict` | Ticket details in; probability, range and reasons out |
| `POST /pnr/check` | Fetch a PNR and predict its odds |
| `POST /tracks` | Start tracking a PNR |
| `GET /tracks` | The user's tracked tickets |
| `GET /tracks/:id/history` | Data for the WL history chart |
| `DELETE /tracks/:id` | Stop tracking |
| `GET /alternatives` | Better trains or classes |
| `GET /routes/:from-:to/stats` | Data for the SEO route pages |
| `GET /accuracy` | Data for the public accuracy page |
| `POST /feedback` | The final result reported by the user |
| `POST /telegram/webhook` | Receives bot updates |
| `GET /health` | Health check for deployment |

---

## 11. Repository Structure

```
wl-predictor/
├── apps/
│   ├── web/          → Next.js frontend (PWA)
│   ├── api/          → NestJS backend
│   ├── worker/       → BullMQ background jobs
│   └── bot/          → Telegram bot (grammY)
├── packages/
│   ├── shared/       → shared TypeScript types + Zod schemas
│   ├── db/           → Prisma schema, migrations, seed data
│   └── predictor/    → rules model + ONNX loader
├── ml/               → Python notebooks for training (offline only)
├── docs/             → architecture notes, decisions, screenshots
├── .github/workflows → CI/CD pipelines
├── docker-compose.yml
└── README.md
```

---

## 12. Implementation Plan (week by week)

### Phase 0: Preparation (a few days)
- [ ] Read about current Indian Railways waitlist rules
- [ ] Compare 2–3 railway API providers. Test each with real PNRs (yours or friends').
- [ ] Create the GitHub repo, set up the Turborepo monorepo, and add Docker Compose with Postgres and Redis
- [ ] Write the README with the problem statement and planned architecture

### Week 1: Foundations
- [ ] NestJS API skeleton with a health check, Swagger docs and Zod validation
- [ ] Prisma schema: `stations`, `trains`, `train_classes`, `predictions_log`
- [ ] Load the stations and trains dataset into Postgres
- [ ] GitHub Actions: lint, type-check and tests on every push
- **Done when:** the API runs locally with Docker and CI is green

### Week 2: First predictions
- [ ] Rules-based predictor in `packages/predictor`, with unit tests
- [ ] `POST /predict` endpoint
- [ ] Next.js home page: form → result card showing the percentage, range and reasons
- [ ] Mobile-first design with Tailwind and shadcn/ui
- **Done when:** a user can enter ticket details and see the odds

### Week 3: PNR, tracking and alerts
- [ ] Connect the PNR API, with Redis caching
- [ ] `POST /pnr/check` and `POST /tracks`
- [ ] BullMQ worker with smart polling, snapshots and change detection
- [ ] Telegram bot: send a PNR, get the odds, receive alerts
- [ ] Google login and a "My trips" page
- **Done when:** a tracked PNR triggers a Telegram alert when it changes

### Week 4: Polish and launch the beta 🚀
- [ ] WL history chart
- [ ] Web Push and an installable PWA
- [ ] Hindi language support
- [ ] WhatsApp share card
- [ ] Feedback flow after the travel date
- [ ] Sentry and PostHog set up
- [ ] Privacy policy, disclaimer and data deletion option
- [ ] Deploy to production and **launch to your first users**

### Weeks 5–6: Real machine learning
- [ ] Export tracked tickets and their outcomes
- [ ] Notebook: exploration, logistic regression baseline, LightGBM, calibration, SHAP
- [ ] Time-based evaluation; record AUC, Brier score and the calibration chart
- [ ] Export to ONNX and load it in NestJS with onnxruntime-node
- [ ] Compare against the rules model, then switch over (or blend the two)

### Weeks 7–8: Stand-out features
- [ ] Tatkal advisor and cancellation timing
- [ ] Alternatives finder
- [ ] SEO route pages for the busiest 50–100 routes
- [ ] Public accuracy page

### Week 9 and beyond: Growth and depth
- [ ] Automatic weekly model evaluation and promotion
- [ ] More regional languages
- [ ] Playwright end-to-end tests
- [ ] WhatsApp alerts
- [ ] Load testing (k6) to show how many requests the API handles

**Timing tip:** demand peaks during **winter holidays (late December)**, **Holi (March)**, **summer vacation (May–June)**, and **Diwali and Chhath (October–November)**. Aim to launch the beta before one of these rush periods.

---

## 13. What to Learn, and When

| When | Topic | Free resources |
|---|---|---|
| Before week 1 | TypeScript basics | The official TypeScript Handbook |
| Week 1 | NestJS basics (modules, controllers, services) | The official NestJS docs |
| Week 1 | SQL + Prisma | Prisma docs; any SQL basics course |
| Week 1 | Docker basics | Docker's "Get Started" guide |
| Week 2 | Next.js App Router | The official Next.js "Learn" course |
| Week 3 | Redis + BullMQ | The BullMQ docs |
| Weeks 3–5 | ML basics, in parallel | Google's Machine Learning Crash Course; the first course of Andrew Ng's ML Specialization |
| Week 5 | Python + pandas + scikit-learn | Kaggle Learn (short free courses); practise on the **Titanic** dataset, which is binary classification just like your problem |
| Week 6 | LightGBM, calibration, SHAP, ONNX | Each library's documentation |

You only need enough Python to train one model in a notebook. Everything else stays in JavaScript.

---

## 14. Engineering Practices That Impress Recruiters

Recruiters and interviewers look for **production habits**, not just features:

- ✅ **A strong README:** the problem, a demo GIF, an architecture diagram, the tech stack, setup in 3 commands, a link to the live app, and **real user numbers**
- ✅ **Live deployed link** that actually works
- ✅ **Tests** with a coverage badge
- ✅ **CI/CD badge** showing a green build
- ✅ **Clean commit history** using Conventional Commits (`feat:`, `fix:`, `docs:`), like your ticketforge repo
- ✅ **Pull requests**, even when working alone, with short descriptions
- ✅ **Architecture Decision Records** in `docs/`: short notes like "Why BullMQ instead of cron?" Interviewers love these.
- ✅ **API documentation** via Swagger
- ✅ **Environment variables** documented in `.env.example`, with no secrets committed
- ✅ **Rate limiting** and input validation on public endpoints
- ✅ **A metrics screenshot** from PostHog showing users and retention
- ✅ **A blog post or LinkedIn write-up** about what you learned

---

## 15. Launch and Growth Plan

**Goal: 500 users in the first month.**

| Channel | How |
|---|---|
| **Reddit** | r/india, r/indianrailways, r/IndianStudents. Lead with a useful data post, not an advert. |
| **College groups** | Hostel WhatsApp and Telegram groups, especially before holidays |
| **LinkedIn and X** | "I built a tool that predicts waitlist confirmation. Here's what the data shows." |
| **Data content** | "When does WL actually confirm? I analysed 3,000 tickets." This kind of post spreads well. |
| **Share cards** | Every result has a "Share on WhatsApp" button |
| **SEO pages** | Route pages that rank for searches like "Patna train waitlist chance" |
| **Festival pushes** | "Going home for Holi? Check your WL odds." |

**Metrics to track:** sign-ups, PNRs checked, PNRs tracked, weekly active users, alert click rate, share rate, and prediction accuracy.

---

## 16. Legal and Ethics

- [ ] Disclaimer: "Not affiliated with IRCTC or Indian Railways. Predictions are estimates, not guarantees."
- [ ] Use only legitimate data sources and follow their terms
- [ ] No IRCTC login scraping, no captcha bypassing
- [ ] Follow India's **DPDP Act 2023**: get consent, collect minimal data, and let users delete their account and data
- [ ] Publish a privacy policy and terms page
- [ ] Hash PNRs and never store passenger names
- [ ] Always show uncertainty; never promise confirmation

---

## 17. Risks

| Risk | What to do about it |
|---|---|
| The PNR API is costly or unreliable | Smart polling, Redis caching, a backup provider, and manual status entry as a fallback |
| Not enough data for ML | Rules model first, crowdsourced tracking, user feedback |
| Railway rules change | A "rule period" feature, drift monitoring, quick retraining |
| Wrong predictions hurt trust | Calibrated ranges, a public accuracy page, honest wording |
| Too many alerts | Change thresholds, user alert settings, quiet hours at night |
| Scope creep | Ship the MVP in 4 weeks first; everything else comes after real users |

---

## 18. Resume and Interview Story

**Resume line (fill in your real numbers):**

> **WL Predictor**: Train waitlist confirmation predictor · TypeScript, Next.js, NestJS, PostgreSQL, Redis/BullMQ, LightGBM (ONNX)
> - Launched to **500+ users** in month one; tracked **2,000+ tickets** with automated alerts via Telegram and Web Push
> - Trained a calibrated LightGBM model (AUC **0.XX**, Brier **0.XX**) and served it inside Node.js with ONNX Runtime
> - Built smart-polling background jobs with BullMQ that cut external API calls by **XX%**

**Interview stories this project gives you:**
1. How you solved the **cold start problem** (a rules model, then ML)
2. Why you chose **time-based evaluation** and **calibration**
3. How you **cut API costs** with smart polling and caching
4. How you ran a **Python-trained model inside Node.js**
5. How you **got your first 500 users**

---

## 19. Definition of Done for v1

- [ ] A user can check the odds for a PNR in under 3 seconds
- [ ] A user can track a PNR and receive Telegram or Web Push alerts
- [ ] Background jobs run reliably, with errors reported to Sentry
- [ ] Tests and CI pass on every push
- [ ] Deployed on a public URL with real users
- [ ] The README has a demo GIF, an architecture diagram, and live metrics
