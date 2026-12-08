# KITWRAP — Vercel and Supabase setup

## Current status

This branch contains a premium responsive web interface, PWA shell, authenticated Supabase-backed API routes, and the initial database schema. It is **not live yet**: the Supabase project and Vercel environment variables must be configured by the repository owner.

## 1. Create the Supabase project

1. Create a project in the Supabase dashboard.
2. Open SQL Editor and run the complete contents of `supabase/schema.sql`.
3. In Project Settings → API, copy the Project URL and the publishable/anon key.
4. In Project Settings → API Keys (or the project API settings), copy the service_role/secret key. Keep this key private.

## 2. Configure Vercel

Import `106724238/KitWrap` into Vercel and select the branch `feature/kitwrap-premium-vercel` for preview deployment. Add these Environment Variables for Preview (and Production only after testing):

- `SUPABASE_URL`: Supabase Project URL
- `SUPABASE_ANON_KEY`: Supabase publishable/anon key (safe for browser use)
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service role key (**secret; server only**)
- `TELEGRAM_BOT_TOKEN`: optional Telegram bot token (**secret; server only**)

Do not commit any keys to GitHub or paste the service role key into the frontend. Redeploy after adding environment variables.

## 3. Configure Supabase Auth

In Supabase Authentication → URL Configuration, set the Site URL to the Vercel deployment URL. Add the Vercel preview and production URLs to the Redirect URLs allow-list. For email confirmation, configure an email provider and test the confirmation flow.

## 4. Verify the app

- Open the Vercel deployment and create a test account.
- Confirm the confirmation email and sign in.
- Save a test profile and contacts using test chat IDs only.
- Verify that one account cannot read another account's profile or contacts.
- Test Telegram delivery only with consenting test recipients.
- Test the PWA install flow on a supported mobile browser.
- Test Bluetooth only on supported Chromium browsers with the actual ESP32-C3 hardware.

## Browser and device compatibility

Web Bluetooth works only in supported browsers (typically Chrome on Android and Chrome/Edge desktop). iOS Safari does not support the Web Bluetooth API used by the current app. PWA installation does not add Bluetooth support. Direct iPhone connectivity will require a native iOS companion app or a different hardware connectivity architecture.

## Safety and privacy

The app handles contact details, heart-rate readings, and optional location. Collect only what is necessary, explain what is sent and to whom, and obtain consent from emergency contacts before sending test or real alerts. Do not present prototype heart-rate thresholds or fall detection as medical diagnosis or guaranteed emergency response. Keep the service role key and Telegram token server-side only.

## Architecture

- Static app: `server/public`
- Vercel API functions: `api/`
- Shared server helper: `lib/supabase.js`
- Database schema: `supabase/schema.sql`

The old Express server and `server/data.json` remain for local/demo history only; Vercel API routes use Supabase instead.
