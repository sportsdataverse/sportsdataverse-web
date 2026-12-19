// The skip link is the first tab stop; on phones the sheet menu closes when a link is tapped,
// including the link for the page you are already on.
const steps = async (page, base) => {
  for (const path of ['/pricing', '/pricing/compare', '/products/api']) {
    const response = await page.request.get(base + path, { maxRedirects: 0 });
    if (response.status() !== 404) throw new Error(path + ' should return 404 to visitors');
    if ((await response.text()).includes('SportsDataverse Data API plans:')) {
      throw new Error(path + ' leaked preview metadata');
    }
  }
  await page.goto(base + '/about', { waitUntil: 'networkidle' });
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Skip to content' });
  await skipLink.waitFor({ state: 'visible', timeout: 5000 });
  // visible is not enough: the unfocused sr-only link also counts as visible to Playwright
  await skipLink.evaluate((link) => {
    if (document.activeElement !== link) throw new Error('Skip to content is not the first tab stop');
  });
  await page.waitForTimeout(800);
  if (await page.locator('header a[href="/pricing"]').count()) throw new Error('Public header exposes pricing');
  const menu = page.getByRole('button', { name: 'Open menu' });
  if (!(await menu.isVisible())) {
    const learn = page.locator('header summary');
    await learn.focus();
    await page.keyboard.press('ArrowDown');
    const first = page.locator('header details a').first();
    if (!(await first.evaluate((link) => link === document.activeElement))) throw new Error('Learn did not focus its first link');
    await page.keyboard.press('Escape');
    if (!(await learn.evaluate((el) => el === document.activeElement)) || await first.isVisible()) {
      throw new Error('Learn did not close and restore focus');
    }
    // desktop: the flat header links are shown instead of the sheet
    await page.locator('header nav').getByRole('link', { name: 'Packages' }).click();
    await page.waitForURL('**/packages', { timeout: 10000 });
    await page.waitForTimeout(1000);
    return;
  }
  const dialog = page.getByRole('dialog');
  await menu.click();
  await dialog.waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden', timeout: 5000 });
  if (!(await menu.evaluate((button) => button === document.activeElement))) throw new Error('Drawer lost trigger focus');
  await menu.click();
  await dialog.waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(800);
  if (await dialog.locator('a[href="/pricing"]').count()) throw new Error('Public menu exposes pricing');
  await dialog.getByRole('link', { name: 'Packages' }).click();
  await page.waitForURL('**/packages', { timeout: 10000 });
  await dialog.waitFor({ state: 'hidden', timeout: 5000 });
  // same-route tap: nothing navigates, the sheet must still close
  await menu.click();
  await dialog.waitFor({ state: 'visible', timeout: 5000 });
  await dialog.getByRole('link', { name: 'Packages' }).click();
  await dialog.waitFor({ state: 'hidden', timeout: 5000 });
  await page.waitForTimeout(1000);
};

export default steps;
