import { expect, test } from '@jupyterlab/galata';

test('Should add shapes to the right document of a notebook', async ({
  page
}) => {
  await page.notebook.createNew('two-documents.ipynb');
  await page.notebook.setCell(
    0,
    'code',
    "from jupytercad_lab import CadDocument\ndisplay(CadDocument().add_box('First'))\ndisplay(CadDocument().add_box('Second'))"
  );
  await page.notebook.run();

  const second = page.locator('.jupytercad-notebook-widget').nth(1);
  await second.locator('canvas').first().click();
  await second.getByTitle('New Cone').click();
  await page
    .locator('.jp-Dialog')
    .getByRole('button', { name: 'Submit' })
    .click();

  await page.sidebar.openTab('jupytercad::leftControlPanel');
  const tree = page.locator('[data-test-id="react-tree-root"]');
  await expect(tree.getByText('Second')).toBeVisible();
  await expect(tree.getByText('Cone 1')).toBeVisible();
});
