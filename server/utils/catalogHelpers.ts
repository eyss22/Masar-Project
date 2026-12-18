export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

export function normalizeAcademicName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type CatalogRegion = 'gaza' | 'west_bank' | 'jerusalem' | 'national';
export type CatalogVerificationStatus = 'verified' | 'pending_review' | 'incomplete';
export type InstitutionType = 'university' | 'university_college' | 'community_college';

export function normalizeCatalogRegion(raw: unknown, fallback: CatalogRegion = 'west_bank'): CatalogRegion {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'gaza' || s === 'west_bank' || s === 'jerusalem' || s === 'national') {
    return s;
  }
  return fallback;
}

export function normalizeVerificationStatus(
  raw: unknown,
  fallback: CatalogVerificationStatus = 'verified'
): CatalogVerificationStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'verified' || s === 'pending_review' || s === 'incomplete') {
    return s;
  }
  return fallback;
}

export function normalizeInstitutionType(
  raw: unknown,
  fallback: InstitutionType = 'university'
): InstitutionType {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'university' || s === 'university_college' || s === 'community_college') {
    return s;
  }
  return fallback;
}

export function hasNormalizedNameConflict(
  existingItems: Array<{ id: number; name_ar: string; name_en: string }>,
  candidateAr: string,
  candidateEn: string,
  excludeId?: number
): boolean {
  const normAr = normalizeAcademicName(candidateAr);
  const normEn = normalizeAcademicName(candidateEn);
  return existingItems.some((item) => {
    if (excludeId !== undefined && item.id === excludeId) return false;
    return (
      (normAr !== '' && normalizeAcademicName(item.name_ar) === normAr) ||
      (normEn !== '' && normalizeAcademicName(item.name_en) === normEn)
    );
  });
}

export function isStudentVisibleCatalogRecord(row: {
  status?: string | null;
  is_active?: number | boolean | null;
  verification_status?: string | null;
}): boolean {
  const statusOk = !row.status || row.status === 'published';
  const activeOk = row.is_active === undefined || row.is_active === null || Boolean(row.is_active);
  const verifiedOk = !row.verification_status || row.verification_status === 'verified';
  return statusOk && activeOk && verifiedOk;
}

export function parsePagination(
  query: Record<string, unknown>,
  defaultPerPage = 50,
  maxPerPage = 200
): { page: number; perPage: number; offset: number } {
  const pageRaw = Number(query.page ?? 1);
  const perPageRaw = Number(query.perPage ?? query.per_page ?? defaultPerPage);
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const perPage = Number.isInteger(perPageRaw) && perPageRaw >= 1 ? Math.min(maxPerPage, perPageRaw) : defaultPerPage;
  return { page, perPage, offset: (page - 1) * perPage };
}

export function parsePositiveIntId(raw: unknown): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r++) {
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) {
        record[headers[c]] = rows[r][c] ?? '';
      }
    }
    out.push(record);
  }
  return out;
}
