/**
 * Real production-bundle journeys, as authenticated test users (never service_role).
 * Usage: node scripts/measure-teacher-speed.mjs --env .env --label before --runs 3
 * Builds locally, serves on loopback, and closes its own browser/server in finally.
 * All data mutations are blocked, including start_learning_quiz_attempt. Opening
 * a quiz therefore measures an EXISTING attempt, not first-attempt creation.
 * Raw traces stay ignored; no tokens, request bodies or query values are saved.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseEnv } from 'node:util';
import { build, preview } from 'vite';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const label = option('--label', 'before');
const series = option('--series', '');
if (series && !/^[a-z0-9-]+$/.test(series)) throw new Error('--series must contain lowercase letters, numbers or hyphens');
if (!['before', 'after'].includes(label)) throw new Error('--label must be before or after');
const runs = Number(option('--runs', '3'));
if (!Number.isInteger(runs) || runs < 1 || runs > 5) throw new Error('--runs must be 1–5');
const envFile = option('--env', '.env.local');
const config = parseEnv(await readFile(resolve(envFile), 'utf8'));
const databaseUrl = config.VITE_SUPABASE_URL;
const anonKey = config.VITE_SUPABASE_ANON_KEY;
if (!databaseUrl || !anonKey) throw new Error(`${envFile}: URL and anon key are required`);
// This script never reads or uses a service-role key, even if the file contains one.
if (anonKey.startsWith('eyJ')) {
  const claims = JSON.parse(Buffer.from(anonKey.split('.')[1], 'base64url').toString());
  if (claims.role !== 'anon') throw new Error('Expected an anonymous API key');
} else if (!anonKey.startsWith('sb_publishable_')) throw new Error('Expected a publishable API key');
process.env.VITE_SUPABASE_URL = databaseUrl;
process.env.VITE_SUPABASE_ANON_KEY = anonKey;

// Read the two literal test definitions. NEVER import/execute the seeding script.
const seed = await readFile('scripts/seed-auth-users.ts', 'utf8');
const credentials = (email) => {
  const match = [...seed.matchAll(/email:\s*['"]([^'"]+)['"],\s*password:\s*['"]([^'"]+)['"]/g)]
    .find((m) => m[1] === email);
  if (!match) throw new Error(`No test credentials in seed source for ${email}`);
  return { email, password: match[2] };
};
const teacher = credentials('teacher@somacampus.ug');
const pupil = credentials('student@somacampus.ug');
const apiOrigin = new URL(databaseUrl).origin;
// Audited read-only RPCs used by these routes. Additions require source review.
const readRpcs = new Set([
  'resolve_my_app_roles', 'get_learner_quiz_attempt',
  'get_my_quiz_review',
]);
const report = { label, series, envFile, databaseHost: new URL(databaseUrl).hostname,
  mode: 'production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation',
  databaseMigrationApplied: false, runs: [], errors: [] };
let browser;
let server;

async function session(device) {
  const context = await browser.newContext({ viewport: device === 'phone' ? { width: 390, height: 844 } : { width: 1365, height: 900 },
    isMobile: device === 'phone', hasTouch: device === 'phone', timezoneId: 'Africa/Kampala', serviceWorkers: 'block' });
  let phase = 'setup';
  let epoch = performance.now();
  const trace = [];
  const errors = [];
  const requests = new Map();
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== apiOrigin) {
      if (url.hostname.endsWith('.supabase.co')) {
        errors.push('Blocked a different Supabase project');
        await route.abort(); return;
      }
      await route.continue(); return;
    }
    const method = request.method();
    const rpc = url.pathname.startsWith('/rest/v1/rpc/') && url.pathname.split('/').at(-1);
    const allowedRead = ['GET', 'HEAD'].includes(method) && (
      (url.pathname.startsWith('/rest/v1/') && (!rpc || readRpcs.has(rpc)))
      || url.pathname === '/auth/v1/user' || url.pathname.startsWith('/storage/v1/object/')
    );
    const allowed = method === 'OPTIONS' || allowedRead
      || (method === 'POST' && url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password')
      || (method === 'POST' && readRpcs.has(rpc));
    if (!allowed) {
      errors.push(`BLOCKED WRITE ${method} ${url.pathname}`);
      await route.abort(); return;
    }
    await route.continue();
  });
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== apiOrigin) return;
    const entry = { phase, number: trace.length + 1, method: request.method(), endpoint: url.pathname,
      // Field names identify different reads of the same table; never save filters/PII.
      fields: url.searchParams.get('select'), startMs: Math.round(performance.now() - epoch) };
    trace.push(entry); requests.set(request, { entry, at: performance.now() });
  });
  context.on('requestfinished', (request) => {
    const item = requests.get(request);
    if (item) item.entry.durationMs = Math.round(performance.now() - item.at);
  });
  context.on('response', (response) => {
    const item = requests.get(response.request());
    if (item) {
      item.entry.status = response.status();
      if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${item.entry.endpoint}`);
    }
  });
  context.on('requestfailed', (request) => {
    const item = requests.get(request);
    if (item) errors.push(`Request failed: ${item.entry.endpoint}`);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000); // Bounded: retain slow real samples instead of truncating at 15 seconds.
  page.on('pageerror', (e) => errors.push(`Page error: ${e.name}`));
  // Don't save console bodies: auth/DB errors can contain private values.
  page.on('console', (m) => { if (m.type() === 'error') errors.push('Browser console error'); });
  const start = (name) => { phase = name; epoch = performance.now(); return epoch; };
  const signIn = async (account) => {
    await page.goto('http://127.0.0.1:5218/login');
    await page.locator('input[autocomplete="username"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    const at = start(account === teacher ? 'teacher-today' : 'pupil-sign-in');
    await page.getByRole('button', { name: 'Sign In to SomaCampus', exact: true }).click();
    return at;
  };
  // Finish background requests outside the measured interval. A late API error
  // must not disappear because the benchmark closes its browser too soon.
  const settle = async () => {
    try { await page.waitForLoadState('networkidle', { timeout: 5_000 }); }
    catch { errors.push('Requests did not settle within 5 seconds after the usable screen'); }
  };
  return { context, page, trace, errors, start, signIn, settle };
}

try {
  console.log(`Building ${label} production bundle; measuring ${runs} samples (data writes blocked).`);
  await build({ logLevel: 'warn' });
  server = await preview({ preview: { host: '127.0.0.1', port: 5218, strictPort: true }, logLevel: 'warn' });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (let sample = 1; sample <= runs; sample++) {
    const result = { sample, timingsMs: {}, requests: [], errors: [] };
    report.runs.push(result);
    const t = await session('desktop');
    try {
      const at = await t.signIn(teacher);
      // Greeting and a real schedule/empty-schedule, not a loading shell.
      await t.page.getByRole('heading', { name: /Good (morning|afternoon|evening),/ }).waitFor();
      await t.page.getByRole('button', { name: /Clock in/ }).or(t.page.getByText(/^Clocked in/)).first().waitFor();
      result.timingsMs.teacherToday = Math.round(performance.now() - at);
      // Attribute the secondary home reads to sign-in, outside the timed interval.
      await t.settle();
      // Navigate via client router so auth/session and route caches are realistic.
      await t.page.getByText('Teaching', { exact: true }).first().click();
      const homeworkAt = t.start('teacher-homework-quizzes');
      await t.page.getByRole('link', { name: 'Homework', exact: true }).click();
      await t.page.getByRole('tab', { name: 'Online quizzes', exact: true }).click();
      await t.page.getByPlaceholder('Search by title, class or subject').waitFor();
      if (await t.page.getByRole('button', { name: /Retry/ }).count()) throw new Error('Quiz list displayed an error');
      result.timingsMs.teacherQuizzes = Math.round(performance.now() - homeworkAt);
    } catch (error) {
      result.errors.push(`Teacher journey incomplete: ${error.message}`);
    } finally {
      await t.settle();
      result.requests.push(...t.trace); result.errors.push(...t.errors);
      await t.context.close();
    }
    const p = await session('phone');
    try {
      await p.signIn(pupil);
      await p.page.waitForURL('**/student/today');
      await p.page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Home', exact: true }).waitFor();
      await p.settle();
      p.start('pupil-existing-attempt-discovery');
      const ids = await p.page.evaluate(async ({ databaseUrl, anonKey }) => {
        const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
        const token = key && JSON.parse(localStorage.getItem(key))?.access_token;
        if (!token) throw new Error('No pupil session');
        const query = 'select=id,quiz_id,state,learning_quizzes!inner(is_published,status)&learning_quizzes.is_published=eq.true&learning_quizzes.status=neq.archived&order=started_at.desc&limit=1';
        const response = await fetch(`${databaseUrl}/rest/v1/learning_quiz_attempts?${query}`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error('Existing attempt discovery failed');
        const rows = await response.json();
        if (!rows[0]) throw new Error('No existing published quiz attempt; cannot measure without writing');
        return { quizId: rows[0].quiz_id, attemptId: rows[0].id };
      }, { databaseUrl, anonKey });
      // Use a real client-side link. This keeps the same pupil cache as home→quiz.
      await p.page.evaluate(({ quizId, attemptId }) => {
        const a = document.createElement('a'); a.id = 'measure-open-quiz';
        a.href = `/student/quiz/${quizId}?attemptId=${attemptId}`; a.textContent = 'Measure existing quiz';
        a.onclick = (event) => { event.preventDefault(); history.pushState(null, '', a.href); window.dispatchEvent(new PopStateEvent('popstate')); };
        document.body.append(a);
      }, ids);
      const quizAt = p.start('pupil-open-quiz');
      await p.page.locator('#measure-open-quiz').click();
      await p.page.getByLabel('Loading the quiz', { exact: true }).waitFor({ state: 'detached' });
      // Result/review or an actual question must be present, not a generic page title.
      await p.page.getByRole('button', { name: /^(Next|Hand in|Try again)$/ }).or(p.page.getByText(/out of|handed in|finished|Your mark|Well done|Keep going/i)).first().waitFor();
      result.timingsMs.pupilQuiz = Math.round(performance.now() - quizAt);
    } catch (error) {
      result.errors.push(`Pupil journey incomplete: ${error.message}`);
    } finally {
      await p.settle();
      result.requests.push(...p.trace); result.errors.push(...p.errors);
      await p.context.close();
    }
    console.log(`Sample ${sample}: ${JSON.stringify(result.timingsMs)}, errors=${result.errors.length}`);
    // Finish the other samples even when the baseline has a real API error.
    // Errors remain failures, never a green performance result.
  }
  if (report.runs.some((r) => r.errors.length)) throw new Error('API/browser errors; timings are diagnostic, not a pass');
} catch (error) {
  report.errors.push(error.message);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await new Promise((done) => server ? server.httpServer.close(done) : done());
  const directory = `.local-archive/teacher-speed${series ? `/${series}` : ''}`;
  await mkdir(directory, { recursive: true });
  await writeFile(`${directory}/${label}.json`, `${JSON.stringify(report, null, 2)}\n`);
  const safeDirectory = `docs/verification/teacher-speed${series ? `/${series}` : ''}`;
  await mkdir(safeDirectory, { recursive: true });
  const lines = [`# Teacher speed: ${label}`, '', `Measured ${new Date().toISOString()}.`, '',
    report.mode, '', `Environment: ${envFile}; anonymous key + test-account sessions. No database changes by this run.`, '',
    'Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.', '',
    '| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |',
    '|---|---:|---:|---:|---:|', ...report.runs.map((r) => `| ${r.sample} | ${r.timingsMs.teacherToday ?? '—'} | ${r.timingsMs.teacherQuizzes ?? '—'} | ${r.timingsMs.pupilQuiz ?? '—'} | ${r.errors.length} |`), '',
    ...(report.errors.length ? ['**Diagnostic only: API/browser errors prevent a clean pass.**', ...report.errors.map((e) => `- ${e}`), ''] : []),
    'Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.', ''];
  for (const r of report.runs) {
    lines.push(`## Sample ${r.sample}`, '');
    for (const phase of [...new Set(r.requests.map((q) => q.phase))]) {
      const phaseRequests = r.requests.filter((q) => q.phase === phase);
      lines.push(`### ${phase}`, '', '| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |', '|---|---|---:|---:|---:|---|');
      for (const q of phaseRequests) {
        const overlaps = phaseRequests.filter((p) => p.number < q.number && p.startMs + (p.durationMs ?? 0) > q.startMs).map((p) => p.number);
        lines.push(`| ${q.number} | ${q.method} ${q.endpoint}${q.fields ? ` (${q.fields})` : ''} | ${q.startMs} | ${q.durationMs ?? 'pending at navigation'} | ${q.status ?? '—'} | ${overlaps.length ? `with #${overlaps.join(', #')}` : 'no earlier request in flight'} |`);
      }
      lines.push('');
    }
    if (r.errors.length) lines.push('Errors:', '', ...r.errors.map((e) => `- ${e}`), '');
  }
  await writeFile(`${safeDirectory}/${label}.md`, `${lines.join('\n').trimEnd()}\n`);
  console.log(`Saved ${directory}/${label}.json (${report.errors.length ? 'INCOMPLETE' : 'read-only measurements'}).`);
  if (report.errors.length) console.error(report.errors.join('\n'));
}
