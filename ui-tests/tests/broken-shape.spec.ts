import { expect, test } from '@jupyterlab/galata';

test.use({ autoGoto: false });

test('Should open a file with a shape that cannot be built', async ({
  page,
  tmpPath
}) => {
  const Placement = { Position: [0, 0, 0], Axis: [0, 0, 1], Angle: 0 };
  const content = {
    schemaVersion: '3.0.0',
    objects: [
      {
        name: 'Box 1',
        visible: true,
        shape: 'Part::Box',
        parameters: { Length: 1, Width: 1, Height: 1, Placement }
      },
      {
        name: 'Fillet 1',
        visible: true,
        shape: 'Part::Fillet',
        dependencies: ['Box 1'],
        parameters: { Base: 'Box 1', Edge: [0], Radius: 50, Placement }
      }
    ],
    metadata: {},
    options: {},
    outputs: {}
  };
  const path = `${tmpPath}/broken.jcad`;
  await page.goto();
  await page.contents.uploadContent(JSON.stringify(content), 'text', path);
  await page.notebook.openByPath(path);
  await expect(page.getByText('Could not build Fillet 1')).toBeVisible({
    timeout: 20000
  });
  await page.waitForTimeout(5000);
  await expect(page.locator('div.jpcad-Spinner')).toHaveCSS('display', 'none', {
    timeout: 20000
  });
});
