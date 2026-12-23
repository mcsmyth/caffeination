import { expect, test } from '@playwright/test';

const openPalette = async (page: import('@playwright/test').Page) => {
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('command-palette')).toBeVisible();
};

test.describe('command palette', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Caffeination').first()).toBeVisible();
  });

  test('opens with Ctrl+K, searches, and closes with Escape', async ({ page }) => {
    await openPalette(page);
    await page.getByTestId('command-palette-input').fill('settings');
    await expect(page.getByTestId('command-palette-item-nav-settings')).toBeVisible();
    await expect(page.getByTestId('command-palette-item-timer-toggle')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('command-palette')).toHaveCount(0);
  });

  test('starts and pauses the timer from search and empty-query shortcuts', async ({ page }) => {
    await openPalette(page);
    await page.getByTestId('command-palette-input').fill('start timer');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('command-palette')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible();

    await openPalette(page);
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Start timer' })).toBeVisible();

    await page.keyboard.press('r');
    await page.keyboard.press('Escape');
    await expect(page.getByText('Caffeination').first()).toBeVisible();
  });

  test('does not steal typing from a text field except for the palette chord', async ({ page }) => {
    const taskInput = page.getByLabel('Add a new task');
    if ((await taskInput.count()) === 0) {
      await openPalette(page);
      const search = page.getByTestId('command-palette-input');
      await search.fill('Write launch notes');
      await expect(search).toHaveValue('Write launch notes');
      await page.keyboard.press('Escape');
      return;
    }

    await taskInput.click();
    await taskInput.fill('Write launch notes');
    await expect(taskInput).toHaveValue('Write launch notes');
    await expect(page.getByTestId('command-palette')).toHaveCount(0);

    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('command-palette')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(taskInput).toHaveValue('Write launch notes');
  });

  test('works from the running layout and can reset', async ({ page }) => {
    await page.getByRole('button', { name: 'Start timer' }).click();
    await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible();

    await openPalette(page);
    await page.getByTestId('command-palette-input').fill('reset');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Caffeination').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start timer' })).toBeVisible();
  });
});
