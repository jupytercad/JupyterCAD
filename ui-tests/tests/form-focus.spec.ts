import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should be ready to type a name when a form opens', async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

  await page.getByTitle('New Box').click();
  const name = page.locator('.jp-Dialog input#root_Name');
  await expect(name).toBeFocused();
  await page.keyboard.type('Lid');
  await expect(name).toHaveValue('Lid');
});
