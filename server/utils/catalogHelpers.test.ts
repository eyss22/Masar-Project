import assert from 'node:assert/strict';
import test from 'node:test';
import {
  escapeLikePattern,
  hasNormalizedNameConflict,
  isStudentVisibleCatalogRecord,
  normalizeAcademicName,
  normalizeCatalogRegion,
  normalizeInstitutionType,
  normalizeVerificationStatus,
  parseCsvRows,
} from './catalogHelpers.ts';

test('normalizeAcademicName normalizes Arabic hamza, ta marbuta, alif maqsura, diacritics and English punctuation', () => {
  assert.equal(normalizeAcademicName('  كلية الإدارة والتمويل  '), normalizeAcademicName('كلية الاداره والتمويل'));
  assert.equal(normalizeAcademicName('المُحاسَبَة'), normalizeAcademicName('المحاسبه'));
  assert.equal(normalizeAcademicName('Software Engineering — (B.Sc.)!'), normalizeAcademicName('software engineering b sc'));
});

test('normalizeCatalogRegion supports gaza, west_bank, jerusalem, and national with safe fallback', () => {
  assert.equal(normalizeCatalogRegion('gaza'), 'gaza');
  assert.equal(normalizeCatalogRegion('WEST_BANK'), 'west_bank');
  assert.equal(normalizeCatalogRegion('jerusalem'), 'jerusalem');
  assert.equal(normalizeCatalogRegion('National'), 'national');
  assert.equal(normalizeCatalogRegion('unknown_value', 'gaza'), 'gaza');
});

test('normalizeVerificationStatus and normalizeInstitutionType enforce strict allowlists', () => {
  assert.equal(normalizeVerificationStatus('pending_review'), 'pending_review');
  assert.equal(normalizeVerificationStatus('INCOMPLETE'), 'incomplete');
  assert.equal(normalizeVerificationStatus('anything_else'), 'verified');

  assert.equal(normalizeInstitutionType('university_college'), 'university_college');
  assert.equal(normalizeInstitutionType('community_college'), 'community_college');
  assert.equal(normalizeInstitutionType('bogus'), 'university');
});

test('hasNormalizedNameConflict detects Arabic and English near-duplicates while honoring excludeId', () => {
  const existing = [
    { id: 10, name_ar: 'كلية الهندسة وتكنولوجيا المعلومات', name_en: 'Faculty of Engineering & IT' },
    { id: 11, name_ar: 'المحاسبة', name_en: 'Accounting' },
  ];

  assert.equal(hasNormalizedNameConflict(existing, 'كلية الهندسه وتكنولوجيا المعلومات', 'Other'), true);
  assert.equal(hasNormalizedNameConflict(existing, 'اسم آخر', '  accounting '), true);
  assert.equal(hasNormalizedNameConflict(existing, 'المحاسبه', 'Accounting', 11), false);
  assert.equal(hasNormalizedNameConflict(existing, 'طب الأسنان', 'Dentistry'), false);
});

test('isStudentVisibleCatalogRecord hides incomplete, pending_review, draft, or inactive records', () => {
  assert.equal(isStudentVisibleCatalogRecord({ status: 'published', is_active: 1, verification_status: 'verified' }), true);
  assert.equal(isStudentVisibleCatalogRecord({ status: 'published', is_active: 1, verification_status: 'incomplete' }), false);
  assert.equal(isStudentVisibleCatalogRecord({ status: 'published', is_active: 1, verification_status: 'pending_review' }), false);
  assert.equal(isStudentVisibleCatalogRecord({ status: 'draft', is_active: 1, verification_status: 'verified' }), false);
  assert.equal(isStudentVisibleCatalogRecord({ status: 'published', is_active: 0, verification_status: 'verified' }), false);
});

test('escapeLikePattern and parseCsvRows handle special characters cleanly', () => {
  assert.equal(escapeLikePattern('100%_test\\path'), '100\\%\\_test\\\\path');
  const rows = parseCsvRows(
    'university_ar,university_en,region\n"الجامعة الإسلامية, غزة",Islamic University of Gaza,gaza\n'
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].university_ar, 'الجامعة الإسلامية, غزة');
  assert.equal(rows[0].region, 'gaza');
});
