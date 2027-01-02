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

test('Should create a tube with the default parameters', async ({ page }) => {
  await page.getByTitle('New Tube').click();
  const dialog = page.locator('.jp-Dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Submit' }).click();
  await expect(dialog).toHaveCount(0);

  const readTube = async () => {
    return page.evaluate(() => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      const object = widget.model.sharedModel.getObjectByName('Tube 1');
      return object
        ? {
            shape: object.shape,
            parameters: object.parameters,
            mass: object.shapeMetadata?.mass
          }
        : undefined;
    });
  };

  await expect.poll(async () => (await readTube())?.shape).toBe('Part::Tube');
  await expect
    .poll(async () => (await readTube())?.parameters)
    .toMatchObject({ OuterRadius: 5, InnerRadius: 2, Height: 10 });
  await expect
    .poll(async () => {
      const mass = (await readTube())?.mass;
      return mass !== undefined && Math.abs(mass - 210 * Math.PI) < 1e-6;
    })
    .toBe(true);
});

test('Should create a solid cylinder when the inner radius is zero', async ({
  page
}) => {
  await page.evaluate(async () => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    await window.jupyterapp.commands.execute('jupytercad:newTubeWithParams', {
      filePath: widget.model.filePath,
      Name: 'SolidTube',
      parameters: {
        OuterRadius: 5,
        InnerRadius: 0,
        Height: 10,
        Color: '#808080',
        Placement: { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 }
      }
    });
  });

  await expect
    .poll(() =>
      page.evaluate(() => {
        const widget = window.jupyterapp.shell.currentWidget as any;
        const mass =
          widget.model.sharedModel.getObjectByName('SolidTube')?.shapeMetadata
            ?.mass;
        return mass !== undefined && Math.abs(mass - 250 * Math.PI) < 1e-6;
      })
    )
    .toBe(true);
});
