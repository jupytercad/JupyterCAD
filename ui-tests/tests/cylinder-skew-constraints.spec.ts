import { expect, test } from '@jupyterlab/galata';
import type { Page } from '@playwright/test';

test.use({ autoGoto: false });

test.beforeEach(async ({ page }) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
  await page.waitForFunction(() =>
    Boolean((window.jupyterapp.shell.currentWidget as any)?.model?.sharedModel)
  );
  await page.evaluate(async () => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    await widget.context.ready;
  });
});

const readObject = async (page: Page, name: string) => {
  return page.evaluate((objectName: string) => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    const object = widget.model.sharedModel.getObjectByName(objectName);
    return object
      ? {
          shape: object.shape,
          parameters: object.parameters,
          metadata: object.shapeMetadata
        }
      : undefined;
  }, name);
};

test('Should create a skewed cylinder within the FreeCAD limits', async ({
  page
}) => {
  await page.getByTitle('New Cylinder').click();
  const dialog = page.locator('.jp-Dialog');
  await dialog.locator('input#root_Name').fill('SkewedCylinder');
  await dialog.locator('input#root_Radius').fill('1');
  await dialog.locator('input#root_Height').fill('2');
  await dialog.locator('input#root_FirstAngle').fill('10');
  await dialog.locator('input#root_SecondAngle').fill('-20');
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);

  await expect
    .poll(async () => (await readObject(page, 'SkewedCylinder'))?.shape)
    .toBe('Part::Cylinder');
  await expect
    .poll(
      async () => (await readObject(page, 'SkewedCylinder'))?.metadata?.mass
    )
    .toBeCloseTo(2 * Math.PI, 6);
  const center = (await readObject(page, 'SkewedCylinder'))?.metadata
    ?.centerOfMass;
  // Metadata uses OCCT's default integrator, which is approximate here.
  expect(center?.[0]).toBeCloseTo(Math.tan((10 * Math.PI) / 180), 3);
  expect(center?.[1]).toBeCloseTo(-Math.tan((20 * Math.PI) / 180), 3);
  expect(center?.[2]).toBeCloseTo(1, 3);
});

test('Should enforce the FreeCAD skew limits in the cylinder dialog', async ({
  page
}) => {
  await page.getByTitle('New Cylinder').click();
  const dialog = page.locator('.jp-Dialog');
  const firstAngle = dialog.locator('input#root_FirstAngle');
  const secondAngle = dialog.locator('input#root_SecondAngle');

  await firstAngle.fill('89.99999');
  await secondAngle.fill('-89.99999');
  await expect(dialog.locator('.error-detail')).toHaveCount(0);

  for (const [input, value, message] of [
    [firstAngle, '90', 'must be <= 89.99999'],
    [firstAngle, '-90', 'must be >= -89.99999'],
    [secondAngle, '90', 'must be <= 89.99999'],
    [secondAngle, '-90', 'must be >= -89.99999']
  ] as const) {
    await input.fill(value);
    await expect(dialog).toContainText(message);
    await input.fill('0');
    await expect(dialog.locator('.error-detail')).toHaveCount(0);
  }

  await firstAngle.fill('90');
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toBeVisible();
  expect(await readObject(page, 'Cylinder 1')).toBeUndefined();
});
