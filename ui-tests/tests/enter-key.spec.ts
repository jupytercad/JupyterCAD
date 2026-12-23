import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should create the object when pressing Enter', async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

  await page.getByTitle('New Box').click();
  const dialog = page.locator('.jp-Dialog');
  await dialog.locator('input#root_Length').fill('5');
  await page.keyboard.press('Enter');

  await expect(dialog).toHaveCount(0);
  await expect(
    page.locator('[data-test-id="react-tree-root"]').getByText('Box 1')
  ).toBeVisible();
});
