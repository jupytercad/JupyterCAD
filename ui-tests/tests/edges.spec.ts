import { expect, test, galata } from '@jupyterlab/galata';
import path from 'path';

test.use({ autoGoto: false });

test.describe('Per-edge operation forms', () => {
  test('renders aligned per-edge controls with stacked validation errors', async ({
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
    const expectedInputWidths = await rows
      .nth(0)
      .locator('input')
      .evaluateAll(inputs =>
        inputs.map(input => input.getBoundingClientRect().width)
      );
    await expect(
      page.getByText('Start radius', { exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByText('End radius', { exact: true }).first()
    ).toBeVisible();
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

    await page.getByRole('button', { name: 'Add edge' }).click();
    await expect(rows).toHaveCount(4);
    const newRow = rows.nth(3);
    const newIndex = newRow.locator('input').first();
    await expect(newIndex).toHaveValue('');
    const errors = newRow.locator('.validationErrors');
    await expect(errors).toBeVisible();

    const newInputs = await newRow.locator('input').evaluateAll(inputs =>
      inputs.map(input => {
        const bounds = input.getBoundingClientRect();
        return { width: bounds.width, bottom: bounds.bottom };
      })
    );
    expect(newInputs).toHaveLength(expectedInputWidths.length);
    newInputs.forEach((input, index) => {
      expect(input.width).toBeCloseTo(expectedInputWidths[index], 0);
    });

    const inputBounds = await newIndex.boundingBox();
    const removeBounds = await newRow
      .locator('.array-item-remove')
      .boundingBox();
    const errorBounds = await errors.boundingBox();
    expect(inputBounds).not.toBeNull();
    expect(removeBounds).not.toBeNull();
    expect(errorBounds).not.toBeNull();
    if (inputBounds && removeBounds && errorBounds) {
      expect(removeBounds.y).toBeLessThan(inputBounds.y + inputBounds.height);
      expect(removeBounds.y + removeBounds.height).toBeGreaterThan(
        inputBounds.y
      );
      for (const input of newInputs) {
        expect(errorBounds.y).toBeGreaterThanOrEqual(input.bottom);
      }
    }

    await newIndex.fill('5');
    await expect(newIndex).toHaveValue('5');
  });

  test('aligns chamfer inputs independently of caption heights', async ({
    page,
    request
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const content = galata.newContentsHelper(request);
    await content.uploadFile(
      path.resolve(__dirname, '../fixtures/per-edge-chamfer.jcad'),
      '/per-edge-chamfer.jcad'
    );

    await page.page.goto(`${page.baseURL}/lab/tree/per-edge-chamfer.jcad`);
    await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
    if (await page.getByRole('button', { name: 'Ok' }).isVisible()) {
      await page.getByRole('button', { name: 'Ok' }).click();
    }

    await page
      .locator('[data-test-id="react-tree-root"]')
      .getByText('Chamfer1', { exact: true })
      .click();

    await expect(
      page.getByText('Distance (reference face)', { exact: true }).first()
    ).toBeVisible();
    const rows = page.locator('.array-item-mixed');
    await expect(rows).toHaveCount(3);

    for (let rowIndex = 0; rowIndex < 3; rowIndex++) {
      const properties = await rows
        .nth(rowIndex)
        .locator('.array-item-property')
        .evaluateAll(elements =>
          elements.map(property => {
            const input = property.querySelector('input');
            if (!input) {
              throw new Error('Missing per-edge property input');
            }
            const propertyBounds = property.getBoundingClientRect();
            const inputBounds = input.getBoundingClientRect();
            return {
              rowY: propertyBounds.y,
              inputY: inputBounds.y,
              inputWidth: inputBounds.width
            };
          })
        );
      expect(properties).toHaveLength(4);
      const visualRowPositions = [
        ...new Set(properties.map(property => property.rowY))
      ];
      for (const rowY of visualRowPositions) {
        const visualRow = properties.filter(property => property.rowY === rowY);
        for (const property of visualRow) {
          expect(property.inputY).toBeCloseTo(visualRow[0].inputY, 0);
          expect(property.inputWidth).toBeCloseTo(visualRow[0].inputWidth, 0);
        }
      }
    }
  });
});
