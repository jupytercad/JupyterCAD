import { expect, test, galata } from '@jupyterlab/galata';
import type { Page } from '@playwright/test';
import path from 'path';

test.use({ autoGoto: false });

const getObject = (page: Page, name: string) =>
  page.evaluate(objectName => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    return widget.model.sharedModel.getObjectByName(objectName);
  }, name);

const getSelection = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    return Object.keys(widget.model.localState?.selected?.value ?? {}).sort();
  });

const isSplitScreenEnabled = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const widget = window.jupyterapp.shell.currentWidget as any;
    return Boolean(widget.content.splitScreen?.enabled);
  });

const waitForAnimationFrames = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );

const actAndWaitForRender = async (
  page: Page,
  action: () => Promise<void>
): Promise<void> => {
  // Subscribe before acting so a fast render cannot be missed.
  const rendered = page.evaluate(
    () =>
      new Promise<void>(resolve => {
        const widget = window.jupyterapp.shell.currentWidget as any;
        const viewModel = widget.content.currentViewModel;
        const onRender = () => {
          viewModel.renderSignal.disconnect(onRender);
          resolve();
        };
        viewModel.renderSignal.connect(onRender);
      })
  );
  await Promise.all([rendered, action()]);
  await waitForAnimationFrames(page);
};

