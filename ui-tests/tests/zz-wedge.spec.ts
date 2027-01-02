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

test('Should create a wedge with the default parameters', async ({ page }) => {
  await page.getByTitle('New Wedge').click();
  const dialog = page.locator('.jp-Dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);

  const readWedge = async () => {
    return page.evaluate(() => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      const object = widget.model.sharedModel.getObjectByName('Wedge 1');
      return object
        ? {
            shape: object.shape,
            parameters: object.parameters,
            mass: object.shapeMetadata?.mass
          }
        : undefined;
    });
  };

  await expect.poll(async () => (await readWedge())?.shape).toBe('Part::Wedge');
  await expect
    .poll(async () => (await readWedge())?.parameters)
    .toMatchObject({
      Xmin: 0,
      Ymin: 0,
      Zmin: 0,
      X2min: 2,
      Z2min: 2,
      Xmax: 10,
      Ymax: 10,
      Zmax: 10,
      X2max: 8,
      Z2max: 8
    });
  await expect
    .poll(async () => {
      const mass = (await readWedge())?.mass;
      return mass !== undefined && Math.abs(mass - 1960 / 3) < 1e-6;
    })
    .toBe(true);
});

test('Should create a pyramid when the top face collapses to a point', async ({
  page
}) => {
  await page.evaluate(async () => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    await window.jupyterapp.commands.execute('jupytercad:newWedgeWithParams', {
      filePath: widget.model.filePath,
      Name: 'Pyramid',
      parameters: {
        Xmin: 0,
        Ymin: 0,
        Zmin: 0,
        X2min: 5,
        Z2min: 5,
        Xmax: 10,
        Ymax: 10,
        Zmax: 10,
        X2max: 5,
        Z2max: 5,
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
          widget.model.sharedModel.getObjectByName('Pyramid')?.shapeMetadata;
        const center = metadata?.centerOfMass;
        return (
          metadata?.mass !== undefined &&
          Math.abs(metadata.mass - 1000 / 3) < 1e-6 &&
          center !== undefined &&
          Math.abs(center[0] - 5) < 1e-6 &&
          Math.abs(center[1] - 2.5) < 1e-6 &&
          Math.abs(center[2] - 5) < 1e-6
        );
      })
    )
    .toBe(true);
});

test('Should preserve top deltas within the OCCT confusion tolerance', async ({
  page
}) => {
  const cases = [
    { name: 'NearZeroWidth', delta: 5e-8 },
    { name: 'ConfusionWidth', delta: 1e-7 }
  ];
  await page.evaluate(async testCases => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    for (const { name, delta } of testCases) {
      await window.jupyterapp.commands.execute(
        'jupytercad:newWedgeWithParams',
        {
          filePath: widget.model.filePath,
          Name: name,
          parameters: {
            Xmin: 0,
            Ymin: 0,
            Zmin: 0,
            X2min: 2,
            Z2min: 2,
            Xmax: 10,
            Ymax: 10,
            Zmax: 10,
            X2max: 2 + delta,
            Z2max: 8,
            Color: '#808080',
            Placement: { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 }
          }
        }
      );
    }
  }, cases);

  await expect
    .poll(() =>
      page.evaluate(testCases => {
        const widget = window.jupyterapp.shell.currentWidget as any;
        return testCases.every(({ name, delta }) => {
          const mass =
            widget.model.sharedModel.getObjectByName(name)?.shapeMetadata?.mass;
          const expectedMass = 1300 / 3 + (110 / 3) * delta;
          return mass !== undefined && Math.abs(mass - expectedMass) < 1e-6;
        });
      }, cases)
    )
    .toBe(true);
});
