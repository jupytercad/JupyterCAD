import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should not cut an object with itself', async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

  const dialog = page.locator('.jp-Dialog');
  for (const title of ['New Box', 'New Sphere']) {
    await page.getByTitle(title).click();
    await dialog.getByRole('button', { name: 'Submit' }).click();
    await expect(dialog).toHaveCount(0);
  }
  await expect(
    page.locator('[data-test-id="react-tree-root"]').getByText('Sphere 1')
  ).toBeVisible();

  await page.evaluate(() => {
    const { model } = window.jupyterapp.shell.currentWidget as any;
    const { name } = model.sharedModel.objects[1];
    model.syncSelected({ [name]: { type: 'shape' } });
  });
  await page.getByTitle(/^Cut/).click();

  const selected = (id: string) => dialog.locator(`#${id} option:checked`);
  await expect(selected('root_Base')).toHaveText('Sphere 1');
  await expect(selected('root_Tool')).toHaveText('Box 1');
});
