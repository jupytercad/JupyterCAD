import { expect, test, galata } from '@jupyterlab/galata';
import path from 'path';

test.use({ autoGoto: false });

test.describe('Per-edge operation forms', () => {
  test('keeps remove buttons on the same row as their inputs', async ({
    page,
    request
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const content = galata.newContentsHelper(request);
    await content.uploadFile(
      path.resolve(__dirname, '../fixtures/per-edge.jcad'),
      '/per-edge.jcad'
    );

    await page.page.goto(`${page.baseURL}/lab/tree/per-edge.jcad`);
    await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
    if (await page.getByRole('button', { name: 'Ok' }).isVisible()) {
      await page.getByRole('button', { name: 'Ok' }).click();
    }

    await page
      .locator('[data-test-id="react-tree-root"]')
      .getByText('Fillet1', { exact: true })
      .click();

    const rows = page.locator('.array-item-mixed');
    await expect(rows).toHaveCount(3);
    for (let index = 0; index < 3; index++) {
      const row = rows.nth(index);
      const input = await row.locator('input').first().boundingBox();
      const button = await row.locator('.array-item-remove').boundingBox();
      expect(input).not.toBeNull();
      expect(button).not.toBeNull();
      if (!input || !button) {
        continue;
      }

      expect(button.y).toBeLessThan(input.y + input.height);
      expect(button.y + button.height).toBeGreaterThan(input.y);
      expect(button.x).toBeGreaterThan(input.x + input.width);
    }
  });
});
