import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test.beforeEach(async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
});

test('Should say what a tool is missing', async ({ page }) => {
  await page.getByTitle(/^Cut/).click();
  await expect(page.locator('.jp-Dialog')).toContainText(
    'Create at least 2 objects first.'
  );
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByTitle(/fillet/i).click();
  await expect(page.locator('.jp-Dialog')).toContainText(
    'Select at least one edge first.'
  );
});
