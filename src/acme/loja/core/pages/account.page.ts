import { expect } from '@dorivaldongoma/automation-engine/base-fixtures';
import type { Page } from '@playwright/test';

export class AccountPage {
  private readonly page: Page;

  constructor(param: { page: Page }) {
    this.page = param.page;
  }

  async openCustomerArea() {
    await this.page.goto('/account');
  }

  async openAdminArea() {
    await this.page.goto('/admin/dashboard');
  }

  async expectTitle(param: { title: string }) {
    await expect(this.page.locator('[data-test="page-title"]')).toHaveText(param.title);
  }
}
