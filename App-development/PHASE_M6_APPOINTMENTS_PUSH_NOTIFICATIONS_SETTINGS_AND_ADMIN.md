# Phase M6: Appointments Agenda, Push Notifications, Settings & Admin Parity

> **Goal:** Deliver a mobile-first Appointments Agenda, production FCM/APNs Push Notification pipeline for follow-up reminders with deep-link routing, grouped Settings (Biometrics/Theme/Language), and mobile Admin Portal parity.

---

## 1. System Design: Distributed Push Notification Pipeline

```mermaid
sequenceDiagram
    participant App as Mobile App (@capacitor/push-notifications)
    participant Auth as Express (/api/auth/device-token)
    participant DB as PostgreSQL (DeviceToken)
    participant Cron as Follow-Up Reminder Worker
    participant Push as FCM (Android) / APNs (iOS)

    App->>Auth: Register FCM/APNs token + platform + deviceId
    Auth->>DB: Upsert DeviceToken (userId, token, active=true)
    Cron->>DB: Query upcoming/overdue FollowUps (idempotent reminderSentAt)
    Cron->>Push: Send notification (no PHI in title/body!)
    Push-->>App: Deliver notification
    App->>App: Tap -> Deep-link to ConsultationId / Appointments
```

- **Zero-PHI Push Payloads**: Notification text must never expose patient names or diagnoses on the lock screen (e.g., `"Follow-up Reminder: 1 scheduled patient follow-up due today. Tap to view."`).
- **Idempotency & Token Hygiene**: Track `reminderSentAt` to prevent duplicate alerts; deactivate tokens on `UNREGISTERED` / `InvalidRegistration` responses from FCM/APNs.

---

## 2. Design System, Elements & Animations

- **Appointments (`DoctorAppointmentsPage.tsx`)**:
  - Default to **Agenda List View** (`Today`, `Upcoming`, `Overdue`) on `< 860px`, with a toggle chip for compact Month Calendar view.
  - 1-tap action pills (`Complete`, `Reschedule`, `Open Consult`) with `ImpactStyle.Light` haptic feedback.
- **Settings (`DoctorSettingsPage.tsx`)**:
  - Grouped mobile list: `Profile`, `Clinic Details`, `Biometric & Device Security`, `Change Password`, `Language (EN/हिं/मरा)`, `Theme (Light/Dark)`.
- **Admin Portal (`AdminPortal.tsx`)**:
  - Mobile slide-over drawer for the 7 Admin tabs (`Overview`, `Doctors`, `Library`, `AI Quality`, `Reports`, `Activity`, `Settings`) with stacked KPI & Doctor verification cards.

---

## 3. Components & Connections

| Component / Module | Connections & Endpoints |
| :--- | :--- |
| `client/src/native/push.ts` | Requests OS permission, registers token via `POST /api/auth/device-token`, handles `pushNotificationActionPerformed` deep links. |
| `DoctorAppointmentsPage.tsx` | `GET /api/doctor/appointments`, `POST /api/doctor/appointments`, `PATCH /api/doctor/appointments/:id`, `PATCH /api/doctor/follow-ups/:id`. |
| `DoctorSettingsPage.tsx` | `POST /api/auth/profile`, `POST /api/auth/change-password`, local biometric preference toggle. |
| `AdminPortal.tsx` | `GET /api/admin/overview`, `GET/POST/PATCH /api/admin/doctors/*`, `/datasets/*`, `/ai/feedback`, `/analytics/outcomes`. |

---

## 4. Wireframe (Appointments Agenda & Deep-Link Flow)

```text
+---------------------------------------+
| Appointments      [ Agenda | Month ]  |
+---------------------------------------+
| [ All ] [ Today (3) ] [ Overdue (1) ] |
|                                       |
| TODAY                                 |
| +-----------------------------------+ |
| | 04:00 PM • Ramesh Patil           | |
| | Follow-up: Hypertension Review    | |
| | [✓ Done] [📅 Resched] [Open ->]   | |
| +-----------------------------------+ |
| OVERDUE                               |
| +-----------------------------------+ |
| | Yesterday • Sunita Rao            | |
| | [✓ Done] [📅 Resched] [Open ->]   | |
| +-----------------------------------+ |
+---------------------------------------+
```

---

## 5. Production Engineering & Acceptance

- **Deep-Link Validation**: Validate `consultationId` / `patientId` from push payloads against authenticated `DoctorPatientAccess` before navigating.
- **Acceptance Criteria**:
  1. Device tokens register/unregister cleanly on login/logout.
  2. Tapping a push notification opens the exact Consultation or Appointments screen (including from cold start).
  3. Appointments Agenda and Admin Portal render cleanly with zero horizontal overflow.
