# Role & Permission Matrix

| Capability / Resource | Ordinary Verified Doctor | Verified Doctor + `canVerifyReferences` | Pending / Suspended Doctor | Operational Admin | Discontinued Roles (`patient`/`student`/`researcher`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Sign In (`Password + 2FA OTP`) | Allowed | Allowed | Pending sees hold screen; Suspended blocked (`403`) | Allowed (Admin Portal) | Blocked (`403` / `410`) |
| Doctor Dashboard & Appointments | Own practice only | Own practice only | Blocked (`403`) | Blocked (`403`) | Blocked |
| Register / Edit / Archive / Restore Patients | Assigned/Created (`403` cross-doctor) | Assigned/Created (`403` cross-doctor) | Blocked (`403`) | Blocked (`403`) | Blocked |
| Consultations, Diagnoses, Plans, Labs, PDF | Assigned patient only | Assigned patient only | Blocked (`403`) | Blocked (`403`) | Blocked |
| Encrypted Report Upload & AI Analysis | Requires `ai_assisted_analysis` consent | Requires `ai_assisted_analysis` consent | Blocked (`403`) | Blocked (`403`) | Blocked |
| General & Patient AI Assistant (SSE) | Allowed | Allowed | Blocked (`403`) | Blocked (`403`) | Blocked (`410`) |
| Search Approved Medical Library | Allowed | Allowed | Blocked (`403`) | Governance list only | Blocked |
| **Verify / Reject Medical References** | **Blocked (`403`)** | **Allowed (`200`)** | Blocked (`403`) | Upload / Archive / Rollback only | Blocked |
| Submit Knowledge Improvement Request | Allowed | Allowed | Blocked (`403`) | Triage (`submitted -> resolved`) | Blocked |
| Provision / Verify / Suspend Doctors | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | Allowed | Blocked |
| Grant/Revoke Reviewer & Issue 24h Recovery Link | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | Allowed | Blocked |
| Admin Reports, Activity Logs, Platform Settings | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | Allowed (Zero PII/PHI) | Blocked |
