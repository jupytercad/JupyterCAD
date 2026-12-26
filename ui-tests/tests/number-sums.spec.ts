import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test.beforeEach(async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
});

test('Should evaluate a sum in a number field', async ({ page }) => {
  await page.getByTitle('New Box').click();
  await page.locator('input#root_Length').fill('10/4');
  await page
    .locator('.jp-Dialog')
    .getByRole('button', { name: 'Submit' })
    .click();

  await page
    .locator('[data-test-id="react-tree-root"]')
    .getByText('Box 1')
    .click();
  await expect(page.locator('input#root_Length')).toHaveValue('2.5');
});
