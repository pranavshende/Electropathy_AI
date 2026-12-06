# Desktop Web vs. Mobile Web vs. Native Mobile App Comparison

> **Audit Scope & Constraint:** Strictly read-only inspection of responsive layout behavior across `client/` and repository folders (`project_Structure/`, `client/`, `server/`).

---

## 1. Native Mobile Application Status

- **Does a Native iOS or Android App Exist?** **No.**
- **Repository Check:** There is no React Native, Flutter, Swift, Kotlin, or Expo mobile codebase in `/Volumes/Projects/Electropathy_AI`. The `project_Structure/` folder contains planning documents and helper form/documentation markdown/scripts only.
- **Actual Mobile Experience:** Doctors and Admins access Electropathy AI through a **responsive web browser** (`https://electropathyai.pranavshende.online`).

---

## 2. Feature & Layout Comparison Table

| Experience / Capability | Desktop Web (`>= 1024px`) | Tablet Web (`768px – 1023px`) | Mobile Web (`< 768px` / `< 860px`) | Native Mobile App |
| :--- | :--- | :--- | :--- | :--- |
| **Doctor Navigation** | Persistent collapsible left navy-teal sidebar (`#0B2D3E`) with 8 links, language toggle, theme toggle, profile badge, Sign Out | Sidebar transitions below `860px` to compact top header + slide-over drawer | Compact mobile top bar + full slide-over drawer with all 8 Doctor items | **Missing** (Not built) |
| **Doctor Overview** | Multi-column KPI grid (`4` cards), `5` quick action buttons, 2-column content layout | Condensed responsive multi-column grids (`<1023px` media queries) | Stacked single-column KPIs, scrollable/wrapped quick actions, stacked cards | **Missing** |
| **AI Assistant** | Persistent left chat history sidebar + main chat area side-by-side | Narrower sidebar + chat workspace | Stacked / toggleable history & chat composer (`ClinicalCopilotPanel`) | **Missing** |
| **Patients Directory & Registration** | Table/list rows with badges + centered multi-section modal | Adapted responsive rows + centered modal | Card/compact row view + scrollable modal sections | **Missing** |
| **Patient Clinical Profile (9 Tabs)** | Full header + horizontal 9-tab bar + multi-column clinical cards | Horizontal scrollable tabs + compact cards | Stacked header actions + scrollable horizontal tabs + single-column forms | **Missing** |
| **Consultation Workspace** | Simultaneous **3-panel split view** (`25% Patient Info` \| `45% AI Assistant` \| `30% Docs & Plan`) | Compact 3-panel layout above `768px`; switches to tabs below `768px` | **3-Tab Switcher** (`Patient Info`, `AI Assistant`, `Docs & Plan`) so only one panel is on screen at a time | **Missing** |
| **Appointments** | Full List + Month Calendar grid side-by-side / wide calendar | Responsive month calendar grid + action buttons | Tighter mobile calendar cells / List view preferred for small screens | **Missing** |
| **Medical Library & Protocol Card** | Wide search bar, 8 category tabs, verification queue, Four-Bottle calculator | Responsive stacked filters + protocol card | Stacked search/filters + single-column protocol calculator | **Missing** |
| **Admin Portal (7 Tabs)** | Persistent Admin sidebar + 8 KPI cards (`Overview`) + 2-column management grids | Condensed responsive grids | Responsive stacked cards and tables; Admin Portal shares same web shell | **Missing** |
| **Offline Access / Push Alerts** | Requires internet; Reminders only inside Overview card | Requires internet; in-app only | Requires internet; no OS-level push notifications or SMS reminders (`FEAT-050`, `FEAT-084`) | **Missing** |

---

## 3. Summary Assessment

- **What Works Well on Mobile Web:** Core clinical parity is preserved — doctors do **not** lose pages on mobile browsers (`<860px` slide-over drawer preserves all 8 pages, and Consultation Workspace's 3-tab mobile switcher at `<=768px` keeps AI chat, patient summary, and diagnosis/treatment editing usable on phones).
- **Main Mobile Gaps:**
  1. No native iOS/Android app (`FEAT-084`), offline mode, or camera-native scanner UX beyond standard browser file upload (`Reports & Documents`).
  2. No mobile push or SMS notifications for upcoming/overdue appointments (`FEAT-050`).
  3. Month Calendar grid (`Appointments`) and dense clinical tables feel tighter on narrow screens compared with dedicated mobile list cards.
