import { expect, test } from '@jupyterlab/galata';
// The zz prefix keeps these tests after the older timing-sensitive screenshot suites.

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

for (const { positions, expectedMass } of [
  { positions: [0, 5], expectedMass: 500 },
  { positions: [0, 5, 7], expectedMass: 300 }
]) {
  test(`Should compute the common of ${positions.length} selected boxes`, async ({
    page
  }) => {
    const names = positions.map((_, index) => String.fromCharCode(65 + index));
    await page.evaluate(xPositions => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      const selection: Record<string, { type: string }> = {};
      xPositions.forEach((x, index) => {
        const name = String.fromCharCode(65 + index);
        widget.model.sharedModel.addObject({
          name,
          shape: 'Part::Box',
          parameters: {
            Length: 10,
            Width: 10,
            Height: 10,
            Color: '#808080',
            Placement: {
              Position: [x, 0, 0],
              Axis: [0, 0, 1],
              Angle: 0
            }
          },
          visible: true
        });
        selection[name] = { type: 'shape' };
      });
      widget.model.syncSelected(selection, 'multicommon-test');
    }, positions);

    await expect
      .poll(() =>
        page.evaluate(() => {
          const widget = window.jupyterapp.shell.currentWidget as any;
          return Object.keys(widget.model.localState?.selected?.value ?? {});
        })
      )
      .toEqual(names);

    await page.getByTitle(/^Intersection/).click();
    await expect(page.locator('.jp-Dialog')).toBeVisible();
    const shapeFields = page.locator('.jp-Dialog').getByRole('combobox');
    await expect(shapeFields).toHaveCount(positions.length);
    for (let index = 0; index < names.length; index++) {
      await expect(shapeFields.nth(index)).toHaveValue(names[index]);
    }

    await page
      .locator('.jp-Dialog')
      .getByRole('button', { name: 'Submit' })
      .click();
    await expect(page.locator('.jp-Dialog')).toHaveCount(0);

    const readIntersection = async () => {
      return page.evaluate(() => {
        const widget = window.jupyterapp.shell.currentWidget as any;
        const object =
          widget.model.sharedModel.getObjectByName('Intersection 1');
        return object
          ? {
              shapes: object.parameters.Shapes,
              mass: object.shapeMetadata?.mass
            }
          : undefined;
      });
    };

    await expect
      .poll(async () => (await readIntersection())?.shapes)
      .toEqual(names);
    await expect
      .poll(async () => {
        const mass = (await readIntersection())?.mass;
        return mass !== undefined && Math.abs(mass - expectedMass) <= 1e-8;
      })
      .toBe(true);
  });
}
