// Shared helpers for the QA round scripts (issue #12).
// Runs against a local Harmony stack started with `docker compose up --build -d --wait`.

export const base = new URL(process.env.QA_URL || 'http://127.0.0.1:3000');
const origin = process.env.QA_ORIGIN || base.origin.replace('127.0.0.1', 'localhost');

// Demo password published in README.md for local development stacks only.
const DEMO_PASSWORD = process.env.QA_PASSWORD || 'HarmonyDemo2026!';

export async function api(path, { method = 'GET', cookie, body, rawBody, contentType } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined || rawBody !== undefined) headers['Content-Type'] = contentType || 'application/json';
  const res = await fetch(new URL('/api/v1' + path, base), {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

export async function login(email, password = DEMO_PASSWORD) {
  const fullEmail = email.includes('@') ? email : `${email}@harmony.test`;
  const res = await api('/auth/login', { method: 'POST', body: { email: fullEmail, password } });
  const raw = res.headers.get('set-cookie') || '';
  const cookie = raw.split(';')[0];
  return { status: res.status, cookie, json: res.json };
}

export function msg(res) {
  const j = res.json;
  if (j && typeof j === 'object') {
    const m = j.message ?? j.error ?? '';
    return `${res.status} ${typeof m === 'string' ? m : JSON.stringify(m)}`.slice(0, 300);
  }
  return `${res.status} ${String(j ?? '').slice(0, 200)}`;
}

/** Collects case results; never throws so one failure does not hide the rest. */
export function createRecorder() {
  const results = [];
  async function run(id, title, fn) {
    const started = Date.now();
    try {
      const out = await fn();
      const pass = out.pass !== false;
      results.push({ id, title, status: out.status || (pass ? 'PASS' : 'FAIL'), actual: out.actual || '', ms: Date.now() - started });
    } catch (err) {
      results.push({ id, title, status: 'ERROR', actual: String(err?.stack || err).slice(0, 500), ms: Date.now() - started });
    }
    const r = results[results.length - 1];
    console.log(`${r.status.padEnd(7)} ${r.id} ${r.title}\n        ${r.actual}`);
  }
  return { run, results };
}
