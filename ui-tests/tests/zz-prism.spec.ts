import { expect, test } from '@jupyterlab/galata';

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

test('Should create a prism with the default parameters', async ({ page }) => {
  await page.getByTitle('New Prism').click();
  const dialog = page.locator('.jp-Dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);

  const readPrism = async () => {
    return page.evaluate(() => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      const object = widget.model.sharedModel.getObjectByName('Prism 1');
      return object
        ? {
            shape: object.shape,
            parameters: object.parameters,
            mass: object.shapeMetadata?.mass
          }
        : undefined;
    });
  };

  await expect.poll(async () => (await readPrism())?.shape).toBe('Part::Prism');
  await expect
    .poll(async () => (await readPrism())?.parameters)
    .toMatchObject({
      Polygon: 6,
      Circumradius: 2,
      Height: 10,
      FirstAngle: 0,
      SecondAngle: 0
    });
  await expect
    .poll(async () => {
      const mass = (await readPrism())?.mass;
      return mass !== undefined && Math.abs(mass - 60 * Math.sqrt(3)) < 1e-6;
    })
    .toBe(true);
});

test('Should skew a prism in both local axis directions', async ({ page }) => {
  await page.evaluate(async () => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    await window.jupyterapp.commands.execute('jupytercad:newPrismWithParams', {
      filePath: widget.model.filePath,
      Name: 'SkewedPrism',
      parameters: {
        Polygon: 4,
        Circumradius: 1,
        Height: 2,
        FirstAngle: 45,
        SecondAngle: 45,
        Color: '#808080',
        Placement: { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 }
      }
    });
  });

  await expect
    .poll(() =>
      page.evaluate(() => {
        const widget = window.jupyterapp.shell.currentWidget as any;
        const metadata =
          widget.model.sharedModel.getObjectByName(
            'SkewedPrism'
          )?.shapeMetadata;
        const center = metadata?.centerOfMass;
        return (
          metadata?.mass !== undefined &&
          Math.abs(metadata.mass - 4) < 1e-6 &&
          center !== undefined &&
          Math.abs(center[0] - 1) < 1e-6 &&
          Math.abs(center[1] - 1) < 1e-6 &&
          Math.abs(center[2] - 1) < 1e-6
        );
      })
    )
    .toBe(true);
});
