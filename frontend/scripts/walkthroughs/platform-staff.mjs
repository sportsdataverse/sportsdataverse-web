// /platform/staff: the account list with its customer columns, a key ID search that
// finds the key's holder, one account's page, a suspend and unsuspend with a reason,
// then the Sign-ins, Billing, Feedback and Queries tabs and the Traffic tab's owner filter.
// /platform is behind org sign-in, so this is recorded locally against a throwaway
// Data API + Postgres seeded with invented people (see the PR's Walkthrough clip) and
// is NOT listed on the PR's `Walkthrough steps:` line.
const shot = async (page, name) => {
  if (!process.env.WALKTHROUGH_SHOTS) return;
  const w = page.viewportSize()?.width ?? 0;
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.screenshot({ path: `${process.env.WALKTHROUGH_SHOTS}/${name}-${w}-${dark ? 'dark' : 'light'}.png`, fullPage: true });
};

const OWNER = 'email:kat@example.test'; // an invented customer in the seeded database

const steps = async (page, base) => {
  // An org-admin session: a minted authjs.session-token (isOrgMember: true,
  // role: "admin", no accessToken).
  if (!process.env.SDV_SESSION_COOKIE) throw new Error('set SDV_SESSION_COOKIE to a minted authjs.session-token');
  await page.context().addCookies([{ name: 'authjs.session-token', value: process.env.SDV_SESSION_COOKIE, url: base }]);

  await page.goto(base + '/platform/staff', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Accounts' }).waitFor({ timeout: 60_000 });
  const row = page.locator('tbody tr').filter({ hasText: OWNER }).first();
  await row.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await shot(page, 'staff-accounts');

  // One account's page: keys, sign-ins, billing, changes, recent requests.
  await row.getByRole('link', { name: OWNER }).click();
  await page.getByRole('heading', { name: 'Keys' }).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await shot(page, 'staff-account');

  // A key ID finds its holder on the list.
  const keyId = (await page.locator('section:has(h2:text-is("Keys")) tbody tr td').first().innerText()).trim().split('\n')[0]; // the note sits under the ID
  await page.goto(base + '/platform/staff', { waitUntil: 'domcontentloaded' });
  // the list first: typing before the page hydrates is lost
  await page.locator('tbody tr').filter({ hasText: OWNER }).first().waitFor({ timeout: 30_000 });
  // the search's own answer, not the list before it (the box waits 300 ms before asking)
  const searched = page.waitForResponse(
    (r) => r.url().includes('/api/platform/staff/accounts?') && new URL(r.url()).searchParams.get('q') === keyId,
    { timeout: 15_000 },
  );
  await page.getByLabel('Search owner, email or key ID').fill(keyId);
  const found = await (await searched).json();
  if (found.accounts?.length !== 1 || found.accounts[0].owner !== OWNER) {
    throw new Error('the key ID search did not answer with its holder');
  }
  // one row, and it is the holder: "No accounts match." is one row too
  const narrowed = (owner) => {
    const rows = document.querySelectorAll('tbody tr');
    return rows.length === 1 && Boolean(rows[0].textContent?.includes(owner));
  };
  await page.waitForFunction(narrowed, OWNER, { timeout: 15_000 }).catch(() => {
    throw new Error('the key ID search did not narrow to its holder');
  });
  await page.waitForTimeout(800);

  // Suspend with a reason, then lift it.
  await page.goto(base + '/platform/staff/account?owner=' + encodeURIComponent(OWNER), { waitUntil: 'domcontentloaded' });
  for (const [action, reason, done] of [
    ['Suspend', 'Walkthrough: chargeback under review', 'Unsuspend'],
    ['Unsuspend', 'Walkthrough: chargeback withdrawn', 'Suspend'],
  ]) {
    await page.getByRole('button', { name: action, exact: true }).click();
    await page.getByLabel('Reason (kept in the audit trail)').fill(reason);
    if (action === 'Suspend') await shot(page, 'staff-suspend-dialog');
    const sent = page.waitForResponse((r) => r.url().includes('/api/platform/staff/suspend') && r.request().method() === 'POST', { timeout: 15_000 });
    await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();
    if (!(await sent).ok()) throw new Error(`${action} failed`);
    await page.getByRole('button', { name: done, exact: true }).waitFor({ timeout: 15_000 });
    await page.getByText(reason).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(800);
    if (action === 'Suspend') await shot(page, 'staff-account-suspended');
  }

  for (const [tab, heading, name, loaded] of [
    ['Sign-ins', 'Sign-ins', 'staff-signins', 'tbody tr'],
    ['Billing', 'Holds', 'staff-billing', 'tbody tr'],
    ['Feedback', 'Feedback', 'staff-feedback', 'main li'],
    ['Queries', 'Queries', 'staff-queries', 'tbody tr'],
  ]) {
    await page.getByRole('link', { name: tab, exact: true }).click();
    await page.getByRole('heading', { name: heading, exact: true }).waitFor({ timeout: 30_000 });
    await page.locator(loaded).first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(800);
    await shot(page, name);
  }

  await page.goto(base + '/platform/admin/traffic', { waitUntil: 'domcontentloaded' });
  await page.locator('tbody tr').first().waitFor({ timeout: 60_000 }); // hydrated: typing before is lost
  await page.getByLabel('Owner').fill('email:ada@example.test');
  await page.getByLabel('Tier').fill('plus');
  await page.waitForFunction(
    () => [...document.querySelectorAll('tbody tr')].every((r) => r.textContent?.includes('email:ada@example.test')),
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_200);
  await shot(page, 'traffic-owner-filter');
};

export default steps;
