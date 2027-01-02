import { expect, test } from '@jupyterlab/galata';
import type { Page } from '@playwright/test';

test.use({ autoGoto: false });

const readObject = async (page: Page, name: string) => {
  return page.evaluate((objectName: string) => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    const object = widget.model.sharedModel.getObjectByName(objectName);
    return object
      ? {
          parameters: object.parameters,
          metadata: object.shapeMetadata
        }
      : undefined;
  }, name);
};

async function createExtrusion(
  page: Page,
  name: string,
  options: {
    lengthFwd: number;
    lengthRev?: number;
    reversed?: boolean;
    symmetric?: boolean;
  }
) {
  await page
    .getByTitle(/^Extrusion/)
    .first()
    .click();
  const dialog = page.locator('.jp-Dialog');
  await dialog.locator('input#root_Name').fill(name);
  await dialog.locator('select#root_Base').selectOption({ label: 'Sketch' });
  await dialog.locator('input#root_LengthFwd').fill(`${options.lengthFwd}`);
  await dialog
    .locator('input#root_LengthRev')
    .fill(`${options.lengthRev ?? 0}`);
  await dialog.locator('input#root_Solid').check();
  await expect(dialog.locator('input#root_Reversed')).not.toBeChecked();
  await expect(dialog.locator('input#root_Symmetric')).not.toBeChecked();
  if (options.reversed) {
    await dialog.locator('input#root_Reversed').check();
  }
  if (options.symmetric) {
    await dialog.locator('input#root_Symmetric').check();
  }
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(async () => Boolean(await readObject(page, name)))
    .toBe(true);
}

test('Should apply FreeCAD reversed and symmetric extrusion semantics', async ({
  page
}) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
  await page.locator('.jcad-Mainview').waitFor({ state: 'visible' });
  await page.waitForFunction(() =>
    Boolean((window.jupyterapp.shell.currentWidget as any)?.model?.sharedModel)
  );
  await page.evaluate(async () => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    await widget.context.ready;
  });
  await page.waitForFunction(() =>
    Boolean(
      (window.jupyterapp.shell.currentWidget as any)?.content?.currentViewModel
        ?.id
    )
  );
  await page.evaluate(() => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    widget.model.sharedModel.addObject({
      name: 'Sketch',
      shape: 'Sketcher::SketchObject',
      visible: true,
      parameters: {
        AttachmentOffset: {
          Position: [0, 0, 0],
          Axis: [0, 0, 1],
          Angle: 0
        },
        Geometry: [
          {
            TypeId: 'Part::GeomCircle',
            CenterX: 0,
            CenterY: 0,
            CenterZ: 0,
            NormalX: 0,
            NormalY: 0,
            NormalZ: 1,
            AngleXU: 0,
            Radius: 2
          }
        ],
        Placement: {
          Position: [0, 0, 0],
          Axis: [0, 0, 1],
          Angle: 0
        },
        Color: '#808080'
      }
    });
  });

  await createExtrusion(page, 'SymmetricExtrusion', {
    lengthFwd: 6,
    lengthRev: 99,
    symmetric: true
  });
  const symmetric = await readObject(page, 'SymmetricExtrusion');
  expect(symmetric?.parameters.Reversed ?? false).toBe(false);
  expect(symmetric?.parameters.Symmetric).toBe(true);
  expect(symmetric?.parameters.LengthRev).toBe(99);
  await expect
    .poll(
      async () => (await readObject(page, 'SymmetricExtrusion'))?.metadata?.mass
    )
    .toBeCloseTo(24 * Math.PI, 6);
  const symmetricCenter = (await readObject(page, 'SymmetricExtrusion'))
    ?.metadata?.centerOfMass;
  expect(symmetricCenter?.[0]).toBeCloseTo(0, 3);
  expect(symmetricCenter?.[1]).toBeCloseTo(0, 3);
  expect(symmetricCenter?.[2]).toBeCloseTo(0, 3);

  await createExtrusion(page, 'ReversedExtrusion', {
    lengthFwd: 3,
    reversed: true
  });
  const reversed = await readObject(page, 'ReversedExtrusion');
  expect(reversed?.parameters.Reversed).toBe(true);
  expect(reversed?.parameters.Symmetric ?? false).toBe(false);
  await expect
    .poll(
      async () => (await readObject(page, 'ReversedExtrusion'))?.metadata?.mass
    )
    .toBeCloseTo(12 * Math.PI, 6);
  const reversedCenter = (await readObject(page, 'ReversedExtrusion'))?.metadata
    ?.centerOfMass;
  expect(reversedCenter?.[0]).toBeCloseTo(0, 3);
  expect(reversedCenter?.[1]).toBeCloseTo(0, 3);
  expect(reversedCenter?.[2]).toBeCloseTo(-1.5, 3);
});
