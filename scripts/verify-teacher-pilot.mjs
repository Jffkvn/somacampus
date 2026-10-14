#!/usr/bin/env node
/** Bounded signed-in pilot checks. No pupil attendance, fees or marks are mutated.
 * Requires UI_DEMO_PASSWORD. Writes one reviewed, reusable staff worksheet.
 * Raw captures are kept under ignored .local-archive; safe summary in docs.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base = process.env.UI_BASE_URL ?? 'http://127.0.0.1:5173';
const password = process.env.UI_DEMO_PASSWORD;
if (!password) throw new Error('Set UI_DEMO_PASSWORD in the invoking environment.');
const out = path.resolve('.local-archive/2026-10-13-teacher-first-pilot/browser');
fs.mkdirSync(out, { recursive: true });
const steps = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let resourceId = process.env.UI_EXISTING_WORKSHEET_ID ?? null;
async function actor(email, mobile = false) {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1080 }, timezoneId: 'Africa/Kampala' });
  await context.addInitScript(() => { window.print = () => { window.__pilotPrinted = document.documentElement.outerHTML; }; });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text().slice(0, 250)}`); });
  page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`); });
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Sign In to SomaCampus' }).click();
  try { await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 12000 }); }
  catch (e) { steps.push({ name: 'login', verdict: 'FAIL', mode: 'AUTH_VERIFIED', errors }); await page.screenshot({ path: path.join(out, 'login-failure.png') }); throw e; }
  return { context, page, errors };
}
async function check(a, name, fn, mode = 'SMOKE_ONLY') {
  const before = a.errors.length;
  try {
    await fn();
    assert.deepEqual(a.errors.slice(before), [], 'Application console/API errors occurred');
    await a.page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
    steps.push({ name, verdict: 'PASS', mode, errors: [] });
  } catch (e) {
    await a.page.screenshot({ path: path.join(out, `${name}-failure.png`), fullPage: true });
    fs.writeFileSync(path.join(out, `${name}-failure.txt`), await a.page.locator('body').innerText());
    steps.push({ name, verdict: 'FAIL', mode, message: e.message, errors: a.errors.slice(before) });
    throw e;
  }
}
try {
  const teacher = await actor('teacher@somacampus.ug');
  assert.deepEqual(teacher.errors, [], 'Teacher login errors');
  await check(teacher, 'teacher-home', async () => {
    await teacher.page.goto(`${base}/teacher/today`, { waitUntil: 'networkidle' });
    await teacher.page.getByText('My teaching day', { exact: true }).waitFor();
    await teacher.page.getByText('Work to mark', { exact: false }).first().waitFor();
    const text = await teacher.page.locator('main').innerText();
    assert(!/At-risk foundation|Deterministic counts|No predictive scoring|no work for \d+ days/.test(text));
    assert(text.indexOf("Today's lessons") < text.indexOf('Work to mark'), 'Daily lessons must come first');
    const register = teacher.page.getByRole('button', { name: /Take attendance|View or correct attendance/i }).first();
    if (await register.count()) {
      await register.click();
      await teacher.page.getByRole('dialog').waitFor();
      await teacher.page.getByRole('button', { name: /— mark present|— mark absent|— mark late|— mark excused/ }).first().waitFor();
      assert.equal(await teacher.page.getByRole('button', { name: 'Save daily class attendance', exact: true }).isEnabled(), true);
      await teacher.page.getByRole('button', { name: 'Close dialog' }).click();
    }
  });
  await check(teacher, 'teacher-timetable', async () => {
    await teacher.page.goto(`${base}/timetable`, { waitUntil: 'networkidle' });
    await teacher.page.getByRole('heading', { name: 'My Timetable' }).waitFor();
    assert.equal(await teacher.page.getByRole('button', { name: /solver|publish|allocation|advanced control/i }).count(), 0);
  });
  await check(teacher, 'teacher-calendar', async () => {
    await teacher.page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
    await teacher.page.getByRole('heading', { name: 'School Calendar' }).waitFor();
    assert.equal(await teacher.page.getByRole('button', { name: /create|new event|edit|cancel event|seed/i }).count(), 0);
  });
  await check(teacher, 'teacher-clubs', async () => {
    await teacher.page.goto(`${base}/activities`, { waitUntil: 'networkidle' });
    await teacher.page.getByRole('heading', { name: /My Class Activities/i }).waitFor();
    assert(!/promise to pay|cleared|waiver|fee amount/i.test(await teacher.page.locator('main').innerText()));
  });
  await check(teacher, 'kindergarten-worksheet-save-print', async () => {
    await teacher.page.goto(`${base}/teaching/worksheets`, { waitUntil: 'networkidle' });
    await teacher.page.getByRole('heading', { name: 'Worksheets', exact: true }).waitFor();
    if (!resourceId) {
    await teacher.page.getByLabel('Teaching level', { exact: true }).selectOption('Kindergarten');
    await teacher.page.getByLabel('Learning area', { exact: true }).fill('Early numbers');
    await teacher.page.getByLabel('Topic', { exact: true }).fill('Counting practice');
    await teacher.page.getByLabel('Number of questions', { exact: true }).fill('2');
    await teacher.page.getByRole('button', { name: 'Write my own questions' }).click();
    await teacher.page.getByLabel('Question 1', { exact: true }).fill('Draw three circles. How many circles did you draw?');
    await teacher.page.getByLabel('Question 2', { exact: true }).fill('Draw two more circles. How many circles are there altogether?');
    await teacher.page.getByLabel('Teacher notes', { exact: true }).fill('Answers: 3 and 5. Confirm pupils count each object once.');
    assert.equal(await teacher.page.getByRole('button', { name: 'Save to resource library' }).isEnabled(), false);
    await teacher.page.getByLabel('I have reviewed this worksheet', { exact: true }).check();
    const responsePromise = teacher.page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/school_resources'));
    await teacher.page.getByRole('button', { name: 'Save to resource library' }).click();
    const response = await responsePromise;
    assert.equal(response.ok(), true);
    const rows = await response.json(); resourceId = rows?.[0]?.id ?? rows?.id;
    assert(resourceId, 'Saved worksheet must have a real resource id');
    await teacher.page.getByRole('status').filter({ hasText: 'Saved to your school resource library.' }).waitFor();
    }
    await teacher.page.reload({ waitUntil: 'networkidle' });
    await teacher.page.getByRole('button', { name: 'Open and reuse' }).first().click();
    assert.equal(await teacher.page.getByLabel('Question 1', { exact: true }).inputValue(), 'Draw three circles. How many circles did you draw?');
    assert.equal(await teacher.page.getByLabel('Teacher notes', { exact: true }).inputValue(), 'Answers: 3 and 5. Confirm pupils count each object once.');
    await teacher.page.getByLabel('I have reviewed this worksheet', { exact: true }).check();
    await teacher.page.getByRole('button', { name: 'Print worksheet' }).click();
    const frame = teacher.page.frameLocator('iframe[title="Worksheet print preview"]');
    await frame.getByRole('heading', { name: 'Counting practice' }).waitFor();
    const printText = await frame.locator('body').innerText();
    assert(printText.includes('Draw three circles'));
    assert(!printText.includes('Answers: 3 and 5'));
    assert(!printText.includes('My HR') && !printText.includes('Save to resource library'));
  }, 'PERSISTENCE_AND_PRINT_VERIFIED');
  await teacher.context.close();
  const parent = await actor('parent@somacampus.ug', true);
  assert.deepEqual(parent.errors, [], 'Parent login errors');
  await check(parent, 'parent-home-mobile', async () => {
    await parent.page.getByRole('heading', { name: 'Activities', exact: true }).waitFor();
    assert((await parent.page.locator('main').innerText()).length > 80);
    assert.equal(await parent.page.locator('main').evaluate(el => el.scrollWidth > el.clientWidth + 2), false, 'No mobile content overflow');
  });
  await parent.context.close();
} finally {
  await browser.close();
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ generatedAt: new Date().toISOString(), productionBuild: true, steps, savedWorksheetResourceId: resourceId }, null, 2));
  console.log(JSON.stringify({ steps, savedWorksheetResourceId: resourceId }, null, 2));
}
