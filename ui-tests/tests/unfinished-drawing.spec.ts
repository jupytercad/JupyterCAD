import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should not save an unfinished line', async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

  await page.getByTitle('New Sketch').click();
  const canvas = page.locator('.jpcad-sketcher-Sketcher canvas');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'LINE' }).click();
  await canvas.click({ position: { x: 100, y: 100 } });
  await canvas.hover({ position: { x: 300, y: 120 } });

  await page.getByRole('button', { name: 'CIRCLE' }).click();
  await canvas.click({ position: { x: 400, y: 200 } });
  await canvas.hover({ position: { x: 450, y: 200 } });
  await canvas.click({ position: { x: 450, y: 200 } });

  await page.getByPlaceholder('Sketch name').fill('Sketch');
  await page.getByRole('button', { name: 'SAVE' }).click();
  await expect(page.locator('.jp-Dialog')).toHaveCount(0);

  const geometry = await page.evaluate(() => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    return widget.model.sharedModel.getObjectByName('Sketch').parameters
      .Geometry;
  });
  expect(geometry).toHaveLength(1);
});
