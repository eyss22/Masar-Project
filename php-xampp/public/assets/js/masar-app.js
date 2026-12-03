/**
 * MASAR | مسار — ES6+ Progressive Enhancement & Fetch Helper (XAMPP / PHP MVC)
 */
'use strict';

window.masarFetch = async function (url, payload = {}) {
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'X-CSRF-Token': csrfMeta ? csrfMeta.getAttribute('content') || '' : '',
    },
    body: JSON.stringify(payload),
  });
  return res.json();
};

document.addEventListener('DOMContentLoaded', () => {
  // Online / Offline subtle connection banner
  const netBanner = document.getElementById('masar-offline-banner');
  const syncNetworkBanner = () => {
    if (!netBanner) return;
    netBanner.classList.toggle('d-none', navigator.onLine);
  };
  window.addEventListener('online', syncNetworkBanner);
  window.addEventListener('offline', syncNetworkBanner);
  syncNetworkBanner();

  // Live AJAX GPA calculator enhancement if form exists
  const liveBtn = document.getElementById('php-live-gpa-btn');
  if (liveBtn) {
    liveBtn.addEventListener('click', async () => {
      const form = document.getElementById('php-gpa-form');
      if (!form) return;
      const scale = form.querySelector('[name="grading_scale"]')?.value || 'percentage';
      const previousGpa = form.querySelector('[name="previous_gpa"]')?.value || '';
      const previousCredits = form.querySelector('[name="previous_credits"]')?.value || '';
      const names = [...form.querySelectorAll('[name="course_name[]"]')].map((i) => i.value);
      const creds = [...form.querySelectorAll('[name="credits[]"]')].map((i) => Number(i.value || 0));
      const grades = [...form.querySelectorAll('[name="grade[]"]')].map((i) => i.value);
      const courses = names.map((nm, idx) => ({
        courseName: nm,
        credits: creds[idx] ?? 0,
        grade: grades[idx] ?? '',
      }));

      try {
        const endpoint = liveBtn.getAttribute('data-endpoint') || 'index.php?route=api/gpa';
        const out = await window.masarFetch(endpoint, { scale, previousGpa, previousCredits, courses });
        const semEl = document.getElementById('php-gpa-sem-out');
        const cumEl = document.getElementById('php-gpa-cum-out');
        const estEl = document.getElementById('php-gpa-est-out');
        if (semEl) semEl.textContent = String(out.semesterGpa);
        if (cumEl) cumEl.textContent = String(out.cumulativeGpa);
        if (estEl) estEl.classList.toggle('d-none', !out.isEstimated);
      } catch (err) {
        console.error(err);
      }
    });
  }
});
