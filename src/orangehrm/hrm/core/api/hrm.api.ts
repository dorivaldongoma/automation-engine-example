import { expect, type APIRequestContext } from '@playwright/test';

/** API REST do OrangeHRM; a baseURL é HRM_API_HOST (…/api/v2/), por isso os caminhos são relativos. */
export class HrmApi {
  private readonly api: APIRequestContext;

  constructor(param: { api: APIRequestContext }) {
    this.api = param.api;
  }

  async listEmployees(param: { limit: number }) {
    return await this.api.get(`pim/employees?limit=${param.limit}`);
  }

  async expectEmployees(param: {
    response: Awaited<ReturnType<HrmApi['listEmployees']>>;
    limit: number;
  }) {
    expect(param.response.status()).toBe(200);
    const body = (await param.response.json()) as { data: unknown[]; meta: { total: number } };
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data.length).toBeLessThanOrEqual(param.limit);
    expect(body.meta.total).toBeGreaterThanOrEqual(body.data.length);
  }

  async expectSessionRefused(param: { response: Awaited<ReturnType<HrmApi['listEmployees']>> }) {
    expect(param.response.status()).toBe(401);
  }
}
