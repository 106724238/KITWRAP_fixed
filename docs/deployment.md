# Deploying KITWRAP

## 1. Supabase

1. Create a project (the free tier is enough).
2. **SQL Editor**:
   - **New project:** run `supabase/schema.sql`.
   - **Existing project:** run `supabase/migrations/20261208_contact_messages_and_alert_types.sql`. It is safe to re-run and keeps existing data.
3. **Project Settings → API**: copy the *Project URL*, the *anon / publishable* key and the *service_role / secret* key.
4. **Authentication → URL Configuration**:
   - Site URL: your production URL, e.g. `https://<project>.vercel.app`
   - Redirect URLs: `https://<project>.vercel.app/app` and `https://*-<team>.vercel.app/app` (previews)

   Without this, confirmation and reset emails link to `localhost`.

## 2. Telegram

1. Create a bot with [@BotFather](https://t.me/BotFather) (`/newbot`) and keep the token secret.
2. Open the bot in Telegram and press **Start**.
3. To get the chat ID for the contact form: send the bot a message, visit `https://api.telegram.org/bot<TOKEN>/getUpdates` privately and copy `result[].message.chat.id`. For a group, add the bot to it, send a message, and use the negative group ID.

## 3. Vercel

1. **Add New → Project →** import `106724238/KITWRAP_fixed`.
2. Framework preset: **Other**. Build, output and function settings come from `vercel.json`. Leave **Root Directory** empty.
3. **Environment Variables** (Production and Preview):

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_ANON_KEY` | anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key |
   | `TELEGRAM_BOT_TOKEN` | bot token |
   | `TELEGRAM_CHAT_ID` | chat that receives website messages |

4. Deploy. Environment variable changes need a **Redeploy** to take effect.

## Verify

Run these against the production URL:

1. `GET /api/health`: every `config` value is `true`, `database` is `"ok"` and `telegram` shows `"ok (@your_bot)"`.
   - `databaseError: "42501"` means the table grants are missing: run the migration in `supabase/migrations/`.
   - `telegram: "invalid_token"` means Telegram rejected the token: copy it again from @BotFather (`/mybots` → bot → API Token).
2. Refresh `/app` and `/demo`: both load, with no 404. `/does-not-exist` shows the custom 404 page.
3. Contact form on `/`: the success notice shows a reference, and the message arrives in Telegram.
4. `/app`: create an account, confirm the email and sign in. Reload the page and confirm the session persists.
5. Add a contact (whose chat has pressed Start) → **Send test message** → it arrives.
6. **SOS alert** → the message and location pin arrive, and the alert appears in **Alert history**.
7. Sign in as a second account and confirm it cannot see the first account's contacts or alerts.
8. View the page source and JS: no service-role key or bot token appears (`/api/config` returns only the URL and anon key).
