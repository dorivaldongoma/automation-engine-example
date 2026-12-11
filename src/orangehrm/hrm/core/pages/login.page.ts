import { expect, type Locator, type Page } from '@playwright/test';

export class LoginPage {
  private readonly page: Page;
  private readonly username: Locator;
  private readonly password: Locator;
  private readonly submit: Locator;
  private readonly alert: Locator;

  constructor(param: { page: Page }) {
    this.page = param.page;
    this.username = param.page.getByPlaceholder('Username');
    this.password = param.page.getByPlaceholder('Password');
    this.submit = param.page.getByRole('button', { name: 'Login' });
    this.alert = param.page.getByRole('alert');
  }

  /** O motor já abriu a baseURL (HRM_URL), que sem sessão redirecciona para o login. */
  async login(param: { user: string; password: string }) {
    await this.username.fill(param.user);
    await this.password.fill(param.password);
    await this.submit.click();
  }

  async expectDashboard() {
    await this.page.waitForURL(/\/dashboard\/index/);
  }

  async expectError(param: { message: string }) {
    await expect(this.alert).toContainText(param.message);
  }

  /** Com sessão activa, a baseURL leva ao painel; sem ela, ao login. */
  async isSignedIn(): Promise<boolean> {
    await this.page.waitForURL(/\/(dashboard\/index|auth\/login)/);
    return this.page.url().includes('/dashboard/index');
  }
}