test.describe('UI Test', () => {
  const fileList = ['test.jcad', '3M_CONNECTOR.STEP', 'fan.stl'];

  test.describe('Extension activation test', () => {
    test('should emit an activation console message', async ({ page }) => {
      const logs: string[] = [];

      page.on('console', message => {
        console.log('CONSOLE MSG', message.text());
        logs.push(message.text());
      });

      await page.goto();

      expect(logs.filter(s => s === 'Initializing OCC...')).toHaveLength(1);
      expect(logs.filter(s => s === 'Done!')).toHaveLength(1);
    });
  });

  test.describe('File operations', () => {
    test.beforeAll(async ({ request }) => {
      const content = galata.newContentsHelper(request);
      await content.deleteDirectory('/examples');
      await content.uploadDirectory(
        path.resolve(__dirname, '../../examples'),
        '/examples'
      );
    });
    let errors = 0;
    test.beforeEach(async ({ page }) => {
      page.setViewportSize({ width: 1920, height: 1080 });
      page.on('console', message => {
        if (message.type() === 'error') {
          console.log('ERROR MSG', message.text());
          errors += 1;
        }
      });
    });

    test.afterEach(async ({ page }) => {
      errors = 0;
    });

    for (const file of fileList) {
      test(`Should be able to render ${file} without error`, async ({
        page
      }) => {
        await page.goto();
        const fullPath = `examples/${file}`;
        await page.notebook.openByPath(fullPath);
        await page.notebook.activate(fullPath);
        await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
        await page.waitForTimeout(1000);

        if (await page.getByRole('button', { name: 'Ok' }).isVisible()) {
          await page.getByRole('button', { name: 'Ok' }).click();
        }

        await page.sidebar.close('left');
        await page.sidebar.close('right');
        await page.waitForTimeout(1000);
        const main = await page.$('#jp-main-split-panel');
        expect(errors).toBe(0);
        if (main) {
          expect(await main.screenshot()).toMatchSnapshot({
            name: `Render-${file}.png`,
            maxDiffPixelRatio: 0.01
          });
        }
      });
    }
  });

  test.describe('File operator test', () => {
    let errors = 0;
    test.beforeEach(async ({ page, request }) => {
      page.setViewportSize({ width: 1920, height: 1080 });
      page.on('console', message => {
        if (message.type() === 'error') {
          console.log('ERROR MSG', message.text());
          errors += 1;
        }
      });

      const content = galata.newContentsHelper(request);
      await content.deleteDirectory('/examples');
      await content.uploadDirectory(
        path.resolve(__dirname, '../../examples'),
        '/examples'
      );
    });

    test.afterEach(async ({ page }) => {
      errors = 0;
    });

    test(`Should be able to add object to scene`, async ({ page }) => {
      await page.goto();

      const fileName = 'test.jcad';
      await page.getByTitle('Create a new JCAD Editor').first().click();
      await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

      await page.waitForTimeout(1000);
      if (await page.getByRole('button', { name: 'Ok' }).isVisible()) {
        await page.getByRole('button', { name: 'Ok' }).click();
      }

      await page.getByTitle('New Box').click();
      await page.locator('input[id^="root_Name"][label="Name"]').fill('Foo');
      await page
        .locator('div.jp-Dialog-buttonLabel', {
          hasText: 'Submit'
        })
        .click();

      await page.sidebar.close('left');
      await page.sidebar.close('right');

      await page.waitForTimeout(1000);
      expect(errors).toBe(0);
      const main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `Operator-Add-${fileName}.png`,
          maxDiffPixelRatio: 0.01
        });
      }
    });

    test(`Should be able to remove object`, async ({ page }) => {
      await page.goto();

      const fileName = 'test.jcad';
      const fullPath = `examples/${fileName}`;
      await page.notebook.openByPath(fullPath);
      await page.notebook.activate(fullPath);
      await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByText('box2')
        .click();
      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByRole('button')
        .nth(1)
        .click();

      if (await page.getByRole('button', { name: 'Ok' }).isVisible()) {
        await page.getByRole('button', { name: 'Ok' }).click();
      }

      await page.sidebar.close('left');
      await page.sidebar.close('right');

      await page.waitForTimeout(1000);
      expect(errors).toBe(0);
      const main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `Operator-Remove-${fileName}.png`,
          maxDiffPixelRatio: 0.01
        });
      }
    });

    test(`Should be able to edit object`, async ({ page }) => {
      await page.goto();

      const fileName = 'test.jcad';
      const fullPath = `examples/${fileName}`;
      await page.notebook.openByPath(fullPath);
      await page.notebook.activate(fullPath);
      await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByText('box2')
        .click();
      await page.locator('input#root_Height').click();
      await page.locator('input#root_Height').fill('32');
      await page.getByRole('button', { name: 'Submit' }).click();

      // Deselect object for the screenshot
      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByText('Shape')
        .click();

      // Hide side bars for the screenshot
      await page.sidebar.close('left');
      await page.sidebar.close('right');

      await page.waitForTimeout(1000);
      expect(errors).toBe(0);
      const main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `Operator-Edit-${fileName}.png`,
          maxDiffPixelRatio: 0.01
        });
      }
    });

    test(`Should be able to do multi selection`, async ({ page }) => {
      await page.goto();

      const fileName = 'test.jcad';
      const fullPath = `examples/${fileName}`;
      await page.notebook.openByPath(fullPath);
      await page.notebook.activate(fullPath);
      await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
      await page.sidebar.close('right');
      // Create a cone
      await page.getByTitle('New Cone').click();
      await page.locator('input#root_Radius1').click();
      await page.locator('input#root_Radius1').fill('15');
      await page.locator('input#root_Radius2').click();
      await page.locator('input#root_Radius2').fill('5');
      await page.locator('input#root_Height').click();
      await page.locator('input#root_Height').fill('20');
      await actAndWaitForRender(page, () =>
        page
          .locator('div.jp-Dialog-buttonLabel', {
            hasText: 'Submit'
          })
          .click()
      );
      await expect
        .poll(async () => (await getObject(page, 'Cone 2'))?.parameters?.Height)
        .toBe(20);

      // Select cone
      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByText('Cone 1')
        .click();
      await expect.poll(() => getSelection(page)).toEqual(['Cone 1']);

      // Select other shape with the platform multi-selection modifier pressed
      const modifier = await page.evaluate(() =>
        /Mac/.test(navigator.platform) ? 'Meta' : 'Control'
      );
      await page.keyboard.down(modifier);
      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByText('box2')
        .click();
      await page.keyboard.up(modifier);
      await expect.poll(() => getSelection(page)).toEqual(['Cone 1', 'box2']);
      await expect(
        page.locator('.jpcad-control-panel-tree.selected')
      ).toHaveCount(2);
      await waitForAnimationFrames(page);

      let main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `MultiSelect-${fileName}.png`,
          maxDiffPixelRatio: 0.01
        });
      }

      // Apply a cut operator from the selection
      await page.getByTitle('Cut').click();
      await actAndWaitForRender(page, () =>
        page
          .locator('.jp-Dialog-body')
          .locator('div.jp-Dialog-buttonLabel', {
            hasText: 'Submit'
          })
          .click()
      );
      await expect
        .poll(async () => Boolean(await getObject(page, 'Cut 1')))
        .toBe(true);
      await expect.poll(() => getSelection(page)).toEqual(['Cut 1']);
      await waitForAnimationFrames(page);

      main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `MultiSelect-Cut-${fileName}.png`,
          maxDiffPixelRatio: 0.01
        });
      }
    });

    test(`Test exploded view`, async ({ page }) => {
      await page.goto();

      const fileName = 'test.jcad';
      const fullPath = `examples/${fileName}`;
      await page.notebook.openByPath(fullPath);
      await page.notebook.activate(fullPath);
      await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });
      await page.sidebar.close('right');
      // Apply Exploded view
      await page.getByTitle('Exploded View').click();
      await page.getByRole('slider').fill('3.5');

      let main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `Exploded-${fileName}.png`
        });
      }
    });
  });

  test.describe('JCAD creation test', () => {
    test.describe('Extension activation test', () => {
      test('should create a CAD File', async ({ page, request }) => {
        await page.goto();
        await page.getByText('CAD File').click();

        await page.getByTitle('New Box').getByRole('button').click();
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.waitForTimeout(1000);
        await page.locator('#tab-key-1-6').click();

        await page.waitForTimeout(1000);
        const main = await page.locator('#jp-main-dock-panel');

        if (main) {
          expect(await main.screenshot()).toMatchSnapshot({
            name: `JCAD-New.png`
          });
        }
        await page.sidebar.open('left');
        await page.waitForTimeout(500);
        await page.locator('input#root_Height').fill('0.5');
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.waitForTimeout(500);
        await page.locator('input#root_Width').fill('1.5');
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.waitForTimeout(500);
        await page.locator('input#root_Height').fill('2');
        await page.getByRole('button', { name: 'Submit' }).click();
        await page.sidebar.close('left');
        await page.waitForTimeout(500);
        if (main) {
          expect(await main.screenshot()).toMatchSnapshot({
            name: `JCAD-Modified.png`
          });
        }

        await page.getByTitle('Undo').getByRole('button').click();
        await page.getByTitle('Undo').getByRole('button').click();
        await page.getByTitle('Undo').getByRole('button').click();
        await page.waitForTimeout(1000);
        if (main) {
          expect(await main.screenshot()).toMatchSnapshot({
            name: `JCAD-Undo.png`
          });
        }
        await page.getByTitle('Redo').getByRole('button').click();
        await page.getByTitle('Redo').getByRole('button').click();
        await page.getByTitle('Redo').getByRole('button').click();
        await page.waitForTimeout(1000);
        if (main) {
          expect(await main.screenshot()).toMatchSnapshot({
            name: `JCAD-Redo.png`
          });
        }
      });
    });
  });

  test.describe('Console activation test', () => {
    test('should open console', async ({ page }) => {
      await page.goto();
      await page.sidebar.close('right');
      await page.sidebar.close('left');
      await page.getByText('CAD File').click();
      await page.waitForFunction(() =>
        window.jupyterapp.commands.isEnabled('jupytercad:toggleConsole')
      );
      await page.evaluate(() =>
        window.jupyterapp.commands.execute('jupytercad:toggleConsole')
      );
      await page.getByRole('button', { name: 'Remove console' });
      await page.getByRole('textbox').nth(1).click();
      await page.getByRole('textbox').nth(1).fill('doc.add_box()');
      await page.waitForTimeout(1000);
      await page.keyboard.press('Shift+Enter');
      await page.waitForTimeout(1000);
      const main = await page.locator('#jp-main-dock-panel');

      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `JCAD-Console.png`
        });
      }
    });
  });

  test.describe('Suggestion Panel test', () => {
    test.beforeEach(async ({ request }) => {
      const content = galata.newContentsHelper(request);
      await content.deleteDirectory('/examples');
      await content.uploadDirectory(
        path.resolve(__dirname, '../../examples'),
        '/examples'
      );
    });

    const createAndEditSuggestion = async (page: Page): Promise<void> => {
      await page.goto();

      const fullPath = 'examples/test.jcad';
      await page.notebook.openByPath(fullPath);
      await page.notebook.activate(fullPath);
      await page.locator('div.jpcad-Spinner').waitFor({ state: 'hidden' });

      // Activate Right Panel
      await page
        .locator('.lm-TabBar-tab[data-id="jupytercad::rightControlPanel"]')
        .click();
      await page.getByTitle('Create new fork').click();
      await page.locator('div.jp-Dialog-buttonLabel[aria-label="Ok"]').click();

      const suggestion = page.locator('.jcad-suggestion-tree-node-label', {
        hasText: 'New suggestion'
      });
      await expect(suggestion).toBeVisible();
      await expect.poll(() => isSplitScreenEnabled(page)).toBe(true);

      // Select cone
      await page
        .locator('[data-test-id="react-tree-root"]')
        .getByText('Cone 1')
        .click();
      await expect.poll(() => getSelection(page)).toEqual(['Cone 1']);

      await page.locator('input#root_Height').click();
      await page.locator('input#root_Height').fill('20');
      await actAndWaitForRender(page, () =>
        page
          .locator('div.jp-Dialog-buttonLabel', {
            hasText: 'Submit'
          })
          .click()
      );
      await expect
        .poll(async () => (await getObject(page, 'Cone 1'))?.parameters?.Height)
        .toBe(20);
    };

    test(`Test Delete Suggestion`, async ({ page }) => {
      await createAndEditSuggestion(page);

      await page.getByTitle('Delete suggestion').click();
      await page.locator('div.jp-Dialog-buttonLabel[aria-label="Ok"]').click();

      const suggestion = page.locator('.jcad-suggestion-tree-node-label', {
        hasText: 'New suggestion'
      });
      await expect(suggestion).toHaveCount(0);
      await expect.poll(() => isSplitScreenEnabled(page)).toBe(false);
      await expect
        .poll(async () => (await getObject(page, 'Cone 1'))?.parameters?.Height)
        .toBe(5);
      await expect.poll(() => getSelection(page)).toEqual([]);
      await expect(page.locator('input#root_Height')).toHaveCount(0);
      await waitForAnimationFrames(page);

      const main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `JCAD-Delete-Suggestion.png`,
          maxDiffPixelRatio: 0.01
        });
      }
    });

    test(`Test Accept Suggestion`, async ({ page }) => {
      await createAndEditSuggestion(page);

      await page.getByTitle('Accept suggestion').click();
      await page.locator('div.jp-Dialog-buttonLabel[aria-label="Ok"]').click();

      const suggestion = page.locator('.jcad-suggestion-tree-node-label', {
        hasText: 'New suggestion'
      });
      await expect(suggestion).toHaveCount(0);
      await expect.poll(() => isSplitScreenEnabled(page)).toBe(false);
      await expect
        .poll(async () => (await getObject(page, 'Cone 1'))?.parameters?.Height)
        .toBe(20);
      await expect.poll(() => getSelection(page)).toEqual(['Cone 1']);
      await expect(page.locator('input#root_Height')).toHaveValue('20');
      await waitForAnimationFrames(page);

      const main = await page.$('#jp-main-split-panel');
      if (main) {
        expect(await main.screenshot()).toMatchSnapshot({
          name: `JCAD-Accept-Suggestion.png`,
          maxDiffPixelRatio: 0.01
        });
      }
    });
  });
});
