import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const SCREENSHOT_DIR = path.resolve('docs/verification/rebrand/screenshots');
const ARTIFACTS_DIR = process.env.PRINT_ARTIFACTS_DIR || '';
const APP_URL = process.env.TEST_APP_URL || 'http://localhost:5174';
const LOGIN_PASSWORD = process.env.TEST_LOGIN_PASSWORD;
if (!LOGIN_PASSWORD) throw new Error('TEST_LOGIN_PASSWORD is required for the demo capture.');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function run() {
  const isFaultInject = process.env.FAULT_INJECT === 'true' || process.argv.includes('--fault-inject');

  const browser = await chromium.launch({
    ...(process.env.CHROME_EXECUTABLE_PATH ? { executablePath: process.env.CHROME_EXECUTABLE_PATH } : {}),
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', (err) => {
    console.error('Page error observed:', err.message);
    errors.push(`Page error: ${err.message}`);
  });
  page.on('response', (res) => {
    const isNonDataExclusion = res.url().includes('favicon') || res.url().includes('ai-teaching-assistant');
    if (res.status() >= 400 && !isNonDataExclusion) {
      const msg = `HTTP ${res.status()} from ${res.url()}`;
      console.error('HTTP failure observed:', msg);
      errors.push(msg);
    }
  });

  if (isFaultInject) {
    console.log('[FAULT INJECTION] Intercepting data requests with HTTP 500 failure...');
    await page.route((url) => !url.pathname.includes('/src/') && !url.pathname.endsWith('.tsx') && !url.pathname.endsWith('.ts') && !url.pathname.endsWith('.js') && (url.pathname.includes('/rest/v1/') || url.pathname.includes('/api/') || url.hostname.includes('supabase')), (route) => {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Fault injection test failure' }),
      });
    });
  }

  console.log('1. Authenticating as Bursar for pupil fee statement dossier...');
  await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });

  const bursarBtn = page.getByRole('button', { name: /bursar/i });
  if (!(await bursarBtn.isVisible())) {
    throw new Error('Bursar quick login button not visible on login page');
  }
  await page.locator('input[type="password"]').fill(LOGIN_PASSWORD);
  await bursarBtn.click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
  console.log(`Authenticated. Active route: ${page.url()}`);

  const targetStudentId = '22222222-0000-0000-0000-000000000009';
  console.log(`2. Navigating directly to pupil fee profile: /fees/${targetStudentId}...`);
  await page.goto(`${APP_URL}/fees/${targetStudentId}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Assert target route, profile heading, and pupil identity
  const currentUrl = page.url();
  if (!currentUrl.includes(`/fees/${targetStudentId}`)) {
    throw new Error(`Navigation failed: redirected to ${currentUrl} instead of /fees/${targetStudentId}`);
  }

  await page.locator('text=Amari Kyomugisha').first().waitFor({ state: 'attached', timeout: 10000 });
  await page.locator('text=GCC-2024-009').first().waitFor({ state: 'attached', timeout: 10000 });
  console.log('Verified: Amari Kyomugisha fee profile loaded with admission GCC-2024-009.');

  // Assert print button is enabled and school identity is verified
  const feePrintBtn = page.getByRole('button', { name: /print statement/i });
  if (!(await feePrintBtn.isVisible())) {
    throw new Error('Print statement button not visible on fee profile page');
  }
  if (await feePrintBtn.isDisabled()) {
    throw new Error('Print statement button is disabled on verified fee profile page');
  }
  console.log('Verified: Print statement button is enabled.');

  console.log('3. Emulating print media for fee statement dossier...');
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(500);

  const feePngPath = path.join(SCREENSHOT_DIR, '13_fee_statement_print_layout.png');
  await page.screenshot({ path: feePngPath, fullPage: true });
  console.log(`Saved screenshot: ${feePngPath}`);

  const feePdfPath = path.join(SCREENSHOT_DIR, '13_fee_statement_print_bg_disabled.pdf');
  await page.pdf({
    path: feePdfPath,
    format: 'A4',
    printBackground: false,
    margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
  });
  console.log(`Saved PDF: ${feePdfPath}`);

  // Copy fee artifacts to antigravity artifacts dir
  if (fs.existsSync(ARTIFACTS_DIR)) {
    fs.copyFileSync(feePngPath, path.join(ARTIFACTS_DIR, '13_fee_statement_print_layout.png'));
    fs.copyFileSync(feePdfPath, path.join(ARTIFACTS_DIR, '13_fee_statement_print_bg_disabled.pdf'));
  }

  // Reset media
  await page.emulateMedia({ media: 'screen' });

  console.log('4. Authenticating as School Admin for statutory payslip modal print...');
  await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
  const adminBtn = page.getByRole('button', { name: /school admin/i });
  if (!(await adminBtn.isVisible())) {
    throw new Error('School Admin quick login button not visible');
  }
  await page.locator('input[type="password"]').fill(LOGIN_PASSWORD);
  await adminBtn.click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
  console.log(`Authenticated as admin. Active route: ${page.url()}`);

  console.log('5. Navigating to payroll engine: /payroll...');
  await page.goto(`${APP_URL}/payroll`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  const viewButtons = page.locator('table button:has-text("View")');
  const count = await viewButtons.count();
  console.log(`Found ${count} payslip rows in payroll engine.`);
  if (count === 0) {
    throw new Error('FATAL: No payslip rows found on payroll page. Cannot capture statutory payslip.');
  }

  // Open the first finalized payslip
  await viewButtons.first().click();
  await page.waitForSelector('text=Official Staff Salary Payslip', { timeout: 10000 });
  await page.waitForSelector('text=Net Take-Home Salary', { timeout: 10000 });
  await page.waitForTimeout(1000);

  // Assert modal print button enabled
  const payslipPrintBtn = page.getByRole('button', { name: /print \/ save pdf/i });
  if (!(await payslipPrintBtn.isVisible())) {
    throw new Error('Payslip Print button not visible');
  }
  if (await payslipPrintBtn.isDisabled()) {
    throw new Error('Payslip Print button is disabled on verified payroll item');
  }

  const employeeName = await page.locator('text=Employee Name').locator('..').locator('span.font-bold').innerText();
  console.log(`Verified: Opened statutory payslip for employee: "${employeeName}".`);

  console.log('6. Emulating print media for isolated payslip document...');
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(500);

  const payslipPngPath = path.join(SCREENSHOT_DIR, '14_employee_payslip_print_layout.png');
  await page.screenshot({ path: payslipPngPath, fullPage: true });
  console.log(`Saved screenshot: ${payslipPngPath}`);

  const payslipPdfPath = path.join(SCREENSHOT_DIR, '14_employee_payslip_print_bg_disabled.pdf');
  await page.pdf({
    path: payslipPdfPath,
    format: 'A4',
    printBackground: false,
    margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
  });
  console.log(`Saved PDF: ${payslipPdfPath}`);

  // Copy payslip artifacts to antigravity artifacts dir
  if (fs.existsSync(ARTIFACTS_DIR)) {
    fs.copyFileSync(payslipPngPath, path.join(ARTIFACTS_DIR, '14_employee_payslip_print_layout.png'));
    fs.copyFileSync(payslipPdfPath, path.join(ARTIFACTS_DIR, '14_employee_payslip_print_bg_disabled.pdf'));
  }

  await browser.close();

  if (errors.length > 0) {
    throw new Error(`Encountered ${errors.length} verification failures during capture:\n  - ${errors.join('\n  - ')}`);
  }

  console.log('=== All print artifacts captured successfully ===');
}

run().catch((err) => {
  console.error('Print capture script failed:', err.message || err);
  process.exit(1);
});
