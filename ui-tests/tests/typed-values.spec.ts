import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test.beforeEach(async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
});

test('Should keep a typed value when selecting another object', async ({
  page
}) => {
  for (let i = 0; i < 2; i++) {
    await page.getByTitle('New Box').click();
    await page
      .locator('.jp-Dialog')
      .getByRole('button', { name: 'Submit' })
      .click();
    await expect(page.locator('.jp-Dialog')).toHaveCount(0);
  }

  const tree = page.locator('[data-test-id="react-tree-root"]');
  await tree.getByText('Box 1').click();
  await page.locator('input#root_Length').fill('12');
  await tree.getByText('Box 2').click();
  await expect(page.locator('input#root_Length')).toHaveValue('1');
  await tree.getByText('Box 1').click();
  await expect(page.locator('input#root_Length')).toHaveValue('12');
});
