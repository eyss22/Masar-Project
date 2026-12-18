function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildOpenApiSpec(serverOrigin: string) {
  const cleanOrigin = serverOrigin.replace(/\/+$/, '');
  return {
    openapi: '3.0.3',
    info: {
      title: 'MASAR | مسار — Palestinian Higher Education & Academic API',
      version: '1.0.0',
      description:
        'Public read-only REST API for verified Palestinian universities, university colleges, faculties, departments, majors, degrees, and academic programs (Gaza Strip, West Bank, Jerusalem, and National Open institutions), plus authenticated administrative governance endpoints.',
      contact: {
        name: 'MASAR Platform',
      },
    },
    servers: [
      {
        url: cleanOrigin,
        description: 'Current MASAR Instance',
      },
    ],
    tags: [
      { name: 'Discovery', description: 'Health, discovery, OpenAPI schema, and portable catalog export' },
      { name: 'Academic Catalog (Public GET)', description: 'CORS-enabled read-only endpoints for verified Palestinian institutions' },
      { name: 'Admin Governance', description: 'Super Admin CRUD, verification queue, duplicate detection, and CSV/JSON bulk import' },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'masar_sid',
        },
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
        },
      },
      parameters: {
        RegionFilter: {
          name: 'region',
          in: 'query',
          schema: { type: 'string', enum: ['gaza', 'west_bank', 'jerusalem', 'national'] },
          description: 'Filter institutions by Palestinian geographic classification',
        },
        SearchQuery: {
          name: 'q',
          in: 'query',
          schema: { type: 'string' },
          description: 'Arabic or English case-insensitive search term',
        },
        PageParam: {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', minimum: 1, default: 1 },
        },
        PerPageParam: {
          name: 'perPage',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['Discovery'],
          summary: 'Service health check',
          responses: { '200': { description: 'Service is healthy' } },
        },
      },
      '/api/v1': {
        get: {
          tags: ['Discovery'],
          summary: 'API discovery manifest & live verified catalog counts',
          responses: { '200': { description: 'Manifest with endpoint URLs and verified catalog totals' } },
        },
      },
      '/api/v1/openapi.json': {
        get: {
          tags: ['Discovery'],
          summary: 'OpenAPI 3.0.3 machine-readable specification',
          responses: { '200': { description: 'OpenAPI JSON document' } },
        },
      },
      '/api/v1/catalog/export': {
        get: {
          tags: ['Discovery'],
          summary: 'Export verified Palestinian academic catalog as portable JSON or CSV',
          parameters: [
            { $ref: '#/components/parameters/RegionFilter' },
            {
              name: 'format',
              in: 'query',
              schema: { type: 'string', enum: ['json', 'csv'], default: 'json' },
            },
          ],
          responses: {
            '200': { description: 'Verified catalog snapshot (JSON hierarchy or flat CSV rows)' },
          },
        },
      },
      '/api/v1/universities': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List verified Palestinian universities and colleges',
          parameters: [
            { $ref: '#/components/parameters/RegionFilter' },
            { $ref: '#/components/parameters/SearchQuery' },
            { $ref: '#/components/parameters/PageParam' },
            { $ref: '#/components/parameters/PerPageParam' },
          ],
          responses: { '200': { description: 'Paginated list of verified institutions' } },
        },
      },
      '/api/v1/universities/{id}': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'Get university details and its verified faculties',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
          ],
          responses: {
            '200': { description: 'University details with faculties' },
            '404': { description: 'University not found or pending verification' },
          },
        },
      },
      '/api/v1/universities/{id}/faculties': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List verified faculties belonging to a university',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
            { $ref: '#/components/parameters/SearchQuery' },
          ],
          responses: { '200': { description: 'List of verified faculties' } },
        },
      },
      '/api/v1/faculties/{id}/departments': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List verified departments within a faculty',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
            { $ref: '#/components/parameters/SearchQuery' },
          ],
          responses: { '200': { description: 'List of verified departments' } },
        },
      },
      '/api/v1/faculties/{id}/majors': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List verified majors & programs directly under a faculty (college -> specialization cascade)',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
            { name: 'degreeId', in: 'query', schema: { type: 'integer', minimum: 1 } },
            { $ref: '#/components/parameters/SearchQuery' },
          ],
          responses: { '200': { description: 'List of verified majors with attached academic programs' } },
        },
      },
      '/api/v1/departments/{id}/majors': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List verified majors & programs under a department',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
            { name: 'degreeId', in: 'query', schema: { type: 'integer', minimum: 1 } },
            { $ref: '#/components/parameters/SearchQuery' },
          ],
          responses: { '200': { description: 'List of verified majors in the department' } },
        },
      },
      '/api/v1/majors': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'Search and filter verified majors across Palestine',
          parameters: [
            { name: 'universityId', in: 'query', schema: { type: 'integer' } },
            { name: 'facultyId', in: 'query', schema: { type: 'integer' } },
            { name: 'departmentId', in: 'query', schema: { type: 'integer' } },
            { name: 'degreeId', in: 'query', schema: { type: 'integer' } },
            { $ref: '#/components/parameters/RegionFilter' },
            { $ref: '#/components/parameters/SearchQuery' },
            { $ref: '#/components/parameters/PageParam' },
            { $ref: '#/components/parameters/PerPageParam' },
          ],
          responses: { '200': { description: 'Paginated verified majors' } },
        },
      },
      '/api/v1/academic-degrees': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List active academic degrees (Diploma, Bachelor, Master)',
          responses: { '200': { description: 'List of active academic degrees' } },
        },
      },
      '/api/v1/academic-programs': {
        get: {
          tags: ['Academic Catalog (Public GET)'],
          summary: 'List verified academic programs with official source links',
          parameters: [
            { name: 'universityId', in: 'query', schema: { type: 'integer' } },
            { name: 'facultyId', in: 'query', schema: { type: 'integer' } },
            { name: 'departmentId', in: 'query', schema: { type: 'integer' } },
            { name: 'majorId', in: 'query', schema: { type: 'integer' } },
            { name: 'degreeId', in: 'query', schema: { type: 'integer' } },
            { $ref: '#/components/parameters/RegionFilter' },
            { $ref: '#/components/parameters/SearchQuery' },
            { $ref: '#/components/parameters/PageParam' },
            { $ref: '#/components/parameters/PerPageParam' },
          ],
          responses: { '200': { description: 'Paginated verified academic programs with sources' } },
        },
      },
      '/api/v1/admin/overview': {
        get: {
          tags: ['Admin Governance'],
          summary: 'Admin academic hierarchy metrics & verification counts',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: 'Overview counts' }, '401': { description: 'Unauthorized' }, '403': { description: 'Admin role required' } },
        },
      },
      '/api/v1/admin/catalog/import': {
        post: {
          tags: ['Admin Governance'],
          summary: 'Transactional bulk import from CSV or JSON (requires X-Requested-With: XMLHttpRequest)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '201': { description: 'Import summary' }, '400': { description: 'Invalid payload' }, '403': { description: 'Forbidden' } },
        },
      },
    },
  };
}

