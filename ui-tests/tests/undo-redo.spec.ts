import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should undo and redo when the CAD toolbar has focus', async ({
  page
}) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('.jcad-Mainview').waitFor({ state: 'visible' });
  await page.waitForFunction(() =>
    Boolean((window.jupyterapp.shell.currentWidget as any)?.model?.sharedModel)
  );
  await page.evaluate(async () => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    await widget.context.ready;
  });

  const objectName = `undo-redo-${Date.now()}`;
  await page.evaluate(name => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    widget.model.sharedModel.addObject({
      name,
      shape: 'Part::Box',
      parameters: {
        Length: 1,
        Width: 1,
        Height: 1,
        Color: '#ffffff',
        Placement: {
          Position: [0, 0, 0],
          Axis: [1, 0, 0],
          Angle: 0
        }
      },
      visible: true
    });
  }, objectName);

  const readObjectNames = async (): Promise<string[]> => {
    return page.evaluate(() => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      return widget.model.sharedModel.objects.map((object: any) => object.name);
    });
  };

  await expect.poll(readObjectNames).toEqual([objectName]);

  const modifier = await page.evaluate(() =>
    /Mac/.test(navigator.platform) ? 'Meta' : 'Control'
  );
  const toolbarButton = page.locator('.jpcad-toolbar-widget jp-button').first();
  await toolbarButton.focus();
  await expect(toolbarButton).toBeFocused();

  await page.keyboard.press(`${modifier}+z`);
  await expect.poll(readObjectNames).toEqual([]);

  await page.keyboard.press(`${modifier}+Shift+z`);
  await expect.poll(readObjectNames).toEqual([objectName]);
});
