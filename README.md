<div align="center">

<img src="public/icon.svg" width="72" alt="KITWRAP logo">

# KITWRAP

**Small device. Big care.**
An emergency-assistance wearable concept built on the ESP32-C3: one-tap SOS, fall detection, heart-rate monitoring and Telegram alerts carrying the paired phone's GPS location.

[**Live site**](https://kitwrap-fixed-server.vercel.app) · [3D Studio](#3d-studio) · [Architecture](#architecture) · [API](#api-reference) · [Setup](#getting-started)

<img src="public/assets/img/pendant-black.webp" width="46%" alt="KITWRAP Pendant render"> <img src="public/assets/img/wristband.webp" width="46%" alt="KITWRAP Wristband render">

</div>

> **Status:** engineering concept and working software prototype for a university project. KITWRAP is **not** a certified medical or emergency device. Heart-rate thresholds and fall detection are prototype heuristics, not diagnoses. In an emergency, call your local emergency number.

---

## Contents

1. [Overview](#overview)
2. [Features](#features)
3. [Product configurations](#product-configurations)
4. [Architecture](#architecture)
5. [Repository layout](#repository-layout)
6. [Getting started](#getting-started)
7. [Environment variables](#environment-variables)
8. [Database](#database)
9. [API reference](#api-reference)
10. [Telegram integration](#telegram-integration)
11. [3D Studio](#3d-studio)
12. [Device and browser compatibility](#device-and-browser-compatibility)
13. [Testing](#testing)
14. [Deployment](#deployment)
15. [Security](#security)
16. [Limitations and roadmap](#limitations-and-roadmap)

## Overview

KITWRAP splits the work between three tiers:

| Tier | Responsibility |
|---|---|
| **Wearable** (ESP32-C3 Super Mini) | Senses motion and pulse, reads the SOS key, drives the vibration motor, and streams events over Bluetooth Low Energy. |
| **Phone web app** (PWA) | Pairs over Web Bluetooth, runs the 30-second "I'm okay" countdown, adds GPS from the phone and calls the API. |
| **Serverless API** (Vercel + Supabase) | Authenticates the user, validates input, stores alerts, and delivers Telegram messages with the bot token kept server-side. |

The website has three pages:

| Route | Purpose |
|---|---|
| `/` | Product overview, architecture, compatibility and a **contact form that delivers to the team's Telegram** |
| `/app` | Signed-in dashboard: wearable connection, heart rate, emergency contacts, test scenarios, alert history |
| `/demo` | **3D Studio**: interactive product model with live alert scenarios |

## Features

- **SOS.** Double-press the side key; contacts receive an urgent Telegram message plus a location pin.
- **Fall detection.** MPU6050: an impact above 2.5 g followed by ~2 s of stillness. A 30 s countdown (sound and vibration) allows cancelling.
- **Heart rate** (wristband). MAX30102 measures for 20 s, then rests for 40 s. Alerts fire on sustained readings above 150 bpm, below 40 bpm, or an irregular rhythm, with exercise suppression.
- **GPS via phone.** No GNSS chip on the body; the phone supplies location.
- **False-alarm notice.** "I'm safe" sends a follow-up to every contact.
- **Accounts.** Supabase email/password auth, password reset, session refresh, and graceful handling of expired sessions.
- **Up to 5 emergency contacts** per user (Telegram chat IDs; group IDs are supported).
- **Alert history** stored per user.
- **PWA.** Installable, with an offline shell.

## Product configurations

| | Pendant | Wristband |
|---|---|---|
| Prototype envelope (CAD) | Ø48 × 16.7 mm | 48 × 36 × 18.2 mm |
| MCU | ESP32-C3 Super Mini | ESP32-C3 Super Mini |
| Motion / fall | MPU6050 | MPU6050 |
| Heart rate | — (no skin contact) | MAX30102 behind an optical window |
| Power | Li-Po 28 × 18 × 4 mm + TP4056 USB-C | same |
| Feedback | Status LED, coin vibration motor | same |

Dimensions come from [`cad/kitwrap_live_demo.scad`](cad/kitwrap_live_demo.scad) and are set by off-the-shelf development modules. A custom PCB would allow a much thinner product. The components shown have **not** been validated together as a production design.

<p align="center"><img src="public/assets/img/wristband-exploded.webp" width="60%" alt="Exploded wristband"></p>

## Architecture

```mermaid
flowchart LR
  subgraph Wearable["Wearable · ESP32-C3"]
    IMU[MPU6050] --> FW[Firmware]
    HR[MAX30102] --> FW
    KEY[SOS key] --> FW
    FW --> MOT[Vibration motor]
  end
  FW <-- "BLE GATT notify / write" --> WEB
  subgraph Phone["Phone / laptop browser"]
    WEB["Web app (/app)<br/>Web Bluetooth · GPS · countdown"]
    SITE["Website (/)<br/>contact form"]
  end
  WEB -- "HTTPS + Supabase JWT" --> API
  SITE -- HTTPS --> API
  subgraph Vercel["Vercel serverless (Node 20)"]
    API["/api/*"]
  end
  API -- "service role (server only)" --> DB[(Supabase Postgres + RLS)]
  WEB -- "anon key · Auth" --> AUTH[Supabase Auth]
  API -- "Bot API (token server-side)" --> TG[Telegram]
  TG --> C[Emergency contacts / team chat]
```

**BLE protocol** (must match [`firmware/kitwrap/kitwrap.ino`](firmware/kitwrap/kitwrap.ino)):

| UUID | Direction | Payload |
|---|---|---|
| Service `12345678-1234-5678-1234-56789abcdef0` | — | — |
| Data `…def1` | notify → phone | 4 bytes: `[bpm, event (0 none / 1 SOS / 2 FALL), irregular 0/1, active 0/1]` |
| Command `…def2` | write → device | 1 byte: `0` stop vibration, `1` vibrate (countdown) |

More detail: [docs/architecture.md](docs/architecture.md).

## Repository layout

```
├── api/                  Vercel serverless functions (one file = one route)
│   ├── alert.js          POST  emergency / status alert → contacts
│   ├── alerts.js         GET   alert history
│   ├── cancel.js         POST  false-alarm notice
│   ├── config.js         GET   public browser config (URL + anon key)
│   ├── contact.js        POST  website form → team Telegram
│   ├── health.js         GET   deployment health (booleans only)
│   ├── profile.js        GET/PUT name + emergency contacts
│   └── test.js           POST  test message to contacts
├── lib/                  Shared server code (HTTP helpers, Supabase, Telegram)
├── public/               Static site served by Vercel (output directory)
│   ├── index.html        Landing page        ├── app.html   Dashboard
│   ├── demo.html         3D Studio           ├── 404.html
│   ├── css/ js/          Design system, auth module, page scripts
│   └── assets/img/       Product renders (generated from the 3D Studio)
├── src/viewer/           three.js 3D Studio source (bundled by esbuild)
├── supabase/             schema.sql + incremental migrations
├── firmware/kitwrap/     ESP32-C3 Arduino firmware
├── cad/                  OpenSCAD parametric concept model
├── scripts/              build, local dev server, secret scanner
├── tests/                API tests (node:test, mocked Telegram/Supabase)
└── docs/                 Architecture, deployment, iOS companion notes
```

## Getting started

Prerequisites: **Node.js 20+**, a free [Supabase](https://supabase.com) project and a Telegram bot from [@BotFather](https://t.me/BotFather).

```bash
git clone https://github.com/106724238/KITWRAP_fixed.git
cd KITWRAP_fixed
npm install
cp .env.example .env        # then fill in the values (never commit .env)
npm run dev                 # builds, then serves http://localhost:3000 with the real /api handlers
```

`npm run dev` runs [`scripts/dev-server.mjs`](scripts/dev-server.mjs). It serves `public/` with clean URLs and executes the same `api/*.js` handlers that Vercel runs, so no Vercel CLI is needed locally.

| Script | What it does |
|---|---|
| `npm run build` | Self-hosts the pinned supabase-js bundle and bundles/minifies the 3D viewer (esbuild) |
| `npm run dev` | Build, then start the local server on port 3000 |
| `npm test` | Run the API test suite |
| `npm run check:secrets` | Scan tracked files for tokens, JWTs and `.env` files |

## Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** (and in `.env` for local development). Values are never committed.

| Variable | Required | Exposed to browser? | Purpose |
|---|---|---|---|
| `SUPABASE_URL` | yes | yes (via `/api/config`) | Supabase project URL |
| `SUPABASE_ANON_KEY` | yes | yes (via `/api/config`) | Public anon/publishable key, protected by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **never** | Server-side database access after JWT verification |
| `TELEGRAM_BOT_TOKEN` | for delivery | **never** | Bot used for alerts and the contact form |
| `TELEGRAM_CHAT_ID` | for contact form | **never** | Chat (user or group ID) that receives website messages |

If `TELEGRAM_BOT_TOKEN` is missing, alert routes run in **demo mode**: they save the alert, send nothing, and say so in the UI. `GET /api/health` reports which variables are set, as booleans only.

## Database

Run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL editor for a new project. For an existing project, run [`supabase/migrations/20261208_contact_messages_and_alert_types.sql`](supabase/migrations/20261208_contact_messages_and_alert_types.sql) instead. It is idempotent and does not touch existing data.

| Table | Contents | RLS |
|---|---|---|
| `profiles` | display name, last alert time | owner can read/write own row |
| `emergency_contacts` | name + Telegram chat ID (validated `^-?[0-9]{5,20}$`) | owner only |
| `alerts` | type, bpm, location, delivery counts, demo flag | owner can **read** own rows; inserts are server-only |
| `contact_messages` | website form log, hashed IP, delivery status | **no policies**: invisible to browsers, server-only |

All API routes verify the caller's JWT with `auth.getUser(token)` and then scope every query by `user.id`. RLS is a second, independent layer, because the browser holds the anon key.

## API reference

All responses are JSON. Errors have the shape `{ ok: false, error: "<human message>", code: "<MACHINE_CODE>" }`. Authenticated routes need `Authorization: Bearer <supabase access token>`.

| Method & path | Auth | Body / response |
|---|---|---|
| `GET /api/health` | — | `{ ok, config: { supabaseUrl: bool, …, telegramChatId: bool }, database: "ok" \| "error" \| "not_configured", databaseError?: code, telegram: "ok (@bot)" \| "invalid_token" \| "not_configured" }` |
| `GET /api/config` | — | `{ supabaseUrl, supabaseAnonKey }` or `503 AUTH_NOT_CONFIGURED` |
| `POST /api/contact` | — | `{ name, contact?, topic?, message, website (honeypot), elapsedMs }` → `{ ok, reference, sentAt }` |
| `GET /api/profile` | ✓ | → `{ email, name, contacts: [{ id, name, chatId }] }` |
| `PUT /api/profile` | ✓ | `{ name, contacts: [{ name, chatId }] }` (≤ 5) → `{ ok, contacts }` |
| `POST /api/alert` | ✓ | `{ type: SOS\|FALL\|HR_HIGH\|HR_LOW\|HR_IRREGULAR\|HR_REPORT\|LOCATION, bpm?, lat?, lng?, device?: pendant\|wristband }` → `{ ok, sent, failed, demo, saved }` |
| `GET /api/alerts` | ✓ | → last 20 alerts |
| `POST /api/test` | ✓ | → `{ ok, sent, failed, demo }` |
| `POST /api/cancel` | ✓ | → `{ ok, sent, failed, demo }` (false-alarm notice) |

Common codes: `VALIDATION` (422, with `fields`), `AUTH_REQUIRED` / `SESSION_EXPIRED` (401), `COOLDOWN` / `RATE_LIMITED` (429), `DUPLICATE` (409), `TELEGRAM_FAILED` (502), `SERVER_NOT_CONFIGURED` (503).

## Telegram integration

**Website → team.** The form on `/` follows this path:
`/api/contact` → validate and sanitise → honeypot + minimum fill time → rate limit (5 per 10 min per IP, in memory and persistently via `contact_messages`) → duplicate check (same content within 10 min) → `sendMessage` to `TELEGRAM_CHAT_ID` as escaped HTML → logged with its delivery status.

Example message:

```
📨 KITWRAP — New website message
━━━━━━━━━━━━━━━━
From: Lan Nguyen
Contact: lan@example.com
Topic: Demo / presentation request

Message:
│ Could we see a live demo next week?
━━━━━━━━━━━━━━━━
🕒 08 Dec 2026, 17:45:10 (ICT, UTC+7)
🌐 Source: kitwrap.vercel.app · contact form
🆔 Ref: KW-3FA91C
```

**User → emergency contacts.** `/api/alert`, `/api/test` and `/api/cancel` send to every saved chat ID. Each contact must open the bot and press **Start** once, because bots cannot message users first. Personal chat IDs can be read from `@userinfobot`. To use a group, add the bot to the group and use the group's negative ID.

**Getting `TELEGRAM_CHAT_ID`:** send any message to your bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and copy `message.chat.id`. Do this privately and never share the URL, since it contains the token.

## 3D Studio

`/demo` is a three.js viewer built from the CAD layout (no external model files):

- Pendant and Wristband configurations, with Midnight Black, Pearl White and Blush Pink finishes
- **Assembled**, **X-ray**, **Exploded** (with a slider) and **Cutaway** section views
- Orbit, zoom and pan; Front, Side, Top, Back and ¾ presets (keys `1`–`5`); auto-rotate; fullscreen
- Click or hover any component for its description; leader-line labels; dimension overlay
- Transparent PNG export for slides
- PBR materials, ACES tone mapping, image-based studio lighting and soft shadows
- Live scenarios (virtual BLE, heart rate, fall, GPS, SOS) that animate the model and, when signed in, send real alerts

<p align="center"><img src="public/assets/img/pendant-cutaway.webp" width="45%" alt="Pendant cutaway"> <img src="public/assets/img/pendant-exploded.webp" width="45%" alt="Pendant exploded"></p>

The source is in [`src/viewer/`](src/viewer) and is bundled to `public/assets/viewer.js` at build time.

## Device and browser compatibility

| Platform | Website, auth, contacts, alerts, 3D | Direct BLE to wearable |
|---|---|---|
| Android: Chrome / Edge | ✅ | ✅ |
| Windows / macOS / ChromeOS: Chrome / Edge | ✅ | ✅ |
| iPhone / iPad: any browser | ✅ | ❌ WebKit has no Web Bluetooth |
| Firefox, Safari on Mac | ✅ | ❌ |

The dashboard detects this and explains it in place instead of showing a broken button. Direct BLE on iPhone requires a native companion app. See [docs/ios-companion.md](docs/ios-companion.md) for the proposed architecture, which reuses the same BLE service and API.

## Testing

```bash
npm test               # 16 API tests: validation, rate limit, duplicates, Telegram failure,
                       # escaping, config/secret exposure, auth errors, contact ownership
npm run check:secrets  # credential scan
```

The tests mock Telegram and Supabase, so they need no credentials. End-to-end verification against the real services is described in [docs/deployment.md](docs/deployment.md#verify).

## Deployment

Production: **https://kitwrap-fixed-server.vercel.app**

The app deploys to **Vercel** with zero extra configuration beyond [`vercel.json`](vercel.json):

- Build command `npm run build`, output directory `public`
- Every `api/*.js` becomes a Node.js serverless function
- `cleanUrls` serves `/app` and `/demo` (refreshing never 404s); unknown paths get `404.html`
- Security headers: CSP, HSTS, `X-Frame-Options`, `nosniff`, `Permissions-Policy`

Step-by-step instructions are in [docs/deployment.md](docs/deployment.md).

## Security

- Service-role key and bot token are read only inside `api/` and `lib/`. They are never sent to the browser, never logged, and never echoed in errors.
- Every user query is scoped by the verified JWT's `user.id`, and RLS enforces the same rule a second time.
- Input is normalised and length-limited; Telegram HTML is escaped; contact-form IPs are stored only as salted hashes.
- A Content Security Policy is applied, and no third-party scripts or CDNs are used (supabase-js and three.js are self-hosted).
- `npm run check:secrets` guards against committing credentials.

### Fixed: `Cannot read properties of null (reading 'auth')`

The supabase-js browser bundle defines a page-wide global, `var supabase`. Page code that used the same identifier for its own client, initialised to `null` before the async config fetch finished, overwrote that global. Any later `supabase.auth…` call then dereferenced `null`. The earlier patch added `if (client)` guards, which hid the symptom but not the cause.

The fix in [`public/js/auth.js`](public/js/auth.js) captures the library once under a private name. It exposes a single `KitAuth.ready()` promise that resolves to a fully constructed client or rejects with a descriptive error, so no code path can receive a null client. Separately, the server used to build a Supabase client with a placeholder key when environment variables were missing, which turned misconfiguration into a misleading "session expired". It now returns `503 SERVER_NOT_CONFIGURED` and names the missing variable.

## Limitations and roadmap

- Hardware is a prototype built from development modules, and the electronics have not been validated as a production design. Battery life is not characterised.
- Heart-rate and fall thresholds are heuristics and have not been clinically validated.
- Alerts depend on the phone being nearby, online and running the web app. A future native app could run in the background.
- No direct BLE on iOS browsers (see above).
- The in-memory rate limiter is per serverless instance. The persistent limiter needs the `contact_messages` table.

---

<sub>Built with ESP32-C3, Supabase, Vercel, Telegram Bot API and three.js.</sub>