export function renderApiDocsHtml(serverOrigin: string): string {
  const safeOrigin = escapeHtml(serverOrigin.replace(/\/+$/, ''));
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MASAR | مسار — Public API & Deployment Explorer</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f6f9fc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --primary: #1d4ed8;
      --primary-soft: #eff6ff;
      --ok: #15803d;
      --ok-soft: #f0fdf4;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: 'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif;
      line-height: 1.6;
    }
    code, pre, .mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; direction: ltr; unicode-bidi: embed; }
    .container { max-width: 1120px; margin: 0 auto; padding: 24px 16px 56px; }
    .topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      padding: 18px 20px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px;
      margin-bottom: 20px;
    }
    .title { font-family: 'Readex Pro', 'IBM Plex Sans Arabic', sans-serif; font-size: 20px; font-weight: 700; margin: 0; }
    .subtitle { color: var(--muted); font-size: 13px; margin: 4px 0 0; }
    .btn-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .btn {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--surface); color: var(--text); font-size: 13px;
      font-weight: 600; text-decoration: none; cursor: pointer;
    }
    .btn:hover { background: #f8fafc; }
    .btn-primary { background: var(--primary); border-color: var(--primary); color: #fff; }
    .btn-primary:hover { background: #1e40af; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px;
    }
    .kpi-label { font-size: 12px; color: var(--muted); }
    .kpi-val { font-size: 24px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .section-title { font-size: 16px; font-weight: 700; margin: 22px 0 10px; }
    .endpoint {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px 16px;
      margin-bottom: 10px;
    }
    .ep-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .ep-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .method {
      font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px;
      background: var(--ok-soft); color: var(--ok); border: 1px solid #bbf7d0;
    }
    .ep-path { font-size: 13px; font-weight: 600; color: var(--text); }
    .ep-desc { font-size: 13px; color: var(--muted); margin: 6px 0 0; }
    .output {
      margin-top: 10px; background: #0f172a; color: #e2e8f0; border-radius: 10px; padding: 12px;
      font-size: 12px; max-height: 280px; overflow: auto; white-space: pre-wrap; word-break: break-word;
      display: none;
    }
    .snippet {
      background: #0f172a; color: #e2e8f0; border-radius: 12px; padding: 14px; font-size: 12px;
      overflow-x: auto; margin: 8px 0 0;
    }
    .badge-cors {
      font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px;
      background: var(--primary-soft); color: var(--primary);
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="topbar">
      <div>
        <h1 class="title">MASAR | مسار — Public Academic API v1 &amp; Portable Deployment</h1>
        <p class="subtitle">
          واجهة برمجية مفتوحة للقراءة (CORS-enabled) لبيانات الجامعات والكليات والتخصصات الفلسطينية الموثقة، جاهزة للربط مع تطبيقات الويب والموبايل وLaravel.
        </p>
      </div>
      <div class="btn-row">
        <span class="badge-cors">CORS: * (Public GET)</span>
        <a class="btn" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">OpenAPI 3.0 JSON</a>
        <a class="btn" href="/api/v1/catalog/export?format=json" target="_blank" rel="noreferrer">Export JSON</a>
        <a class="btn" href="/api/v1/catalog/export?format=csv" target="_blank" rel="noreferrer">Export CSV</a>
        <a class="btn btn-primary" href="/">العودة للمنصة</a>
      </div>
    </div>

    <div class="grid" id="stats-grid">
      <div class="card"><div class="kpi-label">Base URL</div><div class="mono" style="font-size:13px;margin-top:6px;word-break:break-all;">${safeOrigin}/api/v1</div></div>
      <div class="card"><div class="kpi-label">الجامعات والكليات الموثقة</div><div class="kpi-val" id="stat-unis">...</div></div>
      <div class="card"><div class="kpi-label">الكليات العلمية</div><div class="kpi-val" id="stat-facs">...</div></div>
      <div class="card"><div class="kpi-label">التخصصات والبرامج</div><div class="kpi-val" id="stat-progs">...</div></div>
    </div>

    <div class="section-title">نقاط النهاية العامة الجاهزة للاستخدام الفوري (Public Read-Only Endpoints)</div>
    <div id="endpoints"></div>

    <div class="section-title">الربط السريع والتشغيل الفوري (Quick Integration &amp; 1-Command Deploy)</div>
    <div class="grid">
      <div class="card">
        <strong>1. JavaScript / Fetch API (من أي تطبيق أو موقع)</strong>
        <pre class="snippet"><code>const res = await fetch('${safeOrigin}/api/v1/universities?region=gaza');
const { data, meta } = await res.json();
console.log(data);</code></pre>
      </div>
      <div class="card">
        <strong>2. Laravel HTTP Client / PHP</strong>
        <pre class="snippet"><code>$universities = Http::get('${safeOrigin}/api/v1/universities', [
    'region' => 'gaza',
])->json('data');</code></pre>
      </div>
      <div class="card">
        <strong>3. تشغيل ونشر فوري عبر Docker Compose</strong>
        <pre class="snippet"><code>docker compose up -d --build
# Health check: ${safeOrigin}/api/health</code></pre>
      </div>
    </div>
  </div>

  <script>
    const ENDPOINTS = [
      { path: '/api/v1', desc: 'بطاقة تعريف الـ API والإحصائيات الحية للجامعات الموثقة' },
      { path: '/api/v1/universities?region=gaza&perPage=20', desc: 'قائمة الجامعات والكليات الفلسطينية الموثقة (فلترة حسب المنطقة: gaza | west_bank | jerusalem | national)' },
      { path: '/api/v1/universities/1/faculties', desc: 'الكليات التابعة لجامعة محددة (مثال: الجامعة الإسلامية بغزة)' },
      { path: '/api/v1/faculties/1/majors', desc: 'التخصصات والبرامج المرتبطة مباشرة بكلية محددة' },
      { path: '/api/v1/departments/1/majors', desc: 'التخصصات والدرجات داخل قسم علمي محدد' },
      { path: '/api/v1/academic-degrees', desc: 'الدرجات العلمية المعتمدة (الدبلوم المتوسط، البكالوريوس، الماجستير)' },
      { path: '/api/v1/academic-programs?perPage=10', desc: 'البرامج الأكاديمية الموثقة مع روابط المصادر الرسمية' },
      { path: '/api/v1/catalog/export?region=gaza&format=json', desc: 'تصدير شجري كامل JSON (أو CSV عبر format=csv) للانتشار والمزامنة مع أنظمة خارجية' }
    ];

    const listEl = document.getElementById('endpoints');
    ENDPOINTS.forEach((ep, idx) => {
      const card = document.createElement('div');
      card.className = 'endpoint';
      card.innerHTML =
        '<div class="ep-head">' +
          '<div class="ep-left">' +
            '<span class="method">GET</span>' +
            '<code class="ep-path">' + ep.path + '</code>' +
          '</div>' +
          '<button type="button" class="btn btn-primary" data-idx="' + idx + '">جرّب الآن / Try</button>' +
        '</div>' +
        '<p class="ep-desc">' + ep.desc + '</p>' +
        '<pre class="output" id="out-' + idx + '"></pre>';
      listEl.appendChild(card);
    });

    listEl.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('button[data-idx]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-idx'));
      const ep = ENDPOINTS[idx];
      const out = document.getElementById('out-' + idx);
      out.style.display = 'block';
      out.textContent = 'Loading ' + ep.path + '...';
      const t0 = performance.now();
      try {
        const res = await fetch(ep.path);
        const text = await res.text();
        const ms = Math.round(performance.now() - t0);
        let formatted = text;
        try { formatted = JSON.stringify(JSON.parse(text), null, 2); } catch {}
        out.textContent = 'HTTP ' + res.status + ' (' + ms + ' ms)\\n\\n' + formatted.slice(0, 4000);
      } catch (err) {
        out.textContent = 'Error: ' + String(err);
      }
    });

    fetch('/api/v1')
      .then((r) => r.json())
      .then((d) => {
        const c = d.counts || {};
        document.getElementById('stat-unis').textContent = c.universities ?? '—';
        document.getElementById('stat-facs').textContent = c.faculties ?? '—';
        document.getElementById('stat-progs').textContent = (c.majors ?? '—') + ' / ' + (c.academicPrograms ?? '—');
      })
      .catch(() => {});
  </script>
</body>
</html>`;
}
