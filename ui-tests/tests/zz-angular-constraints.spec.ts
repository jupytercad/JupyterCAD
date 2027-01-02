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

const addObject = async (
  page: Page,
  title: string,
  name: string,
  shape: string,
  parameters: Record<string, number>
) => {
  await page.getByTitle(title).click();
  const dialog = page.locator('.jp-Dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input#root_Name').fill(name);
  for (const [key, value] of Object.entries(parameters)) {
    await dialog.locator(`input#root_${key}`).fill(String(value));
  }
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(async () => (await readObject(page, name))?.shape)
    .toBe(shape);
};

test('Should accept FreeCAD angle boundaries', async ({ page }) => {
  await addObject(page, 'New Sphere', 'BoundarySphere', 'Part::Sphere', {
    Radius: 1,
    Angle1: -90,
    Angle2: 90,
    Angle3: 360
  });
  await addObject(page, 'New Torus', 'BoundaryTorus', 'Part::Torus', {
    Radius1: 3,
    Radius2: 1,
    Angle1: -180,
    Angle2: 180,
    Angle3: 360
  });

  await expect
    .poll(
      async () => (await readObject(page, 'BoundarySphere'))?.metadata?.mass
    )
    .toBeCloseTo((4 * Math.PI) / 3, 6);
  await expect
    .poll(async () => (await readObject(page, 'BoundaryTorus'))?.metadata?.mass)
    .toBeCloseTo(6 * Math.PI ** 2, 6);
});

test('Should show FreeCAD angle bounds in creation dialogs', async ({
  page
}) => {
  await page.getByTitle('New Sphere').click();
  let dialog = page.locator('.jp-Dialog');
  await dialog.locator('input#root_Angle1').fill('91');
  await expect(dialog).toContainText('must be <= 90');
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toBeVisible();
  expect(await readObject(page, 'Sphere 1')).toBeUndefined();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByTitle('New Torus').click();
  dialog = page.locator('.jp-Dialog');
  await dialog.locator('input#root_Angle1').fill('-181');
  await expect(dialog).toContainText('must be >= -180');
  await dialog.locator('input#root_Angle1').fill('-180');
  await dialog.locator('input#root_Angle3').fill('361');
  await expect(dialog).toContainText('must be <= 360');
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toBeVisible();
  expect(await readObject(page, 'Torus 1')).toBeUndefined();
});
