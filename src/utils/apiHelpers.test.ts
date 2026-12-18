import test from 'node:test';
import assert from 'node:assert/strict';
import { extractCookieValue, isStateChangingMethod, resolveApiUrl } from './apiHelpers';

test('resolveApiUrl preserves same-origin paths and joins VITE_API_BASE_URL cleanly', () => {
  assert.equal(resolveApiUrl('/api/v1/universities', ''), '/api/v1/universities');
  assert.equal(
    resolveApiUrl('/api/v1/universities', 'http://localhost:8000/'),
    'http://localhost:8000/api/v1/universities'
  );
  assert.equal(resolveApiUrl('https://cdn.example.com/a.pdf', 'http://localhost:8000'), 'https://cdn.example.com/a.pdf');
});

test('extractCookieValue decodes Laravel XSRF-TOKEN cookie accurately', () => {
  const cookie = 'masar_laravel_session=abc123; XSRF-TOKEN=hello%3Dworld%2B123; theme=light';
  assert.equal(extractCookieValue(cookie, 'XSRF-TOKEN'), 'hello=world+123');
  assert.equal(extractCookieValue(cookie, 'MISSING'), null);
});

test('isStateChangingMethod flags POST/PATCH/PUT/DELETE for CSRF protection', () => {
  assert.equal(isStateChangingMethod('GET'), false);
  assert.equal(isStateChangingMethod('HEAD'), false);
  assert.equal(isStateChangingMethod('post'), true);
  assert.equal(isStateChangingMethod('PATCH'), true);
  assert.equal(isStateChangingMethod('DELETE'), true);
});
