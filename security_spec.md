# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Unified Multi-Device Shared Workspace & Supervised Staff Self-Registration**: Verified Google users (`request.auth.token.email_verified == true`) can self-register once in `/clinicMembers/{uid}` (`workspaceId == 'gili_clinic_main'`, `role == 'staff'`, `active == false`, `approvalStatus == 'pending'`, clinical `picRole`). Only the Clinic Admin email (`masayatai110@gmail.com`) holds `'admin'` / `'PIC'` privileges and can approve/reject registrations (`approvalStatus: 'approved' | 'rejected'`, `active: true | false`), manage roles, or configure `moduleOverrides` / `customMenus`. Pending or unapproved accounts cannot read or write any clinical data.
2. **Scoped Shared Clinical Queries & Ownership Binding**: All shared clinic collections (`patients`, `registrations`, `emrNotes`, `labOrders`, `prescriptions`, `medications`, `invoices`, `clinicMeta`, `moduleOverrides`, `customMenus`, `customMenuEntries`, `clinicMembers`) require `isClinicMember()` and query/enforce `workspaceId == 'gili_clinic_main'`, with `ownerId == request.auth.uid` stamped on creation and immutable on update.
3. **Relational Referential Integrity**: Every `registrations`, `emrNotes`, `labOrders`, `prescriptions`, and `invoices` document MUST reference an existing (or atomically batch-created) `/patients/{patientId}` document via `existsAfter()`. Every `customMenuEntries` document MUST reference an existing `/customMenus/{menuId}` document via `existsAfter()`.
4. **Strict Temporal Integrity**: `createdAt == request.time` on creation and immutable on update; `updatedAt == request.time` on both create and update.
5. **PII Isolation**: Staff email and phone are stored strictly in `/users/{userId}/private/{docId}` readable only by `isOwner(userId) || isAdmin()`, never stored on `/clinicMembers/{memberId}` or public user profiles.
6. **Terminal State Locking**: Once an `Invoice` reaches `status == 'paid_off'`, a `Registration` reaches `status == 'succeed'`, an `EmrNote` reaches `status == 'signed'`, a `LabOrder` reaches `status == 'completed'`, or a `Prescription` reaches `status == 'completed'`, non-admin staff cannot overwrite or regress the record.
7. **Verified Auth & Bounded Payloads**: Every operation requires `request.auth.token.email_verified == true`, valid regex document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), strict `hasAll`/`hasOnly` field checks, and bounded strings/arrays (`size() <= 20`, role lists `<= 6` checked via `hasOnly`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a patient with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creating an invoice -> `PERMISSION_DENIED`.
3. **Identity Spoofing**: Staff user creating a patient with `ownerId: "user_B"` instead of their own `uid` -> `PERMISSION_DENIED`.
4. **Privilege Escalation & Self-Approval**: Non-admin user creating `/clinicMembers/{uid}` with `role: "admin"`, `picRole: "PIC"`, `active: true`, or `approvalStatus: "approved"`, or updating their own `approvalStatus` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating a registration with extra key `isAdminApproved: true` -> `PERMISSION_DENIED`.
6. **Orphaned Record Creation**: Creating an invoice referencing a non-existent `patientId: "missing_patient"` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: Creating a lab order with `createdAt` set to a client-supplied past Date instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Writing to `/patients/bad$id_exceeding_...` with invalid characters -> `PERMISSION_DENIED`.
9. **Array Exhaustion (DoW)**: Creating an invoice with 25 medication items (`size() > 20`) -> `PERMISSION_DENIED`.
10. **Terminal State Bypass**: Non-admin updating an already `paid_off` invoice back to `unpaid` -> `PERMISSION_DENIED`.
11. **Workspace Boundary Escape / Pending or Deactivated Member**: Querying or writing records with `workspaceId != 'gili_clinic_main'`, or reading/writing while `approvalStatus != 'approved'` or `active == false` -> `PERMISSION_DENIED`.
12. **PII Cross-Read**: User B reading `/users/userA/private/contact` -> `PERMISSION_DENIED`.
