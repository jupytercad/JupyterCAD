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

const addEllipsoid = async (
  page: Page,
  name: string,
  parameters: Record<string, number>
) => {
  await page.getByTitle('New Ellipsoid').click();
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
    .toBe('Part::Ellipsoid');
};

// Shared metadata uses OCCT's default integrator, which is approximate for
// GTransform B-splines. Exact adaptive-integration checks live in
// tests/ellipsoid.test.ts; these browser checks allow 2% metadata error.
test('Should create an ellipsoid with the default parameters', async ({
  page
}) => {
  await page.getByTitle('New Ellipsoid').click();
  const dialog = page.locator('.jp-Dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);

  await expect
    .poll(async () => (await readObject(page, 'Ellipsoid 1'))?.shape)
    .toBe('Part::Ellipsoid');
  await expect
    .poll(async () => (await readObject(page, 'Ellipsoid 1'))?.parameters)
    .toMatchObject({
      Radius1: 2,
      Radius2: 4,
      Radius3: 4,
      Angle1: -90,
      Angle2: 90,
      Angle3: 360
    });
  await expect
    .poll(async () => {
      const metadata = (await readObject(page, 'Ellipsoid 1'))?.metadata;
      const center = metadata?.centerOfMass;
      return (
        metadata?.mass !== undefined &&
        Math.abs(metadata.mass - (128 * Math.PI) / 3) <
          (128 * Math.PI * 0.02) / 3 &&
        center !== undefined &&
        center.every((value: number) => Math.abs(value) < 0.02)
      );
    })
    .toBe(true);
});

test('Should scale and trim an ellipsoid like FreeCAD', async ({ page }) => {
  await addEllipsoid(page, 'HalfEllipsoid', {
    Radius3: 6,
    Angle1: 0,
    Angle2: 90
  });
  await addEllipsoid(page, 'QuarterEllipsoid', {
    Radius3: 6,
    Angle3: 90
  });

  await expect
    .poll(async () => {
      const metadata = (await readObject(page, 'HalfEllipsoid'))?.metadata;
      const center = metadata?.centerOfMass;
      return (
        metadata?.mass !== undefined &&
        Math.abs(metadata.mass - 32 * Math.PI) < 32 * Math.PI * 0.02 &&
        center !== undefined &&
        Math.abs(center[0]) < 0.02 &&
        Math.abs(center[1]) < 0.02 &&
        Math.abs(center[2] - 0.75) < 0.02
      );
    })
    .toBe(true);
  await expect
    .poll(async () => {
      const mass = (await readObject(page, 'QuarterEllipsoid'))?.metadata?.mass;
      return (
        mass !== undefined &&
        Math.abs(mass - 16 * Math.PI) < 16 * Math.PI * 0.02
      );
    })
    .toBe(true);
});

test('Should support the legacy zero third radius', async ({ page }) => {
  await addEllipsoid(page, 'LegacyEllipsoid', { Radius3: 0 });

  await expect
    .poll(async () => {
      const mass = (await readObject(page, 'LegacyEllipsoid'))?.metadata?.mass;
      return (
        mass !== undefined &&
        Math.abs(mass - (128 * Math.PI) / 3) < (128 * Math.PI * 0.02) / 3
      );
    })
    .toBe(true);
});
