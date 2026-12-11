import { expect, type Locator, type Page } from '@playwright/test';

export type Credentials = { user: string; password: string };

export class LoginPage {
  private readonly username: Locator;
  private readonly password: Locator;
  private readonly submit: Locator;
  private readonly error: Locator;

  constructor(param: { page: Page }) {
    this.username = param.page.getByPlaceholder('Username');
    this.password = param.page.getByPlaceholder('Password');
    this.submit = param.page.getByRole('button', { name: 'Login' });
    this.error = param.page.locator('[data-test="error"]');
  }

  /** O motor já abriu a baseURL (SWAGLABS_URL), que é o ecrã de login. */
  async login(param: Credentials) {
    await this.username.fill(param.user);
    await this.password.fill(param.password);
    await this.submit.click();
  }

  async expectError(param: { message: string }) {
    await expect(this.error).toHaveText(param.message);
  }
}
