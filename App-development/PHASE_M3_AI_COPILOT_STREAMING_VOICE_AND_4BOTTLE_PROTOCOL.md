# Phase M3: AI Copilot Streaming, Voice Dictation & 4-Bottle Protocol

> **Goal:** Deliver a low-latency, mobile-native AI Clinical Copilot with SSE token streaming, `en-IN`/`hi-IN`/`mr-IN` voice dictation, GraphRAG mode switching, `PendingExtraction` confirmation cards, and the interactive **4-Bottle Electropathy Protocol Card**.

---

## 1. System Design & Streaming Architecture

### 1.1 SSE Streaming with Backpressure & AbortControl
Mobile networks (4G/5G switching, clinic Wi-Fi dead zones) require resilient streaming:

```mermaid
sequenceDiagram
    participant UI as ClinicalCopilotPanel
    participant API as api.ts (fetch + AbortController)
    participant Srv as Express SSE (/ai/*/stream)
    participant Engine as Stage 1-6 + GraphRAG

    UI->>API: sendMessage(prompt, mode, graphMode)
    API->>Srv: POST (Accept: text/event-stream)
    Srv->>Engine: Execute deterministic Stage 1-6 + RAG
    loop Token / Event Stream
        Engine-->>Srv: chunk / extraction / protocol JSON
        Srv-->>API: data: {...}\n\n
        API-->>UI: Batched rAF state update (prevents 60Hz re-render jank)
    end
    Note over UI,API: User taps Stop -> AbortController.abort()
    Note over API,Srv: Network drop -> Partial message preserved + Retry chip
```

- **Render Throttling**: Buffer incoming SSE text chunks and flush to React state at most once per `50ms` (`requestAnimationFrame` / interval) so long Markdown + Devanagari responses scroll smoothly at 60fps.
- **Auto-Scroll Lock**: Automatically scroll to bottom during streaming *only* if the user hasn't scrolled up to read earlier citations.

### 1.2 Voice Dictation Pipeline (`useVoiceInput.ts`)
- **Web / Android WebView**: Uses `SpeechRecognition` / `webkitSpeechRecognition` with `en-IN`, `hi-IN`, `mr-IN`.
- **iOS WKWebView Fallback**: WKWebView restricts Web Speech API; bridge via Capacitor Speech Recognition plugin (`@capacitor-community/speech-recognition`) inside `useVoiceInput.ts` so iOS and Android behave identically.

---

## 2. Design System, Elements & Animations

### 2.1 AI Chat & Protocol Card Elements
- **Mode Switcher Pill**: `Patient Consultation` vs `General Knowledge` + GraphRAG mode selector (`Auto`, `Local`, `Global`, `Hybrid`).
- **Voice Mic Animation**: Concentric `#2A6F68` pulse ring (`scale(1 -> 1.35)`, `opacity(0.6 -> 0)`, `1.2s infinite`) + `ImpactStyle.Medium` haptic on start/stop.
- **4-Bottle Protocol Card (`FourBottleProtocolCard.tsx`)**:
  - **Safety Intercept Banner**: High-contrast `#FEF2F2` / `#DC2626` banner + `NotificationType.Warning` haptic when emergency red flags or R.E./pediatric contraindications trigger.
  - **Option A / Option B Segmented Toggle**: `180ms` sliding pill.
  - **Bottle 1–4 Accordion Cards**: Collapsed summary (`Bottle 1: Main S1 • Supp C1`) expandable to show full dilution, dosage schedule, electricity polarity, and `Adopt Protocol` CTA (`NotificationType.Success` haptic).
- **PendingExtraction Cards**: Inline `Confirm` / `Reject` buttons for AI-extracted allergies, symptoms, vitals, medications, and history.

---

## 3. Components & Connections

| Component | Connections & Endpoints |
| :--- | :--- |
| `DoctorAiAssistantPage.tsx` | `GET /api/doctor/ai/conversations`, `GET/PATCH/DELETE /api/doctor/ai/conversations/:convId` (history in slide-over drawer on mobile). |
| `ClinicalCopilotPanel.tsx` | `POST /api/doctor/consultations/:id/ai/message/stream`, `POST /api/doctor/ai/general-knowledge/stream`, `GET /api/doctor/consultations/:id/ai/history`, `POST .../extractions/:eid/confirm`, `POST /api/doctor/ai/feedback`. |
| `FourBottleProtocolCard.tsx` | Renders `DualProtocolOptimizationOutput` (`optionA` / `optionB`), invokes `onAdoptProtocol(protocol)` → `POST /api/doctor/consultations/:id/treatment-plan`. |
| `MarkdownMessage.tsx` | Renders GFM tables inside horizontally scrollable wrappers (`overflow-x: auto`) so clinical tables never break mobile width. |

---

## 4. Wireframe (Mobile AI Copilot & 4-Bottle Card)

```text
+---------------------------------------+
| [=History] AI Copilot   [Patient | GK]|
+---------------------------------------+
| [GraphRAG: Hybrid v]                  |
|                                       |
| AI: Stage 1-6 Protocol Ready          |
| +-----------------------------------+ |
| | 4-Bottle Protocol  [Opt A | Opt B]| |
| | v Bottle 1: Constitutional        | |
| |   Main: S1 (30C) | Supp: C1       | |
| |   10 drops TID • Warm water       | |
| | > Bottle 2: Organ / Drainage      | |
| | [   Adopt Protocol to Plan   ->  ]| |
| +-----------------------------------+ |
| [👍] [👎] [📋 Copy] [🚩 Flag]         |
+---------------------------------------+
| [📎] [Ask or dictate...   ] [🎙️] [➤] |
+---------------------------------------+
```

---

## 5. Production Engineering & Acceptance

- **Keyboard Avoidance**: Sticky composer sits cleanly above the soft keyboard (`env(keyboard-inset-height)` / Capacitor Keyboard plugin).
- **Acceptance Criteria**:
  1. SSE streaming renders tokens smoothly without jank or horizontal overflow on tables.
  2. Voice dictation works on both Android and iOS in `en-IN`, `hi-IN`, and `mr-IN`.
  3. Adopting `Option A` or `Option B` triggers haptic confirmation and persists structured treatment items.
