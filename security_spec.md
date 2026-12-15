# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Identity & Admin-Only Cloud Storage Integrity**: Cloud Firestore storage for every clinic record (`patients`, `registrations`, `emrNotes`, `labOrders`, `prescriptions`, `medications`, `invoices`, `clinicMeta`, `staffMembers`, `moduleOverrides`, `customMenus`, `customMenuEntries`, `clinicSettings`) is restricted exclusively to the verified Admin email (`masayatai110@gmail.com`) with `ownerId == request.auth.uid` bound on creation and immutable on update.
2. **Relational Referential Integrity**: Every `registrations`, `emrNotes`, `labOrders`, `prescriptions`, and `invoices` document MUST reference an existing (or atomically batch-created) `/patients/{patientId}` document via `existsAfter()`. Every `customMenuEntries` document MUST reference an existing `/customMenus/{menuId}` document via `existsAfter()`.
3. **Strict Temporal Integrity**: `createdAt == request.time` on creation and immutable on update; `updatedAt == request.time` on both create and update.
4. **PII Isolation**: Staff email/phone are stored in `/users/{userId}/private/{docId}` readable only by the owner or verified admin (`masayatai110@gmail.com`). Patient and staff roster records are strictly restricted to verified admin (`masayatai110@gmail.com` with `email_verified == true`).
5. **Terminal State Locking**: Once an `Invoice` reaches `status == 'paid_off'`, a `Registration` reaches `status == 'succeed'`, an `EmrNote` reaches `status == 'signed'`, or a `LabOrder` reaches `status == 'completed'`, non-admin users cannot overwrite or regress the document.
6. **Verified Auth & Bounded Payloads**: Every write requires `request.auth.token.email_verified == true`, valid regex document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), strict `hasAll`/`hasOnly` field checks, and bounded strings/arrays (`size() <= 20`, role lists `<= 6` strictly checked via `hasOnly`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a patient with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creating an invoice -> `PERMISSION_DENIED`.
3. **Identity Spoofing**: Non-admin user creating a patient with `ownerId: "user_B"` or their own `uid` -> `PERMISSION_DENIED`.
4. **Privilege Escalation**: Staff user creating `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating a registration with extra key `isAdminApproved: true` -> `PERMISSION_DENIED`.
6. **Orphaned Record Creation**: Creating an invoice referencing a non-existent `patientId: "missing_patient"` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: Creating a lab order with `createdAt` set to a client-supplied past Date instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Writing to `/patients/bad$id_exceeding_...` with invalid characters -> `PERMISSION_DENIED`.
9. **Array Exhaustion (DoW)**: Creating an invoice with 25 medication items (`size() > 20`) -> `PERMISSION_DENIED`.
10. **Terminal State Bypass**: Non-admin updating an already `paid_off` invoice back to `unpaid` -> `PERMISSION_DENIED`.
11. **Non-Admin Cloud Write / Read Scraping**: Any non-admin email attempting to read or write `patients`, `invoices`, or `staffMembers` in Firestore -> `PERMISSION_DENIED`.
12. **PII Cross-Read**: User B reading `/users/userA/private/contact` -> `PERMISSION_DENIED`.
