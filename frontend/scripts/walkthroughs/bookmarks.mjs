// A fresh browser context per walkthrough. Avoid writing to the shared preview counter.
export default async function bookmarks(page, base) {
  const path = '/blog/sportsdataverse-python-module';
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/views/**', (route) => route.abort());
  await page.goto(base + path, { waitUntil: 'networkidle' });

  const toggle = page.getByRole('button', { name: 'Save for Later' });
  await toggle.click();
  await page.locator('button[aria-pressed="true"][title="Save for Later"]').waitFor();

  await page.goto(base + '/blog/bookmark', { waitUntil: 'networkidle' });
  await page.locator('main a[href="' + path + '"]').click();
  await page.locator('button[aria-pressed="true"][title="Save for Later"]').waitFor();
  await toggle.click();
  await page.locator('button[aria-pressed="false"][title="Save for Later"]').waitFor();
  await page.goto(base + '/blog/bookmark', { waitUntil: 'networkidle' });
  await page.getByText('Nothing to see here.').waitFor();
  if (errors.length) throw new Error(errors.join('\n'));
}
