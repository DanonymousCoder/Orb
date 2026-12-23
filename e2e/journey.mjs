/**
 * Browser journey from invite to approval, against production builds of the API and web app
 * with stubbed AI and registry. Nothing leaves the machine.
 *
 *   API_ORIGIN=http://localhost:3911 pnpm run build && pnpm run test:e2e
 *
 * Needs Google Chrome installed.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const jpeg = createRequire(path.join(ROOT, 'apps/api/package.json'))('jpeg-js');
const API = 'http://localhost:3911';
const WEB = 'http://localhost:3912';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-e2e-'));

// Explicit values, including blanks, so nothing from a local .env reaches the test servers
const env = {
  ...process.env,
  NODE_ENV: 'production',
  API_MODE: 'stub',
  KYC_MODE: 'stub',
  STORAGE_MODE: 'file',
  DATA_DIR: path.join(TMP, 'data'),
  SESSION_SECRET: 'e2e-only-secret-0123456789abcdef0123456789',
  TRUST_PROXY_HOPS: '1',
  ENABLE_RESET: 'false',
  STAFF_EMAIL: 'e2e@example.test',
  STAFF_PASSWORD: 'e2e-password',
  STAFF_NAME: 'E2E Reviewer',
  STAFF_ROLE: 'Reviewer',
  STAFF_USERS:
    '[{"email":"viewer@example.test","password":"viewer-password","name":"E2E Viewer","role":"Viewer"}]',
  STAFF_BUSINESSES: '',
  GEMINI_API_KEY: '',
  STORAGE_BUCKET: '',
  KYC_API_KEY: '',
  RATE_LIMIT_LOGIN_MAX: '100',
  WEB_ORIGIN: WEB,
  API_ORIGIN: API,
  INTERNAL_API_URL: API,
  NEXT_PUBLIC_API_URL: API,
};

const logs = { api: '', web: '' };
function start(name, cwd, command, args, port) {
  const child = spawn(command, args, { cwd: path.join(ROOT, cwd), env: { ...env, PORT: port } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => (logs[name] += d));
  return child;
}
const startApi = () => start('api', 'apps/api', process.execPath, ['dist/index.js'], '3911');
let api = startApi();
const web = start('web', 'apps/web', 'node_modules/.bin/next', ['start', '-p', '3912'], '3912');
process.on('exit', () => {
  api.kill();
  web.kill();
});

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};

function image(seed) {
  const w = 340;
  const h = 320;
  const data = Buffer.alloc(w * h * 4, 255);
  let x = (seed * 2654435761) % 4294967296;
  const shades = Array.from({ length: 17 * 16 }, () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x >>> 24;
  });
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      data.fill(
        shades[Math.floor(r / 20) * 17 + Math.floor(c / 20)],
        (r * w + c) * 4,
        (r * w + c) * 4 + 3,
      );
    }
  }
  const file = path.join(TMP, `img${seed}.jpg`);
  fs.writeFileSync(file, jpeg.encode({ data, width: w, height: h }, 90).data);
  return file;
}

async function waitFor(url) {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not listening yet
    }
    if (i > 100)
      throw new Error(
        `server did not start: ${url}\n${logs.api.slice(-2000)}\n${logs.web.slice(-2000)}`,
      );
    await new Promise((r) => setTimeout(r, 300));
  }
}

for (const url of [`${API}/health`, `${WEB}/signin`]) await waitFor(url);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
let twinId;
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  return p;
};
try {
  const staffCtx = await browser.newContext();
  const staff = watch(await staffCtx.newPage());

  await staff.goto(`${WEB}/review`);
  check(
    staff.url().includes('/signin?redirect=%2Freview'),
    'signed-out visitor is sent to sign in',
  );

  const signIn = async (redirect) => {
    await staff.goto(`${WEB}/signin${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`);
    await staff.fill('input[type=email]', 'e2e@example.test');
    await staff.fill('input[type=password]', 'e2e-password');
    await staff.click('button[type=submit]');
    await staff.waitForURL(/\/review/);
  };
  await signIn('//evil.example/x');
  check(
    new URL(staff.url()).host === 'localhost:3912',
    'external redirect after sign-in is ignored',
  );
  await staff.getByText('Application queue').waitFor();
  check(
    !(await staff.evaluate(() => localStorage.getItem('orb_staff_token'))),
    'no session token kept in localStorage',
  );

  const make = async (fullName) =>
    (
      await staffCtx.request.post(`${WEB}/api/applications`, {
        data: { businessId: 'wheelers', fullName, phoneNumber: '+2348000000000' },
      })
    ).json();
  const load = async (id) => (await staffCtx.request.get(`${WEB}/api/applications/${id}`)).json();

  // Applicant journey (name deliberately differs from what stub extraction reads)
  const created = await make('Musa Bello');
  const driver = watch(
    await (await browser.newContext({ viewport: { width: 430, height: 900 } })).newPage(),
  );
  await driver.goto(`${WEB}/apply/${created.token}`);
  await driver.getByText('Hackney Permit').first().waitFor();
  check(
    (await driver.getByText("Driver's Licence").count()) === 0,
    "welcome lists only this business's documents",
  );
  check(
    await driver.getByRole('button', { name: '6 · Review' }).isDisabled(),
    'later steps cannot be skipped to',
  );
  check(
    await driver.getByRole('button', { name: 'Start' }).isDisabled(),
    'cannot start before accepting the privacy notice',
  );
  await driver.getByText('Read the full notice').click();
  check(
    await driver.getByText('How long we keep it').isVisible(),
    'the full privacy notice opens on the welcome screen',
  );
  await driver.getByText('I have read how my information is used').click();
  await driver.getByRole('button', { name: 'Start' }).click();
  check(
    (await driver.getByPlaceholder('e.g. Full Legal Name').getAttribute('readonly')) !== null,
    'invited name is read-only',
  );
  await driver.getByPlaceholder('e.g. KJA-428AA').fill('KJA-428AA');
  await driver.getByPlaceholder('e.g. Lagos').fill('Ibadan');
  await driver.getByRole('button', { name: 'Continue' }).click();
  await driver.getByText('Document checklist').waitFor();
  check((await load(created.id)).applicant.city === 'Ibadan', 'edited details reach the API');
  check(
    (await load(created.id)).auditLog.some((e) => e.type === 'CONSENT_ACCEPTED'),
    'accepting the privacy notice is in the audit log',
  );

  const uploadDoc = async (title, file) => {
    await driver.getByText(title, { exact: true }).first().click();
    await driver.locator('input[type=file]').setInputFiles(file);
    await driver
      .getByRole('button', { name: 'Continue to preview' })
      .and(driver.locator(':enabled'))
      .click();
    await driver.getByRole('button', { name: 'Use this photo' }).click();
  };
  await uploadDoc('Hackney Permit', image(1));
  await uploadDoc('VIO Inspection Certificate', image(2));
  const submit = async () => {
    await driver.getByText('I confirm these documents').click();
    await driver.getByRole('button', { name: 'Submit for verification' }).click();
    await driver.getByRole('heading', { name: /Submitted|Passed/ }).waitFor();
  };
  await submit();
  check(
    (await driver.getByText('Open in Staff Review Queue').count()) === 0,
    'applicant is not offered the staff queue',
  );
  let app = await load(created.id);
  check(
    app.status === 'in_review' && app.documents.every((d) => d.perceptualHash && d.contentHash),
    'submission is flagged and images fingerprinted on the server',
  );

  // Reviewer: failed save must not look like success
  await staff.goto(`${WEB}/review/${created.id}`);
  await staff.getByText('Checks & flags').waitFor();
  await staff.route('**/api/applications/*/decision', (r) =>
    r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }),
  );
  await staff.getByRole('button', { name: 'Approve' }).click();
  await staff.getByText('The decision was not saved: boom').waitFor();
  check(staff.url().endsWith(created.id), 'failed decision stays on the page with an error');
  await staff.unroute('**/api/applications/*/decision');
  const imgOk = await staff
    .locator('img[src*="/documents/"]')
    .evaluate((i) => i.complete && i.naturalWidth > 0);
  check(imgOk, 'document image still renders with the stricter headers');

  // Fix request with a chosen document
  await staff.getByRole('button', { name: 'Request a fix' }).click();
  await staff.waitForFunction(() => document.querySelector('textarea')?.value.includes('Hi Musa'));
  const draft = await staff.locator('textarea').inputValue();
  check(
    !/Adaeze|Okafor|KJA/.test(draft),
    'driver message contains no names or plates from documents',
  );
  await staff.locator('input[type=checkbox]').nth(1).locator('..').click();
  await staff.getByRole('button', { name: 'Send fix request' }).click();
  await staff.waitForURL(/audit$/);
  await staff.getByText('Fix requested').first().waitFor();
  check(
    (await staff.getByText('Application created').count()) === 1,
    'audit log attributes creation to staff',
  );
  app = await load(created.id);
  check(
    app.status === 'needs_fix' && app.requestedDocuments.length === 1,
    'fix request stores the requested document',
  );

  await driver.goto(`${WEB}/apply/${created.token}`);
  await driver.getByText('asked you to fix something').waitFor();
  check(
    (await driver.getByText('Needs a fix').count()) === 1,
    'driver sees which document to replace',
  );
  const requested =
    app.requestedDocuments[0] === 'vio_certificate'
      ? 'VIO Inspection Certificate'
      : 'Hackney Permit';
  await uploadDoc(requested, image(3));
  await submit();
  app = await load(created.id);
  check(app.status === 'in_review', 'resubmission returns to review');

  // Reviewer corrects fields until checks pass, then approves
  await staff.goto(`${WEB}/review/${created.id}`);
  await staff.getByText('Checks & flags').waitFor();
  for (const type of ['hackney_permit', 'vio_certificate']) {
    const label = type === 'hackney_permit' ? 'Hackney permit' : 'VIO certificate';
    await staff.getByRole('button', { name: label, exact: true }).last().click();
    await staff.getByRole('button', { name: 'Edit issued to' }).click();
    await staff.locator('input[type=text]:enabled').first().fill('Musa Bello');
    check(
      await staff.getByRole('button', { name: 'Approve' }).isDisabled(),
      `unsaved ${label} edit blocks approval`,
    );
    await staff.getByRole('button', { name: 'Save changes and re-run checks' }).click();
    await staff
      .getByRole('button', { name: 'Save changes and re-run checks' })
      .waitFor({ state: 'detached' });
  }
  app = await load(created.id);
  check(
    app.status === 'precheck_passed',
    `saved corrections re-run checks (now ${app.status}: ${app.checkResults.filter((c) => c.status !== 'pass').map((c) => c.id)})`,
  );
  await staff.getByRole('button', { name: 'Approve' }).click();
  await staff.waitForURL(/audit$/);
  check((await load(created.id)).status === 'cleared', 'approval is saved');

  // Reused image across applications
  const copy = await make('Adaeze Okafor');
  // The browser accepts the privacy notice on the welcome screen; here the API is called directly
  const { noticeVersion, noticeFingerprint } = (
    await (await staffCtx.request.get(`${WEB}/api/apply/validate/${copy.token}`)).json()
  ).consent;
  const accepted = await staffCtx.request.post(`${WEB}/api/applications/${copy.token}/consent`, {
    data: { noticeVersion, noticeFingerprint },
  });
  if (!accepted.ok()) throw new Error(`accepting the notice failed: ${accepted.status()}`);
  for (const type of ['hackney_permit', 'vio_certificate']) {
    await staffCtx.request.post(`${WEB}/api/applications/${copy.token}/documents`, {
      data: {
        type,
        fileName: 'c.jpg',
        contentBase64: fs.readFileSync(image(type === 'hackney_permit' ? 3 : 4)).toString('base64'),
      },
    });
  }
  await staffCtx.request.post(`${WEB}/api/applications/${copy.token}/submit`, { data: {} });
  const copyFlags = (await load(copy.id)).checkResults.filter((c) =>
    c.id.startsWith('check-reused-image'),
  );
  check(
    copyFlags.some(
      (c) => c.id.startsWith('check-reused-image-lookalike') && c.status === 'warning',
    ),
    `a re-encoded copy raises a look-alike warning (${copyFlags.map((c) => c.id.split(':')[0])})`,
  );
  check(
    copyFlags.some((c) => c.id.startsWith('check-reused-image-unique')),
    'a different picture is not flagged',
  );

  const twin = await make('Adaeze Okafor');
  twinId = twin.id;
  await driver.goto(`${WEB}/apply/${twin.token}`);
  await driver.getByText('I have read how my information is used').click();
  await driver.getByRole('button', { name: 'Start' }).click();
  await driver.getByRole('button', { name: 'Continue' }).click();
  await uploadDoc('Hackney Permit', image(1));
  await uploadDoc('VIO Inspection Certificate', image(5));
  await submit();
  check(
    (await load(twin.id)).checkResults.some(
      (c) => c.id.startsWith('check-reused-image-exact') && c.status === 'fail',
    ),
    'the same photo sent through the browser twice fails as an exact copy',
  );

  // Renew link on a draft
  const draftApp = await make('Draft Person');
  await staff.goto(`${WEB}/review/${draftApp.id}`);
  await staff.getByRole('button', { name: 'Renew link for 7 days' }).click();
  await staff.waitForTimeout(800);
  check(
    await staff.getByRole('button', { name: 'Approve' }).isDisabled(),
    'drafts cannot be decided',
  );
  await staff.goto(`${WEB}/review`);
  await staff.getByText('Awaiting applicant').first().waitFor();

  // Sign out
  const oldCookie = (await staffCtx.cookies()).find((c) => c.name === 'orb_staff_session').value;
  await staff.getByText('E2E Reviewer').first().click();
  await staff.getByRole('button', { name: 'Sign out' }).click();
  await staff.waitForURL(/signin/);
  check(
    !(await staffCtx.cookies()).some((c) => c.name === 'orb_staff_session'),
    'sign out removes the session cookie',
  );
  const replay = await fetch(`${API}/auth/me`, {
    headers: { authorization: `Bearer ${decodeURIComponent(oldCookie)}` },
  });
  check(replay.status === 401, 'a copy of the signed-out session no longer works');
  await staff.goto(`${WEB}/review`);
  check(staff.url().includes('/signin'), 'review pages are closed after sign out');
  await signIn('/review');
  check(staff.url().endsWith('/review'), 'can sign in again');

  const viewerCtx = await browser.newContext();
  const viewer = watch(await viewerCtx.newPage());
  await viewer.goto(`${WEB}/signin`);
  await viewer.fill('input[type=email]', 'viewer@example.test');
  await viewer.fill('input[type=password]', 'viewer-password');
  await viewer.click('button[type=submit]');
  await viewer.getByText('Application queue').waitFor();
  check(
    (await viewer.getByRole('button', { name: 'Create invite' }).count()) === 0,
    'viewer is not offered invites',
  );
  await viewer.goto(`${WEB}/review/${twinId}`);
  await viewer.getByText('can view this application but not change it').waitFor();
  check(
    await viewer.getByRole('button', { name: 'Approve' }).isDisabled(),
    'viewer cannot approve in the page',
  );
  const attempt = await viewerCtx.request.post(`${WEB}/api/applications/${twinId}/decision`, {
    data: { decision: 'cleared' },
  });
  check(attempt.status() === 403, 'viewer cannot approve through the API');

  check(errors.length === 0, `no page errors ${errors.slice(0, 3)}`);
  check(!logs.api.includes(created.token), 'applicant token never written to the API log');

  const closed = new Promise((resolve) => api.once('exit', resolve));
  api.kill();
  await closed;
  api = startApi();
  await waitFor(`${API}/health`);
  const stillOut = await fetch(`${API}/auth/me`, {
    headers: { authorization: `Bearer ${decodeURIComponent(oldCookie)}` },
  });
  check(stillOut.status === 401, 'sign-out survives an API restart');
  const restored = await load(created.id);
  check(restored.status === 'cleared', 'applications survive an API restart');
} catch (e) {
  console.log('FAIL (aborted)', e.message.split('\n').slice(0, 6).join('\n'));
  let i = 0;
  for (const c of browser.contexts()) {
    for (const p of c.pages()) await p.screenshot({ path: path.join(TMP, `failure-${i++}.png`) });
  }
  console.log(`screenshots in ${TMP}`);
  failures++;
}
await browser.close();
console.log(`failures: ${failures}`);
if (failures === 0) fs.rmSync(TMP, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
