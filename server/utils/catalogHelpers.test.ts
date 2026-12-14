import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeLikePattern,
  normalizeAcademicName,
  parseCsvRows,
  parsePagination,
  parsePositiveIntId,
} from './catalogHelpers.ts';

test('escapeLikePattern escapes LIKE wildcards and backslashes safely', () => {
  assert.equal(escapeLikePattern('100%_test\\path'), '100\\%\\_test\\\\path');
});

test('normalizeAcademicName strips Arabic diacritics and unifies Alef/Ta-Marbuta/Alif-Maqsura', () => {
  assert.equal(normalizeAcademicName('إدارة الموانئ الذكية'), 'اداره الموانئ الذكيه');
  assert.equal(normalizeAcademicName('  أَخْصَائِيّ تَقْنِيّة مُنْتَهَى  '), 'اخصائي تقنيه منتهي');
});

test('parsePagination bounds page and perPage safely', () => {
  assert.deepEqual(parsePagination({ page: '3', perPage: '25' }), { page: 3, perPage: 25, offset: 50 });
  assert.deepEqual(parsePagination({ page: '-2', perPage: '9999' }, 50, 200), { page: 1, perPage: 200, offset: 0 });
});

test('parsePositiveIntId accepts positive integers only', () => {
  assert.equal(parsePositiveIntId('42'), 42);
  assert.equal(parsePositiveIntId(0), null);
  assert.equal(parsePositiveIntId(-5), null);
  assert.equal(parsePositiveIntId('abc'), null);
  assert.equal(parsePositiveIntId(3.5), null);
});

test('parseCsvRows handles UTF-8 BOM, quoted commas, and CRLF line endings', () => {
  const csv = '\uFEFFuniversity_en,major_en,credits\r\n"Islamic University, Gaza","Software Engineering",140\r\n';
  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    university_en: 'Islamic University, Gaza',
    major_en: 'Software Engineering',
    credits: '140',
  });
});
