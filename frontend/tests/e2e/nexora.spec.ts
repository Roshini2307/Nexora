import { expect, test } from '@playwright/test';

const SCRATCH_DIR =
  'C:\\Users\\ROSHINI\\.gemini\\antigravity\\brain\\fe2ae5ef-f677-4347-975a-eae2326c439f\\scratch';

test.describe('Nexora Exhaustive Frontend QA & End-to-End Workflows', () => {
  test('1. Auth screens: validation errors, two-portal enforcement, forgot/reset password, and register page', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');

    await expect(page.getByRole('tab', { name: 'Admin Login' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Employee Login' })).toBeVisible();

    // Invalid credentials show error alert
    await page.getByLabel('Work Email').fill('admin@nexora.local');
    await page.getByLabel('Password').fill('WrongPass123!');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page.getByText(/Invalid email or password/i)).toBeVisible();

    // Employee rejected on Admin Portal
    await page.getByLabel('Work Email').fill('elena@nexora.local');
    await page.getByLabel('Password').fill('NexoraUser!2026');
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page.getByText(/Employee accounts must sign in through Employee Login/i)).toBeVisible();

    // Manager rejected on Employee Portal
    await page.getByRole('tab', { name: 'Employee Login' }).click();
    await page.getByLabel('Work Email').fill('manager@nexora.local');
    await page.getByLabel('Password').fill('NexoraManager!2026');
    await page.getByRole('button', { name: /Sign In as Employee/i }).click();
    await expect(page.getByText(/must sign in through Admin Login/i)).toBeVisible();

    // Forgot & Reset password pages render cleanly
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await expect(page.getByText('Reset your password')).toBeVisible();

    await page.goto('/reset-password');
    await expect(page.getByText('Set a new password')).toBeVisible();

    await page.goto('/register');
    await expect(page.getByText('Create Your Workspace')).toBeVisible();
  });

  test('2. Full Project E2E workflow: Create Project -> Milestone -> Member -> Project Task -> Employee Daily Update -> Manager Review -> Dashboard & Reports CSV', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const stamp = Date.now();
    const projectName = `QA Flow Project ${stamp}`;
    const taskTitle = `QA Flow Project Task ${stamp}`;

    // Sign in as Project Manager via Admin Login
    await page.goto('/login');
    await page.getByRole('button', { name: 'Project Manager' }).click();
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Verify Admin sidebar has NO My Tasks and single Settings
    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(nav.getByRole('link', { name: 'My Tasks' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Settings' })).toHaveCount(1);

    // Create Project via UI modal
    await nav.getByRole('link', { name: 'Projects' }).click();
    await expect(page).toHaveURL(/\/projects/);
    await page.getByRole('button', { name: /New Project/i }).click();
    await page.getByPlaceholder('e.g. Q1 Platform Reliability').fill(projectName);
    await page.getByPlaceholder('Goals, scope, and delivery expectations...').fill('QA verified E2E project');
    await page.getByRole('button', { name: 'Create Project' }).click();
    await expect(page.getByRole('heading', { name: projectName })).toBeVisible();

    // Open created project -> add Milestone & Project Task assigned to Elena
    await page.getByRole('heading', { name: projectName }).click();
    await expect(page).toHaveURL(/\/projects\/[a-f0-9-]+/);

    await page.getByRole('button', { name: /Add Milestone/i }).click();
    await page.getByPlaceholder('e.g. Beta Rollout').fill('QA Milestone 1');
    await page.getByRole('button', { name: 'Create Milestone' }).click();
    await expect(page.getByText('QA Milestone 1')).toBeVisible();

    await page.getByRole('button', { name: /New Project Task/i }).click();
    await page.getByPlaceholder('e.g. Implement telemetry rate limiter').fill(taskTitle);
    const modal = page.getByRole('dialog');
    await modal.locator('select').nth(1).selectOption({ label: 'QA Milestone 1' });
    await modal.locator('select').nth(2).selectOption({ label: 'Elena Rostova (EMPLOYEE)' });
    await modal.getByRole('button', { name: 'Create Task' }).click();

    // Verify Project Board, List, Calendar, Members tabs render
    await page.getByRole('button', { name: 'Board', exact: true }).click();
    await expect(page.getByRole('link', { name: taskTitle })).toBeVisible();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.getByRole('link', { name: taskTitle })).toBeVisible();
    await page.getByRole('button', { name: 'Calendar', exact: true }).click();
    await page.getByRole('button', { name: 'Members', exact: true }).click();
    await expect(page.getByText('Project Members')).toBeVisible();

    // Logout Manager
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);

    // Employee Login -> My Tasks -> Open Task -> Submit Daily Update + Subtask + Comment
    await page.getByRole('tab', { name: 'Employee Login' }).click();
    await page.getByRole('button', { name: /Employee \(Elena Rostova\)/i }).click();
    await page.getByRole('button', { name: /Sign In as Employee/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(nav.getByRole('link', { name: 'My Tasks' })).toBeVisible();

    await nav.getByRole('link', { name: 'My Tasks' }).click();
    await expect(page.getByText(taskTitle)).toBeVisible();
    await page.getByText(taskTitle).click();
    await expect(page).toHaveURL(/\/tasks\/[a-f0-9-]+/);

    // Add Subtask
    await page.getByPlaceholder('Add a subtask...').fill('QA Verification Subtask');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText('QA Verification Subtask')).toBeVisible();

    // Submit Daily Update
    await page.getByPlaceholder('What was completed in this update...').fill('Implemented QA verified module');
    await page.getByPlaceholder('What remains before completion...').fill('Awaiting manager acknowledgement');
    await page.getByRole('button', { name: 'Submit Daily Update' }).click();
    await expect(page.getByText('Implemented QA verified module')).toBeVisible();

    // Post Comment
    await page.getByPlaceholder(/Write a comment/i).fill('@devon Ready for QA review.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('@devon Ready for QA review.')).toBeVisible();

    // Reload to verify persistence
    await page.reload();
    await expect(page.getByText('Implemented QA verified module')).toBeVisible();

    // Logout Employee -> Manager acknowledges update
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole('button', { name: 'Project Manager' }).click();
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Open Notifications & click into task -> Acknowledge update
    await nav.getByRole('link', { name: 'Notifications' }).click();
    await expect(page).toHaveURL(/\/notifications/);
    await page.getByRole('button', { name: 'View Record' }).first().click();
    await expect(page).toHaveURL(/\/tasks\//);

    const ackBtn = page.getByRole('button', { name: 'Acknowledge' }).first();
    if (await ackBtn.isVisible()) {
      await ackBtn.click();
      await page.getByPlaceholder(/Optional feedback/i).fill('QA verified and approved.');
      await page.getByRole('button', { name: 'Submit Review' }).click();
      await expect(page.getByText('QA verified and approved.')).toBeVisible();
    }

    // Verify Reports & CSV Download
    await nav.getByRole('link', { name: 'Reports' }).click();
    await expect(page).toHaveURL(/\/reports/);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export CSV/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('nexora-report.csv');
  });

  test('3. Independent Task E2E workflow + All pages & responsive tablet/mobile checks', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const stamp = Date.now();
    const indTitle = `QA Standalone Task ${stamp}`;

    // Org Admin login
    await page.goto('/login');
    await page.getByRole('button', { name: 'Org Admin' }).click();
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });

    // Create Independent Task
    await nav.getByRole('link', { name: 'Independent Tasks' }).click();
    await expect(page).toHaveURL(/\/independent-tasks/);
    await page.getByRole('button', { name: /New Independent Task/i }).click();
    await page.getByPlaceholder('e.g. Implement telemetry rate limiter').fill(indTitle);
    const modal = page.getByRole('dialog');
    await modal.locator('select').nth(0).selectOption({ label: 'Elena Rostova (EMPLOYEE)' });
    await modal.getByRole('button', { name: 'Create Task' }).click();
    await expect(page.getByRole('link', { name: indTitle })).toBeVisible();

    // Toggle Board view on Independent Tasks
    await page.getByRole('button', { name: 'Board', exact: true }).click();
    await expect(page.getByRole('link', { name: indTitle })).toBeVisible();

    // Open Independent Task Detail & mark Done
    await page.getByRole('link', { name: indTitle }).click();
    await expect(page).toHaveURL(/\/tasks\/[a-f0-9-]+/);
    await page.getByLabel('Task status').selectOption('DONE');
    await page.reload();
    await expect(page.getByText('100% complete')).toBeVisible();

    // Visit remaining workspace pages: Team, Calendar, Settings, Profile, Topbar search
    await nav.getByRole('link', { name: 'Team' }).click();
    await expect(page).toHaveURL(/\/team/);
    await expect(page.getByText('Aria Vance')).toBeVisible();

    await nav.getByRole('link', { name: 'Calendar' }).click();
    await expect(page).toHaveURL(/\/calendar/);
    await page.getByRole('button', { name: 'Week', exact: true }).click();
    await page.getByRole('button', { name: 'Month', exact: true }).click();

    await nav.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.getByText('Workspace Preferences')).toBeVisible();

    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('link', { name: 'My Profile' }).click();
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByText('My Account Details')).toBeVisible();

    // Topbar search navigates to /projects?search=... and filters
    await page.getByLabel('Search workspace').fill('Aurora');
    await page.getByLabel('Search workspace').press('Enter');
    await expect(page).toHaveURL(/\/projects\?search=Aurora/);
    await expect(page.getByText('Aurora Telemetry Portal')).toBeVisible();

    // Tablet & Mobile responsive checks (no horizontal overflow + mobile drawer works)
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/dashboard');
    await expect(page.getByText('Organization Admin Command Center')).toBeVisible();
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(tabletOverflow).toBe(false);
    await page.screenshot({ path: `${SCRATCH_DIR}\\qa-tablet-dashboard.png` });

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);

    // Mobile drawer open/close
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeVisible();
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
  });

  test('4. AI Monitoring Agent UI: Admin generates reports, inspects history & schedule settings; Employee denied', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Org Admin' }).click();
    await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(nav.getByRole('link', { name: 'AI Monitoring' })).toBeVisible();
    await nav.getByRole('link', { name: 'AI Monitoring' }).click();
    await expect(page).toHaveURL(/\/ai-monitoring/);

    await expect(page.getByRole('heading', { name: 'AI Monitoring Agent' })).toBeVisible();
    await expect(page.getByText('Last Monitoring Run')).toBeVisible();
    await expect(page.getByText('Next Scheduled Report')).toBeVisible();
    await expect(page.getByText('Completed Tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('Pending Tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('Overdue Tasks', { exact: true })).toBeVisible();
    await expect(page.getByText('Blocked Tasks', { exact: true })).toBeVisible();

    // Generate a Daily report manually via UI
    await page.getByLabel('Report type to generate').selectOption('DAILY');
    await page.getByRole('button', { name: /Generate Report/i }).click();
    await expect(page.getByText('Executive Summary')).toBeVisible();

    // Verify Schedule Settings modal opens & saves
    await page.getByRole('button', { name: /Schedule Settings/i }).click();
    await expect(page.getByText('AI Monitoring Schedule Settings')).toBeVisible();
    await page.getByRole('button', { name: 'Save Schedule' }).click();
    await expect(page.getByText('Monitoring schedule saved')).toBeVisible();

    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCRATCH_DIR}\\qa-ai-monitoring.png` });

    // Logout & verify Employee does not see AI Monitoring sidebar item and gets Access Restricted
    await page.getByRole('button', { name: 'Open account menu' }).click();
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole('tab', { name: 'Employee Login' }).click();
    await page.getByRole('button', { name: /Employee \(Elena Rostova\)/i }).click();
    await page.getByRole('button', { name: /Sign In as Employee/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await expect(nav.getByRole('link', { name: 'AI Monitoring' })).toHaveCount(0);
    await page.goto('/ai-monitoring');
    await expect(page.getByText('Access Restricted')).toBeVisible();
  });
});
