import { expect, type Locator, type Page } from '@playwright/test';

/** Menu lateral, painel e lista de empregados (PIM). */
export class PimPage {
  private readonly page: Page;
  private readonly breadcrumb: Locator;
  private readonly search: Locator;
  private readonly recordsFound: Locator;
  private readonly rows: Locator;

  constructor(param: { page: Page }) {
    this.page = param.page;
    this.breadcrumb = param.page.locator('.oxd-topbar-header-breadcrumb');
    this.search = param.page.getByRole('button', { name: 'Search' });
    this.recordsFound = param.page.getByText(/Records? Found/);
    this.rows = param.page.locator('.oxd-table-body .oxd-table-row');
  }

  async expectModule(param: { name: string }) {
    await expect(this.breadcrumb).toContainText(param.name);
  }

  async openModule(param: { name: string }) {
    await this.page.getByRole('link', { name: param.name, exact: true }).click();
  }

  async searchEmployees() {
    await this.search.click();
  }

  async expectEmployees() {
    await expect(this.recordsFound).toBeVisible();
    await expect(this.rows.first()).toBeVisible();
  }
}
