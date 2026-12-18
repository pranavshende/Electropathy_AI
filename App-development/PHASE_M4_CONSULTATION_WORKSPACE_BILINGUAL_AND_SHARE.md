# Phase M4: Consultation 3-Tab Workspace, Bilingual Forms & Native Share

> **Goal:** Optimize the 3-tab Consultation Workspace (`Patient Info` | `AI Copilot` | `Docs & Plan`) for one-handed mobile charting with Optimistic Concurrency Control (`version`), bilingual `BiLabel`/`BiInput` phonetic entry, and native WhatsApp/PDF sharing of Regional Patient Copy instructions.

---

## 1. System Design & Concurrency Architecture

### 1.1 Optimistic Concurrency Control (OCC) & Zero-PHI Autosave
Doctors may start a consultation on Desktop and finish it on Mobile (or vice versa).
- **In-Memory Snapshot Diffing**: `ConsultationDetailView.tsx` tracks `lastSavedSnapshotRef` strictly in memory (never writing PHI to `localStorage` or `IndexedDB`).
- **OCC Version Lock**: Every `PATCH /api/doctor/consultations/:consultationId` sends `version`. If the server returns `409 Conflict`, the UI transitions `autosaveState` to `'conflict'` and presents a non-destructive **"Reload Latest"** vs **"Overwrite with My Notes"** sheet.
- **Tab Switch Flush**: Switching between `Patient Info`, `AI Copilot`, and `Docs & Plan` triggers an immediate debounced flush if dirty.

---

## 2. Design System, Bilingual Input & Animations

- **3-Tab Mobile Switcher (`.consultation-mobile-tabs`)**:
  - Sticky segmented bar below patient header (`Patient Info` | `AI Copilot` | `Docs & Plan`) with unread/unsaved dot indicator.
- **Bilingual Elements (`BiLabel.tsx` & `BiInput.tsx`)**:
  - `BiLabel`: Renders `English / हिंदी` or `English / मराठी` side-by-side.
  - `BiInput`: Touch-friendly `EN` / `हिं` / `मरा` script pill (`36px` min height) + phonetic Roman-to-Devanagari transliteration (`transliteration.ts`) + horizontal scrollable `COMMON_COMPLAINT_CHIPS`.
- **Autosave Pill Animation**: Crossfades smoothly between `Saving…` (`.spin`), `Saved 14:22` (`--success`), and `Conflict` (`--danger`).

---

## 3. Components & Connections

| Component | Connections & Native Bridges |
| :--- | :--- |
| `ConsultationDetailView.tsx` | `GET /api/doctor/consultations/:id`, `PATCH /api/doctor/consultations/:id`, `POST .../confirm-diagnosis`, `POST .../treatment-plan`, `POST .../investigations`, `POST .../follow-ups`. |
| `BiLabel.tsx`, `BiInput.tsx` | Dual-language labels & phonetic Devanagari input preserving canonical English clinical keys for Stage 3–6. |
| `client/src/native/share.ts` | `@capacitor/share` + `@capacitor/filesystem` for sharing Regional Patient Copy (`en`/`hi`/`mr`) to WhatsApp/SMS or saving/printing `?format=html` UTF-8 Devanagari report (`GET /api/doctor/consultations/:id/report`). |

---

## 4. Wireframe (`Docs & Plan` Tab + Patient Copy Share)

```text
+---------------------------------------+
| <- Ramesh Patil (45M)   [Saved 14:22] |
| [Patient Info] [AI Copilot] [*Docs*]  |
+---------------------------------------+
| Provisional / Confirmed Diagnosis     |
| [ Essential Hypertension (Stage 1)  ] |
|                                       |
| Adopted 4-Bottle Treatment Plan       |
| • Bottle 1: S1 (Main) + C1 (Supp)     |
| • Bottle 2: L1 (Main) + F1 (Supp)     |
|                                       |
| Patient Copy (हिंदी / मराठी / EN)     |
| +-----------------------------------+ |
| | बोतल 1: सुबह-दोपहर-शाम 10 बूंद... | |
| | [📤 Share WhatsApp] [🖨️ Print PDF]| |
| +-----------------------------------+ |
+---------------------------------------+
```

---

## 5. Production Engineering & Acceptance

- **Devanagari PDF/HTML Integrity**: Use `?format=html` UTF-8 report (`Noto Sans Devanagari`) rendered via native print/WebView share so Hindi/Marathi instructions never garble.
- **Acceptance Criteria**:
  1. Autosave persists edits across tab switches without losing focus or writing PHI to disk.
  2. OCC `409 Conflict` surfaces a clear resolution prompt.
  3. Regional Patient Copy shares cleanly to WhatsApp/SMS with intact Devanagari script.
