import { expect, test as base } from '@dorivaldongoma/automation-engine/base-fixtures';
import { readEnvFile, validateEnvVariable } from '@dorivaldongoma/automation-engine/environment';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { StoreApi } from './api/store.api';
import { AccountPage } from './pages/account.page';
import { LoginPage } from './pages/login.page';

/** Lê uma chave do .env do cliente e do ambiente do projecto em execução. */
function readKey(param: { testInfo: TestInfo; key: string }) {
  const context = param.testInfo.project.use.channelContext;
  if (!context) {
    throw new Error('channelContext em falta na configuração.');
  }
  const vars = readEnvFile({ client: context.client, environment: context.environment });
  return validateEnvVariable({ vars, key: param.key });
}

/** Credenciais do perfil: LOJA_<PERFIL>_USER e LOJA_<PERFIL>_PASSWORD. */
function credentials(param: { testInfo: TestInfo; profile: string }) {
  return {
    user: readKey({ testInfo: param.testInfo, key: `LOJA_${param.profile}_USER` }),
    password: readKey({ testInfo: param.testInfo, key: `LOJA_${param.profile}_PASSWORD` }),
  };
}

/**
 * O motor guarda, reutiliza e renova as sessões por perfil, canal e ambiente. O projecto só diz
 * como se autentica, aqui, e que páginas e clientes de API tem.
 */
export const test = base.extend<{ accountPage: AccountPage; storeApi: StoreApi }>({
  authenticateUiStrategy: async ({ profile }, use, testInfo) => {
    await use(async (page: Page) => {
      await new LoginPage({ page }).login(credentials({ testInfo, profile }));
    });
  },

  authenticateApiStrategy: async ({ profile }, use, testInfo) => {
    await use(async (authContext: APIRequestContext) => {
      const { user, password } = credentials({ testInfo, profile });
      const host = readKey({ testInfo, key: 'LOJA_API_HOST' });
      const response = await authContext.post(`${host}/users/login`, {
        data: { email: user, password },
      });
      if (!response.ok()) {
        throw new Error(
          `O login por API foi recusado (${response.status()}): ${await response.text()}`,
        );
      }
      const { access_token: accessToken } = await response.json();
      return { authorizationHeaders: { Authorization: `Bearer ${accessToken}` } };
    });
  },

  accountPage: async ({ page }, use) => await use(new AccountPage({ page })),
  storeApi: async ({ apiContext }, use) => await use(new StoreApi({ api: apiContext })),
});

export { expect };
