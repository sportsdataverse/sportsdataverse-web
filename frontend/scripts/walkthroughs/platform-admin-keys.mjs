// /platform/admin/keys and /traffic: every key is named by its holder. The Keys usage
// table shows owner, note and issuer; an org owner issues a key for an outside login
// with a note and it lands in that login's key list; the Traffic tab labels each
// request's key with its owner and note. /platform is behind org sign-in, so this is
// recorded locally against a throwaway Data API + Postgres seeded with invented people
// (see the PR's Walkthrough clip) and is NOT listed on the PR's `Walkthrough steps:` line.
const shot = async (page, name) => {
  if (!process.env.WALKTHROUGH_SHOTS) return;
  const w = page.viewportSize()?.width ?? 0;
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.screenshot({ path: `${process.env.WALKTHROUGH_SHOTS}/${name}-${w}-${dark ? 'dark' : 'light'}.png`, fullPage: true });
};

const steps = async (page, base) => {
  // An org-admin session: a cookie minted per memory sdv_web_admin_clip_recipe
  // (isOrgMember: true, role: "admin", no accessToken).
  if (!process.env.SDV_SESSION_COOKIE) throw new Error('set SDV_SESSION_COOKIE to a minted authjs.session-token');
  await page.context().addCookies([{ name: 'authjs.session-token', value: process.env.SDV_SESSION_COOKIE, url: base }]);

  await page.goto(base + '/platform/admin/keys', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Usage' }).waitFor({ timeout: 60_000 });
  await page.locator('tbody tr').filter({ hasText: 'gh:jdoe-demo' }).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await shot(page, 'keys');

  // Issue a read key for an outside login, with a note saying who it is for.
  const login = `newcollab-${Date.now().toString(36).slice(-5)}`;
  await page.getByLabel('GitHub login to manage keys for').fill(login);
  await page.getByText(`${login} holds no active key`).waitFor({ timeout: 15_000 });
  await page.getByLabel('Note for the new key').fill('Pat Lee, Demo Labs (synthetic): API trial');
  const issued = page.waitForResponse((r) => r.url().includes('/api/platform/keys/for') && r.request().method() === 'POST', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Issue read key' }).click();
  if (!(await issued).ok()) throw new Error('issue failed');
  await page.getByText('Pat Lee, Demo Labs (synthetic): API trial').waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1_200);
  await shot(page, 'keys-issued');

  await page.goto(base + '/platform/admin/traffic', { waitUntil: 'domcontentloaded' });
  await page.getByText('Jane Doe, ACME Analytics (synthetic)', { exact: false }).first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  await shot(page, 'traffic');
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(1_000);
};

export default steps;
