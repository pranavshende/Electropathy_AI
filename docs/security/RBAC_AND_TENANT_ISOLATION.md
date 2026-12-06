# RBAC & Tenant Isolation

## 1. Enforcement Architecture
- **Role Gate (`authMiddleware.ts`)**: Distinguishes `admin`, verified `doctor`, `pending`/`suspended` doctor, and legacy `patient`/`student`/`researcher` (permanently blocked with `403`/`410`).
- **Practitioner-Tenant Ownership**: Every clinical resource checks `doctorId` match (`DoctorPatientAccess` or `Consultation.doctorId` or `AIConversation.doctorId`) and throws `ForbiddenPatientAccessError` -> HTTP `403`.
- **Medical Reference Governance**: Separated via `Doctor.canVerifyReferences` (`false` by default). Only Admin can grant/revoke reviewer authority (`PATCH /api/admin/doctors/:id/reviewer`).
- **Zero-PHI Operational Admin Boundary**: Admin endpoints aggregate anonymized statistics only and mask clinical patient references (`[MASKED_PATIENT_REF]`) in `auditService.getLogs`.
