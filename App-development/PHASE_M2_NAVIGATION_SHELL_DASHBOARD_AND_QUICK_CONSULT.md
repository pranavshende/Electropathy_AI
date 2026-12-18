# Phase M2: Mobile Navigation Shell, Doctor Dashboard & Quick Consult

> **Goal:** Deliver a thumb-first mobile navigation shell (5-tab bottom bar + `More` drawer + slide-up Bottom Sheets), responsive Doctor Dashboard with 2×2 KPIs, and a ≤ 3-tap **Quick Consult** workflow.

---

## 1. System Design & State Architecture

### 1.1 Navigation & Sheet Layering
Desktop uses a persistent left sidebar + centered modals. Mobile (`<= 860px`) replaces this with a **3-tier spatial hierarchy**:
1. **Top App Bar**: Sticky clinic title + `ServiceStatusBar compact` (API / DB / RAG health dots) + `Reconnecting…` pill when offline.
2. **Primary Viewport**: 5 primary destinations switched via `.mobile-bottom-bar`.
3. **Overlay Layer**:
   - **Slide-over `More` Drawer**: Houses `Appointments`, `Medical Library`, `Settings`, `Admin Portal` (if admin), `Language` (`EN | हिं | मरा`), `Theme` (`Light | Dark`), and `Sign Out`.
   - **Bottom Sheets (`< 640px`)**: `Quick Consult`, `Register New Patient`, and `Docked AI Copilot`.

### 1.2 Stale-While-Revalidate (SWR) & Lifecycle Awareness
- `DoctorDashboard.tsx` fetches `GET /api/doctor/dashboard` and `GET /api/doctor/patients?limit=30` in parallel (`Promise.all`).
- **In-Memory SWR**: Keep the last dashboard snapshot in React state/context during the active session so switching tabs (`Overview` → `Patients` → `Overview`) renders instantaneously with zero flicker while revalidating silently in the background.
- **Background Pause**: `ServiceStatusBar.tsx` 30-second health polling pauses on `appStateChange` (`isActive === false`) to preserve battery and cellular data.

---

## 2. Design System, Elements & Animations

### 2.1 Bottom Navigation & Bottom Sheet Specs
- **Bottom Bar (`.mobile-bottom-bar`)**:
  - 5 equal columns (`Dashboard`, `AI`, `Patients`, `Consults`, `More`), `min-height: 56px + env(safe-area-inset-bottom)`.
  - Background `#111C26`, active icon/text `#5EEAD4`, inactive `#94A3B8`.
- **Bottom Sheet Pattern (`MobileBottomSheet.tsx`)**:
  - Drag handle (`36×4px`, `#D3CFC5`), `border-radius: 18px 18px 0 0`, `max-height: 90vh`, sticky header + scrollable body + sticky footer CTA.
  - **Animation**: `translateY(100%) -> translateY(0)` (`260ms cubic-bezier(0.22, 1, 0.36, 1)`) + backdrop `rgba(0,0,0,0.45)` fade (`180ms`).
- **Haptics (`client/src/native/haptics.ts`)**:
  - `ImpactStyle.Light` on bottom-bar tab switch, chip tap, and pull-to-refresh trigger.
  - `NotificationType.Success` on Quick Consult creation or patient registration.

---

## 3. Components & Adaptations

| Component | Mobile Implementation |
| :--- | :--- |
| `ClinicalSidebar.tsx` | Renders `.mobile-bottom-bar` + `More` slide-over drawer with `48px` row height and `44×44px` close button. |
| `DoctorDashboard.tsx` | 2×2 KPI grid (`.kpi-number` in `JetBrains Mono`), horizontal Quick Action buttons (`Quick Consult`, `Docked AI`, `New Patient`), Recent Patients cards, Follow-up reminder cards with 1-tap `Done`. |
| `DoctorPatientRegistrationModal.tsx` | Renders inside `MobileBottomSheet` on `< 640px` with single-column `.wizard-form-grid` and sticky `Register Patient` button. |
| `ServiceStatusBar.tsx` | Compact 3-dot status pill in top bar; tapping opens a status popover showing DB latency, indexed chunks, and GraphRAG entities. |

---

## 4. Wireframe & API Connections

```text
+---------------------------------------+
| Dr. Sharma Clinic   [● API ● DB ● AI] |
+---------------------------------------+
| +----------------+ +----------------+ |
| | 142  Patients  | | 8  Today       | |
| +----------------+ +----------------+ |
| +----------------+ +----------------+ |
| | 5  Follow-ups  | | 12 AI Threads  | |
| +----------------+ +----------------+ |
| [ + Quick Consult ] [ Ask AI Copilot ]|
|                                       |
| Recent Patients                 See > |
| +-----------------------------------+ |
| | Ramesh Patil (45M) • HTN          | |
| | [Consult]  [AI]                   | |
| +-----------------------------------+ |
+---------------------------------------+
| [Home] [AI] [Patients] [Consults] [=] |
+---------------------------------------+
```

- **Connections**:
  - `GET /api/doctor/dashboard` → KPIs, `recentPatients`, `recentConsultations`, `upcomingFollowUps`, `unreadNotifications`, `recentAiConversations`.
  - `GET /api/doctor/patients?limit=30` → Quick Consult patient picker.
  - `POST /api/doctor/patients/:patientId/consultations` → Creates consultation and navigates directly into `ConsultationDetailView`.
  - `PATCH /api/doctor/follow-ups/:followUpId` → 1-tap mark follow-up done.
  - `PATCH /api/doctor/notifications/:notificationId/read` → Mark notification read.

---

## 5. Production Engineering & Acceptance

- **Pull-to-Refresh**: Custom overscroll/refresh trigger on Dashboard (`loadDashboard()`) with `aria-live` status update.
- **Zero Horizontal Overflow**: Verified at `360px`, `390px`, and `430px` widths.
- **Acceptance Criteria**:
  1. Doctor can switch all 5 bottom tabs + `More` destinations with zero layout shift.
  2. Quick Consult (select patient → voice/chip chief complaint → start consultation) completes in ≤ 3 taps.
  3. Pull-to-refresh updates KPIs and follow-ups cleanly.
