import type { Page } from '@playwright/test';

export class LoginPage {
  private readonly page: Page;

  constructor(param: { page: Page }) {
    this.page = param.page;
  }

  /** O motor já abriu a baseURL antes de chamar a estratégia de autenticação. */
  async login(param: { user: string; password: string }) {
    await this.page.locator('[data-test="nav-sign-in"]').click();
    await this.page.locator('[data-test="email"]').fill(param.user);
    await this.page.locator('[data-test="password"]').fill(param.password);
    await this.page.locator('[data-test="login-submit"]').click();
    await this.page.locator('[data-test="nav-menu"]').waitFor();
  }
}
