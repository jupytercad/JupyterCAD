import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should keep the form open when the name is used', async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

  const dialog = page.locator('.jp-Dialog');
  const submit = dialog.getByRole('button', { name: 'Submit' });
  const tree = page.locator('[data-test-id="react-tree-root"]');
  await page.getByTitle('New Box').click();
  await submit.click();
  await expect(tree.getByText('Box 1')).toBeVisible();

  await page.getByTitle('New Box').click();
  await dialog.locator('input#root_Name').fill('Box 1');
  await submit.click();
  await expect(dialog).toContainText('This name is already used');

  await dialog.locator('input#root_Name').fill('Lid');
  await submit.click();
  await expect(tree.getByText('Lid')).toBeVisible();
});
