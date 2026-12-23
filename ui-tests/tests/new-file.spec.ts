import { expect, test } from '@jupyterlab/galata';

test('Should save a new file created from a notebook', async ({
  page,
  tmpPath
}) => {
  await page.notebook.createNew('new-file.ipynb');
  await page.notebook.setCell(
    0,
    'code',
    "from jupytercad_lab import CadDocument\ndoc = CadDocument('new-file.jcad')\ndoc.add_box('My box')"
  );
  await page.notebook.run();
  await expect(page.locator('.jupytercad-notebook-widget')).toBeVisible();
  await expect(page.locator('.jp-Dialog')).toHaveCount(0);

  await page.notebook.openByPath(`${tmpPath}/new-file.jcad`);
  await expect(
    page.locator('[data-test-id="react-tree-root"]').getByText('My box')
  ).toBeVisible();
});
