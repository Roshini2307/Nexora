import { expect, test } from '@playwright/test';

const SCRATCH_DIR =
  'C:\\Users\\ROSHINI\\.gemini\\antigravity\\brain\\fe2ae5ef-f677-4347-975a-eae2326c439f\\scratch';

test.describe('Nexora Refined UI, Two-Portal Auth & Navigation (E2E)', () => {
  test('Admin Portal login (Org Admin & Project Manager), unified dashboard, no My Tasks, no duplicate Settings, and mobile check', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');

    // Only two login experiences exist
    await expect(page.getByRole('tab', { name: 'Admin Login' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Employee Login' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Manager Login/i })).toHaveCount(0);

    await page.screenshot({ path: `${SCRATCH_DIR}\\qa-flow-login.png` });

    // Sign in as Project Manager through Admin Login
    await page.getByRole('button', { name: 'Project Manager' }).click();
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Management & Delivery Overview')).toBeVisible();
    await expect(page.getByText('Active Projects', { exact: true })).toBeVisible();
    await expect(page.getByText('Total Tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('Completed Tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('Overdue Tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('Employee Workload & Team Performance')).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });

    // Admin sidebar must NOT contain My Tasks, and Settings must appear once
    await expect(nav.getByRole('link', { name: 'My Tasks' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Settings' })).toHaveCount(1);

    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCRATCH_DIR}\\qa-flow-admin-dashboard.png` });

    // Direct navigation to /my-tasks redirects Admin side to /dashboard
    await page.goto('/my-tasks');
    await expect(page).toHaveURL(/\/dashboard/);

    // Profile dropdown must contain My Profile and Logout, NOT duplicate Settings
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await expect(page.getByRole('link', { name: 'My Profile' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Workspace Settings/i })).toHaveCount(0);

    // Navigate to My Profile from dropdown
    await page.getByRole('link', { name: 'My Profile' }).click();
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByText('My Account Details')).toBeVisible();

    // Navigate to Projects & Task Detail
    await nav.getByRole('link', { name: 'Projects' }).click();
    await expect(page).toHaveURL(/\/projects/);
    await expect(page.getByText('Aurora Telemetry Portal')).toBeVisible();
    await page.screenshot({ path: `${SCRATCH_DIR}\\qa-flow-projects.png` });

    // Logout works cleanly
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);

    // Org Admin login & mobile check
    await page.getByRole('button', { name: 'Org Admin' }).click();
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Organization Admin Command Center')).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
    await page.screenshot({ path: `${SCRATCH_DIR}\\qa-flow-mobile.png` });
  });

  test('Employee Portal login retains My Tasks and personal dashboard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');

    await page.getByRole('tab', { name: 'Employee Login' }).click();
    await page.getByRole('button', { name: /Employee \(Elena Rostova\)/i }).click();
    await page.getByRole('button', { name: /Sign In as Employee/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Personal Execution Hub')).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(nav.getByRole('link', { name: 'My Tasks' })).toBeVisible();
    await nav.getByRole('link', { name: 'My Tasks' }).click();
    await expect(page).toHaveURL(/\/my-tasks/);
    await expect(
      page.getByText('Build responsive Kanban board with drag-and-drop'),
    ).toBeVisible();
  });
});
