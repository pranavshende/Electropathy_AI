# Phase M5: Patient Clinical Profile, Native Camera Scanner & Medical Library

> **Goal:** Adapt the 9-tab Patient Clinical Profile and Patients Directory for mobile, build a native Camera Document Scanner pipeline (`MedicalDocument`), and make the Medical Library + GraphRAG Explorer touch-native.

---

## 1. System Design & Media Pipeline

### 1.1 Native Camera Capture & Upload Pipeline
Lab reports and handwritten prescriptions captured on modern phone cameras are 5–12 MB, which can hit the server's `10 MB` Multer limit or fail on slow clinic 4G:

```mermaid
flowchart LR
    Cam["@capacitor/camera (Photo / Gallery)"] --> Compress["Canvas / Native Resize (Max 1600px, JPEG 85%)"]
    Compress --> Strip["Strip EXIF GPS Metadata"]
    Strip --> Upload["POST /api/doctor/patients/:id/documents (multipart/form-data)"]
    Upload --> Encrypt["Server Encrypted Storage"]
    Encrypt --> AI["Optional 1-Tap POST /api/doctor/documents/:docId/analyze"]
```

- **Client-Side Compression**: Resize to max `1600px` longest edge at `0.85` JPEG quality (`< 800 KB` typical), stripping EXIF location metadata for privacy.
- **Doctor-Patient Isolation**: All queries remain strictly scoped to `DoctorPatientAccess` on the backend.

---

## 2. Design System, Elements & Animations

- **Patients Directory (`DoctorPatientsDirectory.tsx`)**:
  - Sticky search input + filter pills (`All`, `Recent`, `Archived`) + stacked Patient Cards (`12px` radius, `14px` padding) replacing desktop tables.
- **Patient Clinical Profile (`PatientClinicalProfile.tsx`)**:
  - Sticky compact header showing Name, Age/Gender, Masked Mobile, and a persistent red **Allergy Alert** badge if allergies exist.
  - Horizontal snap-scrolling **9-Tab Bar** (`Overview`, `History`, `Consultations`, `Treatments`, `Vitals`, `Documents`, `AI Conversations`, `Follow-ups`, etc.) with `.hide-scrollbar`.
- **GraphRAG Explorer (`KnowledgeGraphExplorer.tsx`)**:
  - Touch pan/pinch-zoom canvas with tap-to-inspect entity bottom sheet (`GET /api/doctor/rag/entities/:id`).

---

## 3. Components & Connections

| Component | Connections & Endpoints |
| :--- | :--- |
| `DoctorPatientsDirectory.tsx` | `GET /api/doctor/patients`, `POST /api/doctor/patients/:id/archive`, `POST .../restore`. |
| `PatientClinicalProfile.tsx` | `GET /api/doctor/patients/:id`, `POST .../vitals`, `/medical-history`, `/allergies`, `/medications`, `/lifestyle`, `/consents`, `GET .../timeline`. |
| `client/src/native/camera.ts` | `@capacitor/camera` → `Blob` → `POST /api/doctor/patients/:id/documents` → `POST /api/doctor/documents/:docId/analyze`. |
| `DoctorMedicalLibraryPage.tsx` & `KnowledgeGraphExplorer.tsx` | `GET /api/doctor/medical-library`, `GET /api/doctor/knowledge/pending`, `POST .../verify`, `GET /api/doctor/rag/graph`. |

---

## 4. Wireframe (Patient Profile + Camera Scanner)

```text
+---------------------------------------+
| <- Ramesh Patil (45M) • [!] Sulfa     |
| [Overview][Vitals][Docs*][History]  > |
+---------------------------------------+
| +-----------------------------------+ |
| | [📷 Scan Report] [📄 Pick PDF/Img]| |
| +-----------------------------------+ |
|                                       |
| • Lab_CBC_16Dec.jpg (640 KB)          |
|   [🔍 Analyze with AI]  [👁️ View]     |
| • Old_Prescription.pdf                |
|   Extracted: 3 items verified         |
+---------------------------------------+
```

---

## 5. Production Engineering & Acceptance

- **Memory Management**: Revoke `URL.createObjectURL()` previews immediately after upload to prevent WebView memory bloat on low-RAM Android devices.
- **Acceptance Criteria**:
  1. Camera capture compresses, uploads, and triggers AI extraction cleanly under 10 MB.
  2. All 9 Patient Profile tabs scroll smoothly with zero horizontal page overflow.
  3. Medical Library search and GraphRAG subgraph inspection work via touch gestures.
