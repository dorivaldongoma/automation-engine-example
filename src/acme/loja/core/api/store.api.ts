import { expect } from '@dorivaldongoma/automation-engine/base-fixtures';
import type { APIRequestContext } from '@playwright/test';

export class StoreApi {
  private readonly api: APIRequestContext;

  constructor(param: { api: APIRequestContext }) {
    this.api = param.api;
  }

  async expectCurrentUser(param: { email: string }) {
    const response = await this.api.get('users/me');
    expect(response.status()).toBe(200);
    expect((await response.json()).email).toBe(param.email);
  }

  async expectProductsPage(param: { page: number }) {
    const response = await this.api.get(`products?page=${param.page}`);
    expect(response.status()).toBe(200);
    expect((await response.json()).current_page).toBe(param.page);
  }
}
