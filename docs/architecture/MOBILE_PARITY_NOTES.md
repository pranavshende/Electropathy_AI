# Mobile Web Parity & Responsive Design Notes

- **Scope Boundary**: Native iOS/Android applications (`FEAT-084`) remain out of scope; mobile clinicians and administrators use the responsive web application.
- **Unified Responsive Breakpoints (`global.css`, `ClinicalSidebar.tsx`, `AdminPortal.tsx`)**:
  - Desktop (`1440x900`): Sticky dark slate sidebar with **6 primary items** + footer Profile Menu popover.
  - Mobile (`390x844`): Slide-over navigation drawer with all 6 primary destinations + Profile Menu actions (`My Profile`, `Theme`, `Language`, `Password`, `Sign Out`).
- **Browser-Verified Measurements (`playwrightUiE2ETest.ts`, Google Chrome 158)**:
  - Doctor Desktop (`1440x900`) horizontal overflow: **0 px** (`scrollWidth <= innerWidth + 1`)
  - Doctor Mobile (`390x844`) horizontal overflow: **0 px**
  - Admin Mobile (`390x844`) horizontal overflow: **0 px**
