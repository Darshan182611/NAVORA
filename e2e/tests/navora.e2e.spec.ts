import { expect, Page, test } from '@playwright/test';

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Work Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('button', { name: /Logout/i })).toBeVisible();
}

async function logout(page: Page) {
  await page.getByRole('button', { name: /Logout/i }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test.describe('NAVORA Stage D & Landing Page End-to-End Verification', () => {
  test('Public Landing Page: loads at /, Open Console navigates to /login, mobile nav & reduced-motion work without overflow', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Navigate by Intent.', exact: true })).toBeVisible();
    await expect(page.getByText(/PROTECTED BRANCH \(CONDITIONAL\)/i)).toBeVisible();
    await expect(page.getByText(/SIMULATED DEMO DATA/i)).toBeVisible();

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeVisible();
    await page.getByRole('link', { name: /Open Console/i }).last().click();

    await expect(page).toHaveURL(/\/login$/);
    expect(pageErrors).toEqual([]);
  });

  test('Scenario A & B: Viewer runs Product Comparison, Payment Investigation, and is blocked from Protected Retry', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await login(page, 'viewer@navora.dev', 'NavoraViewer#2026');
    await expect(page.getByText('VIEWER', { exact: true })).toBeVisible();

    // Scenario A: Product Comparison
    const promptInput = page.getByLabel('Natural language intent command');
    await promptInput.fill(
      'Compare three smartphones under ₹30,000 based on price, battery and camera.',
    );
    await page.getByRole('button', { name: /Plan Workflow/i }).click();

    await expect(page).toHaveURL(/\/intent$/);
    await expect(page.getByText('PRODUCT_COMPARISON')).toBeVisible();
    await expect(page.getByText('products:compare')).toBeVisible();

    await page.getByRole('button', { name: /Confirm & Execute Workflow/i }).click();
    await expect(page.getByText('COMPLETED')).toBeVisible();
    await expect(page.getByText('Verified in DB')).toBeVisible();

    await page.getByRole('link', { name: /View Product Comparison/i }).click();
    await expect(page).toHaveURL(/\/products\?workflowId=/);
    await expect(page.getByText('Specification Matrix')).toBeVisible();
    await expect(page.getByText('Best Price')).toBeVisible();

    // Scenario B: Payment Investigation
    await page.getByRole('link', { name: 'Payment Investigation' }).click();
    await expect(page).toHaveURL(/\/payments$/);
    await page
      .getByRole('button', {
        name: 'Find failed payments from today and show the three most common reasons.',
      })
      .click();
    await page.getByRole('button', { name: /Run Investigation/i }).click();

    await expect(page.getByText('GATEWAY_TIMEOUT')).toBeVisible();
    await expect(page.getByText('INSUFFICIENT_FUNDS')).toBeVisible();
    await expect(page.getByText('BANK_SERVER_ERROR')).toBeVisible();

    // Viewer blocked from protected retry at backend
    await page.getByRole('link', { name: 'Intent Processing' }).click();
    await page.getByLabel('Natural language intent prompt').fill('Retry transaction TXN-1042.');
    await page.getByRole('button', { name: /Interpret Intent/i }).click();
    await expect(page.getByText('payments:retry:request')).toBeVisible();
    await page.getByRole('button', { name: /Submit for Admin Approval/i }).click();
    await expect(page.getByText(/PERMISSION_DENIED/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Scenario C: Support requests TXN-1042 retry -> Admin1 approves -> COMPLETED + SUCCESS', async ({
    page,
  }) => {
    await login(page, 'support@navora.dev', 'NavoraSupport#2026');
    await page.getByLabel('Natural language intent command').fill('Retry transaction TXN-1042.');
    await page.getByRole('button', { name: /Plan Workflow/i }).click();

    await expect(page.getByText('Approval Required')).toBeVisible();
    await page.getByRole('button', { name: /Submit for Admin Approval/i }).click();
    await expect(page.getByText('AWAITING_APPROVAL')).toBeVisible();

    await logout(page);

    await login(page, 'admin1@navora.dev', 'NavoraAdmin1#2026');
    await page.getByRole('link', { name: 'Approval Center', exact: true }).click();
    await expect(page.getByText('TXN-1042').first()).toBeVisible();

    await page.getByLabel('Approval or rejection comment').first().fill('Approved in E2E');
    await page.getByRole('button', { name: /Approve & Execute/i }).first().click();

    await expect(page.getByText('Recent Approval Decisions')).toBeVisible();
    await expect(page.getByText('APPROVED').first()).toBeVisible();
    await expect(page.getByText('COMPLETED').first()).toBeVisible();
    await expect(page.getByText('SUCCESS').first()).toBeVisible();
  });

  test('Scenario D & E: Two-Person Rule self-approval block, Rejection -> NOT_EXECUTED, and TXN-1044 FAILED payment outcome', async ({
    page,
  }) => {
    // Admin1 requests retry for TXN-1046
    await login(page, 'admin1@navora.dev', 'NavoraAdmin1#2026');
    await page.getByLabel('Natural language intent command').fill('Retry transaction TXN-1046.');
    await page.getByRole('button', { name: /Plan Workflow/i }).click();
    await page.getByRole('button', { name: /Submit for Admin Approval/i }).click();
    await expect(page.getByText('AWAITING_APPROVAL')).toBeVisible();

    // Admin1 sees Two-Person Rule block on their own request
    await page.getByRole('link', { name: 'Approval Center', exact: true }).click();
    await expect(page.getByText(/Self-approval blocked by Two-Person Rule/i).first()).toBeVisible();
    await logout(page);

    // Admin2 rejects TXN-1046 -> Payment Outcome: NOT_EXECUTED
    await login(page, 'admin2@navora.dev', 'NavoraAdmin2#2026');
    await page.getByRole('link', { name: 'Approval Center', exact: true }).click();
    await page.getByLabel('Approval or rejection comment').first().fill('Declined in E2E');
    await page.getByRole('button', { name: /Reject/i }).first().click();

    await expect(page.getByText('REJECTED').first()).toBeVisible();
    await expect(page.getByText('NOT_EXECUTED').first()).toBeVisible();
    await logout(page);

    // Scenario E: Support requests TXN-1044 (simulated FAILED), Admin2 approves -> Workflow COMPLETED + Payment FAILED
    await login(page, 'support@navora.dev', 'NavoraSupport#2026');
    await page.getByLabel('Natural language intent command').fill('Retry transaction TXN-1044.');
    await page.getByRole('button', { name: /Plan Workflow/i }).click();
    await page.getByRole('button', { name: /Submit for Admin Approval/i }).click();
    await expect(page.getByText('AWAITING_APPROVAL')).toBeVisible();
    await logout(page);

    await login(page, 'admin2@navora.dev', 'NavoraAdmin2#2026');
    await page.getByRole('link', { name: 'Approval Center', exact: true }).click();
    await page.getByRole('button', { name: /Approve & Execute/i }).first().click();

    await expect(page.getByText('COMPLETED').first()).toBeVisible();
    await expect(page.getByText('FAILED').first()).toBeVisible();

    // Scenario F: History & honest Audit unavailable state
    await page.getByRole('link', { name: 'Workflow & Audit History' }).click();
    await expect(page.getByText('Workflow Execution Timeline')).toBeVisible();
    await expect(page.getByText('Audit Log Query Endpoint Unavailable')).toBeVisible();
    await expect(page.getByRole('button', { name: /Reconcile \/ Resume/i })).toHaveCount(0);
  });

  test('Responsive viewports (1440px, 1920px, 768px, 375px): no horizontal overflow and mobile nav works', async ({
    page,
  }) => {
    await login(page, 'admin1@navora.dev', 'NavoraAdmin1#2026');

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
      { width: 768, height: 1024 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    // At 375px mobile width, open and close mobile navigation drawer
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeVisible();
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
  });
});
