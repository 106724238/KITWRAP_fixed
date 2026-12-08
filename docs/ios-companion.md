# iOS companion app: proposed architecture

## Why it is needed

Every browser on iPhone and iPad uses Apple's WebKit engine, which does not implement the Web Bluetooth API. The KITWRAP website therefore works fully on iOS (sign-in, contacts, test messages, SOS and simulated alerts using the phone's GPS, and the 3D Studio), but it cannot pair with the wearable directly. Installing the PWA does not change this.

## Proposed design

```
Wearable (ESP32-C3, unchanged firmware)
   │  BLE GATT — same service/characteristics as the web app
   ▼
iOS app (Swift / SwiftUI)
   ├─ CoreBluetooth central: scan for service 12345678-…-def0,
   │   subscribe to …def1 (4-byte packets), write …def2 (vibration)
   ├─ Same alert state machine: HR windows, 30 s countdown, cooldown
   ├─ CoreLocation for GPS
   ├─ Supabase Swift SDK for auth (same project, same users)
   └─ HTTPS → existing /api/alert, /api/profile, /api/cancel (unchanged)
```

- **No backend changes.** The app calls the same API with the user's Supabase access token.
- **Background operation.** Enable the `bluetooth-central` background mode and use state restoration, so the app keeps receiving SOS and fall events while the phone is locked. This is the main advantage over the web app.
- **Notifications.** A local notification with a Cancel action replaces the on-screen countdown when the app is in the background.
- **Distribution.** TestFlight for a university demo. App Store review requires the usual privacy disclosures for location and health-related data.

## Alternative architectures considered

| Option | Trade-off |
|---|---|
| Wi-Fi on the ESP32-C3 posting directly to the API | Works without a phone, but needs network provisioning, uses more power, and has no GPS. |
| Cellular / LTE-M module | Phone-independent alerts, but adds cost, size and a SIM. |
| Third-party "BLE browser" apps on iOS | Non-standard and unreliable, so not recommended for a safety feature. |
