# Architecture notes

## Alert state machine (web app, `public/js/app.js`)

```
IDLE ──event──▶ COUNTDOWN (30 s, sound + vibration + BLE cmd 1)
  ▲                 │ "I'm okay" → IDLE (cmd 0)
  │                 ▼ timeout
  └── 60 s ── SENT  (POST /api/alert with bpm + GPS; "false alarm" available for 20 s)
```

- SOS from the wearable skips the countdown (a deliberate press).
- Heart rate: 2 consecutive windows above 150 or below 40 bpm, or 3 irregular windows, start a countdown. High and irregular readings are ignored while the IMU reports activity.

## Firmware (`firmware/kitwrap/kitwrap.ino`)

- Wiring: I²C SDA = GPIO4, SCL = GPIO5; SOS button GPIO3 → GND; motor via S8050 on GPIO6.
- Heart rate: 20 s measuring / 40 s resting. The optical LEDs are switched off while resting to save power.
- Fall: impact above 2.5 g, then about 2 s with |a| within 0.35 g of 1 g. Movement after the impact cancels it.
- SOS: double press within 0.6 s.

## Server request flow (`api/alert.js`)

1. `requireUser` verifies the JWT with Supabase Auth. A missing env var returns 503; an invalid token returns 401 `SESSION_EXPIRED`.
2. Validate the type, bpm (1–250) and coordinates.
3. Load the profile and contacts, filtered by `user.id`.
4. Apply a per-user 3 s cooldown (`profiles.last_alert_at`).
5. Escape HTML and broadcast to all contacts with per-chat error isolation (8 s timeout each).
6. Insert into `alerts` with the sent and failed counts.

## Auth bug root cause

See [README → Security](../README.md#fixed-cannot-read-properties-of-null-reading-auth).
