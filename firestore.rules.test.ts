/**
 * Security Rules TDD Suite for Gili Emergency Medical Clinic
 * Verifies that all 12 Dirty Dozen adversarial payloads are rejected with PERMISSION_DENIED.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated patient write', expected: 'PERMISSION_DENIED', collection: 'patients' },
  { id: 2, name: 'Unverified email invoice write', expected: 'PERMISSION_DENIED', collection: 'invoices' },
  { id: 3, name: 'OwnerId spoofing on patient create', expected: 'PERMISSION_DENIED', collection: 'patients' },
  { id: 4, name: 'Self-assigned admin role on user profile', expected: 'PERMISSION_DENIED', collection: 'users' },
  { id: 5, name: 'Shadow ghost field injection on registration', expected: 'PERMISSION_DENIED', collection: 'registrations' },
  { id: 6, name: 'Orphaned invoice without existing patient', expected: 'PERMISSION_DENIED', collection: 'invoices' },
  { id: 7, name: 'Client-forged createdAt timestamp on lab order', expected: 'PERMISSION_DENIED', collection: 'labOrders' },
  { id: 8, name: 'Invalid path ID poisoning', expected: 'PERMISSION_DENIED', collection: 'patients' },
  { id: 9, name: 'Oversized medications array > 20 items', expected: 'PERMISSION_DENIED', collection: 'invoices' },
  { id: 10, name: 'Terminal paid_off invoice status regression', expected: 'PERMISSION_DENIED', collection: 'invoices' },
  { id: 11, name: 'Cross-owner patient list query without ownerId filter', expected: 'PERMISSION_DENIED', collection: 'patients' },
  { id: 12, name: 'Cross-user private PII read', expected: 'PERMISSION_DENIED', collection: 'users/private' },
  { id: 13, name: 'Orphaned customMenuEntry without parent customMenu', expected: 'PERMISSION_DENIED', collection: 'customMenuEntries' },
  { id: 14, name: 'Invalid role name in customMenus allowedRoles list', expected: 'PERMISSION_DENIED', collection: 'customMenus' },
  { id: 15, name: 'Non-admin email attempting to persist clinic patient record in cloud', expected: 'PERMISSION_DENIED', collection: 'patients' },
] as const;
