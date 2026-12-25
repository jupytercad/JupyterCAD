import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should toggle turntable auto-rotation and adjust its speed', async ({
  page
}) => {
  await page.goto();
  await page.getByTitle('Create a new JCAD Editor').first().click();
  await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

  const readCameraPosition = async (): Promise<number[] | undefined> => {
    return page.evaluate(() => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      return widget.model.localState?.camera?.value?.position as
        number[] | undefined;
    });
  };

  const button = page.getByTitle('Toggle Turntable View');
  const speed = page.getByRole('slider', { name: 'Turntable speed' });
  await expect(button).toBeVisible();
  await expect(button.locator('svg')).toHaveAttribute(
    'data-icon',
    'jupytercad:turntable-icon'
  );
  await expect(speed).toHaveCount(0);
  await button.click();

  const toggledButton = page
    .locator('.jp-CommandToolbarButton.lm-mod-toggled')
    .filter({ has: button });
  await expect(toggledButton).toHaveCount(1);
  await expect(button.locator('svg')).toHaveAttribute(
    'data-icon',
    'jupytercad:turntable-icon'
  );
  await expect(speed).toBeVisible();
  await expect(speed).toHaveValue('2');

  await speed.fill('4');
  await expect(speed).toHaveValue('4');
  expect(
    await page.evaluate(() => {
      const widget = window.jupyterapp.shell.currentWidget as any;
      return widget.content.currentViewModel.viewSettings.turntableSpeed;
    })
  ).toBe(4);

  await page.waitForTimeout(350);
  const firstPosition = await readCameraPosition();
  await page.waitForTimeout(350);
  const secondPosition = await readCameraPosition();

  expect(firstPosition).toBeDefined();
  expect(secondPosition).toBeDefined();
  expect(secondPosition).not.toEqual(firstPosition);

  await button.click();
  await expect(toggledButton).toHaveCount(0);
  await expect(button.locator('svg')).toHaveAttribute(
    'data-icon',
    'jupytercad:turntable-icon'
  );
  await expect(speed).toHaveCount(0);

  await page.waitForTimeout(250);
  const stoppedPosition = await readCameraPosition();
  await page.waitForTimeout(350);
  expect(await readCameraPosition()).toEqual(stoppedPosition);
});
