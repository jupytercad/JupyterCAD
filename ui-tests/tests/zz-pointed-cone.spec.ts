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

const addCone = async (
  page: Page,
  name: string,
  parameters: Record<string, number>,
  positionX?: number
) => {
  await page.getByTitle('New Cone').click();
  const dialog = page.locator('.jp-Dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input#root_Name').fill(name);
  for (const [key, value] of Object.entries(parameters)) {
    await dialog.locator(`input#root_${key}`).fill(String(value));
  }
  if (positionX !== undefined) {
    await dialog
      .getByRole('group', { name: 'Position', exact: true })
      .getByRole('spinbutton')
      .first()
      .fill(String(positionX));
  }
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(async () => (await readObject(page, name))?.shape)
    .toBe('Part::Cone');
};

test('Should create pointed cones with either zero radius', async ({
  page
}) => {
  await addCone(page, 'PointedTop', { Radius1: 1, Radius2: 0 });
  await addCone(page, 'PointedBottom', { Radius1: 0, Radius2: 1 }, 3);

  for (const [name, radius1, radius2, centerZ] of [
    ['PointedTop', 1, 0, 0.25],
    ['PointedBottom', 0, 1, 0.75]
  ] as const) {
    const object = await readObject(page, name);
    expect(object?.parameters).toMatchObject({
      Radius1: radius1,
      Radius2: radius2
    });
    await expect
      .poll(async () => (await readObject(page, name))?.metadata?.mass)
      .toBeCloseTo(Math.PI / 3, 6);
    await expect
      .poll(
        async () => (await readObject(page, name))?.metadata?.centerOfMass?.[2]
      )
      .toBeCloseTo(centerZ, 6);
  }
});
